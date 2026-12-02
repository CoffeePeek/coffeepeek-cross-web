import { getUserId, isTokenExpired, parseJWT } from '../utils/jwt';
import { validateRegistrationUserName } from '../utils/registrationValidation';

export interface SessionProfile {
  userName: string;
  usernameSelectionRequired?: boolean;
}

export type UsernameErrorKind = 'taken' | 'invalid' | 'conflict' | 'network' | 'session';
export interface UsernameError { kind: UsernameErrorKind; message: string }
export type UsernameSessionState<P extends SessionProfile> =
  | { status: 'checking' }
  | { status: 'guest' }
  | { status: 'error'; error: UsernameError }
  | { status: 'required'; accountId: string; profile: P; submitting: boolean; error?: UsernameError }
  | { status: 'ready'; accountId: string; profile: P; token: string };

interface SessionPorts<P> {
  token: () => string | null;
  clearToken: () => void;
  refresh: () => Promise<'ok' | 'rejected' | 'error'>;
  profile: () => Promise<P>;
  select: (username: string) => Promise<unknown>;
  beginAccount: (id: string) => void;
}

export function usernameSelectionError(error: unknown): UsernameError {
  const details = error as { status?: number; errorCode?: string; body?: { errorCode?: string } } | null;
  const code = details?.errorCode ?? details?.body?.errorCode;
  if (code === 'USERNAME_TAKEN' || code === 'USERNAME_ALREADY_EXISTS') {
    return { kind: 'taken', message: 'Этот ник уже занят. Выберите другой.' };
  }
  if (code === 'USERNAME_SELECTION_ALREADY_COMPLETED' || details?.status === 409) {
    return { kind: 'conflict', message: 'Профиль изменился. Проверьте состояние и повторите попытку.' };
  }
  if (details?.status === 400 || code === 'VALIDATION_FAILED') {
    return { kind: 'invalid', message: 'Ник: 3–30 символов, первая — буква, затем буквы, цифры, точка или _.' };
  }
  if (details?.status === 401 || details?.status === 403) {
    return { kind: 'session', message: 'Не удалось подтвердить сессию. Выйдите и войдите снова.' };
  }
  return { kind: 'network', message: 'Не удалось проверить профиль. Проверьте соединение и повторите попытку.' };
}

export function tokenUsername(token: string): string | null {
  const claims = parseJWT(token);
  const value = claims?.name ?? claims?.preferred_username ?? claims?.unique_name
    ?? claims?.['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name'];
  return typeof value === 'string' ? value : null;
}

/** Only this coordinator publishes Ready; tokens alone never release pending actions. */
export class UsernameSession<P extends SessionProfile> {
  private generation = 0;
  private state: UsernameSessionState<P> = { status: 'checking' };
  private ports: SessionPorts<P>;
  private publish: (state: UsernameSessionState<P>) => void;

  constructor(ports: SessionPorts<P>, publish: (state: UsernameSessionState<P>) => void) {
    this.ports = ports;
    this.publish = publish;
  }

  private emit(generation: number, state: UsernameSessionState<P>) {
    if (generation !== this.generation) return;
    this.state = state;
    this.publish(state);
  }

  cancel() { this.generation += 1; }

  private isReady() { return this.state.status === 'ready'; }

  clear() {
    this.cancel();
    this.emit(this.generation, { status: 'guest' });
  }

  async restore(loggedOut: boolean) {
    const generation = ++this.generation;
    this.emit(generation, { status: 'checking' });
    if (loggedOut) { this.emit(generation, { status: 'guest' }); return; }
    try {
      let token = this.ports.token();
      if (!token || isTokenExpired(token)) {
        const result = await this.ports.refresh();
        if (generation !== this.generation) return;
        if (result === 'rejected') {
          this.ports.clearToken();
          this.emit(generation, { status: 'guest' });
          return;
        }
        if (result !== 'ok') throw new Error('Session refresh unavailable');
        token = this.ports.token();
      }
      await this.load(generation, token);
    } catch (error) {
      this.emit(generation, { status: 'error', error: usernameSelectionError(error) });
    }
  }

  async signIn(token: string) {
    const generation = ++this.generation;
    this.emit(generation, { status: 'checking' });
    try { await this.load(generation, token); }
    catch (error) { this.emit(generation, { status: 'error', error: usernameSelectionError(error) }); }
  }

  private async load(generation: number, token: string | null, forceRefresh = false) {
    const id = getUserId(token);
    if (!id || !token || isTokenExpired(token)) throw { status: 401 };
    if (generation !== this.generation) return;
    this.ports.beginAccount(id);
    const profile = await this.ports.profile();
    if (generation !== this.generation) return;
    // /users/me is bound to the authenticated request; its DTO has no private account ID.
    // Check that the account is still current, rather than comparing its public slug to the JWT.
    if (getUserId(this.ports.token()) !== id) throw { status: 401 };
    if (profile.usernameSelectionRequired === true) {
      this.emit(generation, { status: 'required', accountId: id, profile, submitting: false });
      return;
    }
    if (forceRefresh || tokenUsername(token) !== profile.userName) {
      if (await this.ports.refresh() !== 'ok') throw new Error('Updated credentials unavailable');
      if (generation !== this.generation) return;
      token = this.ports.token();
    }
    if (!token || isTokenExpired(token) || getUserId(token) !== id || tokenUsername(token) !== profile.userName) {
      throw new Error('Profile and credentials do not match');
    }
    this.emit(generation, { status: 'ready', accountId: id, profile, token });
  }

  async select(value: string) {
    if (this.state.status !== 'required' || this.state.submitting) return;
    const generation = this.generation;
    const profile = this.state.profile;
    const accountId = this.state.accountId;
    const username = value.trim();
    const validation = validateRegistrationUserName(username);
    if (validation) {
      this.emit(generation, { status: 'required', accountId, profile, submitting: false, error: { kind: 'invalid', message: validation } });
      return;
    }
    this.emit(generation, { status: 'required', accountId, profile, submitting: true });
    let committed = false;
    try {
      if (getUserId(this.ports.token()) !== accountId) throw { status: 401 };
      await this.ports.select(username);
      committed = true;
      if (generation !== this.generation) return;
      if (getUserId(this.ports.token()) !== accountId) throw { status: 401 };
      await this.load(generation, this.ports.token(), true);
    } catch (error) {
      if (generation !== this.generation) return;
      if (getUserId(this.ports.token()) !== accountId) {
        this.emit(generation, { status: 'error', error: usernameSelectionError({ status: 401 }) });
        return;
      }
      const failure = usernameSelectionError(error);
      // A timeout/conflict can follow a committed write. Re-read before allowing another PUT.
      if (failure.kind === 'network' || failure.kind === 'conflict') {
        try {
          await this.load(generation, this.ports.token());
          if (this.isReady() || generation !== this.generation) return;
        } catch (recoveryError) {
          // Unknown outcome: retry reads the profile, never blindly resubmits a write.
          this.emit(generation, { status: 'error', error: usernameSelectionError(recoveryError) });
          return;
        }
      }
      if (committed) {
        this.emit(generation, { status: 'error', error: failure });
        return;
      }
      this.emit(generation, { status: 'required', accountId, profile, submitting: false, error: failure });
    }
  }
}
