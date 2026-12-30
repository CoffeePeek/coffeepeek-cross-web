import type { AttributionContext, Entry, Touch } from '../api/attribution';

export interface AttributionIdentity { userId: string | null; sdkDistinctId: string; sessionId?: string }
interface SavedTouch { touch: Touch; actor: string | null; sdkDistinctId: string }
interface Access { allowed: boolean; checking: boolean; userId: string | null; guestAllowed: boolean }
interface RuntimeDependencies {
  touch: (entry: Entry, context: AttributionContext, key: string, observer?: string, signal?: AbortSignal) => Promise<Touch>;
  claim: (receipt: string, context: AttributionContext, key: string, observer: string, signal?: AbortSignal) => Promise<unknown>;
  revoke: (observer: string) => Promise<void>;
  identity: () => AttributionIdentity | null;
  entry: () => Entry;
  visible: () => boolean;
  pathname?: () => string;
  device?: () => AttributionContext['device'];
  context: { appVersion: string; environment: AttributionContext['environment'] };
  session?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  local?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  now?: () => number;
  uuid?: () => string;
}
const savedKey = 'coffeepeek.attribution.v1';
const revokeKey = 'coffeepeek.attribution.revocations.v1';
const week = 7 * 86400000;

/** One permitted observation per incoming entry. No durable event/retry queue. */
export class AttributionRuntime {
  private access: Access = { allowed: false, checking: true, userId: null, guestAllowed: false };
  private saved?: SavedTouch;
  private loaded = false;
  private entryCode?: string;
  private pending = true;
  private ready = false;
  private readyPath?: string;
  private suppressExternal = false;
  // Only an already-permitted, successfully loaded entry; never durable storage.
  private pendingEntry?: { entry: Entry; actor: string | null };
  private observationId?: string;
  private claimId?: string;
  private controller?: AbortController;
  private epoch = 0;
  private running?: Promise<void>;
  private rerun = false;
  private deps: RuntimeDependencies;
  constructor(deps: RuntimeDependencies) { this.deps = deps; }
  private now() { return this.deps.now?.() ?? Date.now(); }
  private uuid() { return this.deps.uuid?.() ?? crypto.randomUUID(); }
  get code() { return this.entryCode; }
  get permitted() {
    if (!this.access.allowed || this.access.checking) return false;
    const identity = this.deps.identity();
    return !!identity && identity.userId === this.access.userId && (!!identity.userId || this.access.guestAllowed);
  }
  get evidence(): Touch | undefined {
    if (!this.access.allowed || this.access.checking || !this.saved) return undefined;
    const identity = this.deps.identity();
    return this.saved.actor === this.access.userId && identity?.sdkDistinctId === this.saved.sdkDistinctId && this.validReceipt(this.saved.touch) ? this.saved.touch : undefined;
  }
  get liveObserverToken(): string | undefined { return this.evidence ? this.observerToken() : undefined; }
  setCode(code: string) {
    if (this.entryCode === code) return;
    this.controller?.abort(); this.epoch++;
    this.entryCode = code; this.pending = true; this.ready = false; this.observationId = undefined; this.pendingEntry = undefined;
  }
  pageReady() { this.ready = true; this.readyPath = this.deps.pathname?.(); void this.flush(); }
  withdraw() {
    this.suppressExternal = true; this.pendingEntry = undefined;
    this.setAccess({ ...this.access, allowed: false, checking: false });
  }
  setAccess(access: Access) {
    if (JSON.stringify(access) !== JSON.stringify(this.access)) {
      this.controller?.abort(); this.epoch++;
      const previous = this.access;
      this.access = access;
      const switched = !access.checking && (
        !!this.saved?.actor && this.saved.actor !== access.userId ||
        !!this.pendingEntry?.actor && this.pendingEntry.actor !== access.userId ||
        !!previous.userId && previous.userId !== access.userId
      );
      if (!access.checking && (!access.allowed || switched)) {
        this.clear();
        // Account source must not migrate to a different signed-in account.
        if (switched || previous.userId && previous.userId !== access.userId) { this.entryCode = undefined; this.pending = false; }
        if (previous.allowed || switched) this.suppressExternal = true;
      }
    }
    void this.flush();
  }
  private validReceipt(touch?: Touch) {
    if (!touch?.receipt || typeof touch.receiptExpiresAtUtc !== 'string') return false;
    const receiptExpiry = Date.parse(touch.receiptExpiresAtUtc);
    return Number.isFinite(receiptExpiry) && receiptExpiry > this.now();
  }
  private observerToken(): string | undefined {
    const touch = this.saved?.touch;
    if (!touch?.observerToken || typeof touch.observerTokenExpiresAtUtc !== 'string') return undefined;
    const expiry = Date.parse(touch.observerTokenExpiresAtUtc);
    return Number.isFinite(expiry) && expiry > this.now() ? touch.observerToken : undefined;
  }
  private expireObserver() {
    if (!this.saved) return;
    // Observer expiry does not revoke the longer-lived receipt used by download handoffs.
    this.saved = { ...this.saved, touch: { ...this.saved.touch, observerTokenExpiresAtUtc: new Date(0).toISOString() } };
    this.claimId = undefined; this.observationId = undefined; this.persist();
  }
  private discardRevoked() {
    // The server also refuses the receipts of a revoked observer, so nothing here is worth keeping.
    this.saved = undefined; this.claimId = undefined; this.observationId = undefined; this.persist();
  }
  private load() {
    if (!this.loaded) {
      this.loaded = true;
      try {
        const value = JSON.parse(this.deps.session?.getItem(savedKey) ?? 'null') as SavedTouch | null;
        if (value?.touch && this.validReceipt(value.touch)) this.saved = value;
        else this.deps.session?.removeItem(savedKey);
      } catch { try { this.deps.session?.removeItem(savedKey); } catch { /* Storage may be inaccessible. */ } }
    }
    if (this.saved && !this.validReceipt(this.saved.touch)) {
      this.saved = undefined; this.claimId = undefined; this.observationId = undefined;
      this.persist();
    }
  }
  private persist() {
    try { if (this.saved) this.deps.session?.setItem(savedKey, JSON.stringify(this.saved)); else this.deps.session?.removeItem(savedKey); } catch { /* In-memory evidence remains usable. */ }
  }
  private clear() {
    // Also revoke a credential persisted by a previous page before permission was withdrawn.
    if (!this.loaded) this.load();
    const token = this.saved?.touch.observerToken;
    this.saved = undefined; this.claimId = undefined; this.observationId = undefined; this.pendingEntry = undefined;
    this.persist();
    if (token) void this.revoke(token);
  }
  private revocations(): Array<{ token: string; expires: number }> {
    try {
      const values: unknown = JSON.parse(this.deps.local?.getItem(revokeKey) ?? '[]');
      return Array.isArray(values) ? values.filter(x => typeof x?.token === 'string' && Number.isFinite(x.expires) && x.expires > this.now() && x.expires <= this.now() + week).slice(-20) : [];
    } catch { return []; }
  }
  private writeRevocations(values: Array<{ token: string; expires: number }>) {
    try { if (values.length) this.deps.local?.setItem(revokeKey, JSON.stringify(values)); else this.deps.local?.removeItem(revokeKey); } catch { /* Browser may disable storage. */ }
  }
  private async revoke(token: string) {
    if (!this.revocations().some(x => x.token === token)) this.writeRevocations([...this.revocations(), { token, expires: this.now() + week }]);
    try {
      await this.deps.revoke(token);
      this.writeRevocations(this.revocations().filter(x => x.token !== token));
    } catch (error) {
      if ((error as { status?: number })?.status === 401) this.writeRevocations(this.revocations().filter(x => x.token !== token));
    }
  }
  retryRevocations() { for (const value of this.revocations()) void this.revoke(value.token); this.writeRevocations(this.revocations()); }
  async flush(): Promise<void> {
    if (this.running) { this.rerun = true; return this.running; }
    this.running = (async () => {
      do {
        this.rerun = false;
        try { await this.process(); } catch { /* Retry only on a later foreground/online/ready signal. */ }
      } while (this.rerun);
    })().finally(() => {
      this.running = undefined;
      // SDK readiness can arrive after the drain loop ends but before this
      // finally callback. Do not lose that wake-up while handing over ownership.
      if (this.rerun) { this.rerun = false; void this.flush(); }
    });
    return this.running;
  }
  private readyForCurrentPage() {
    return this.ready && (!this.deps.pathname || this.readyPath === this.deps.pathname());
  }
  private rememberPermittedEntry() {
    if (this.pending && this.readyForCurrentPage() && !this.entryCode && !this.suppressExternal && !this.pendingEntry) {
      this.pendingEntry = { entry: this.deps.entry(), actor: this.access.userId };
    }
  }
  private async process() {
    if (!this.access.allowed || this.access.checking || !this.deps.visible()) return;
    if (!this.access.userId && !this.access.guestAllowed) return;
    // The catalog can be ready before PostHog finishes loading. Retain the
    // permitted normalized entry now, rather than re-reading a later URL.
    this.rememberPermittedEntry();
    const identity = this.deps.identity();
    if (!identity || identity.userId !== this.access.userId || !identity.userId && !this.access.guestAllowed) return;
    this.load();
    if (this.saved && (this.saved.actor && this.saved.actor !== identity.userId || !this.saved.actor && !identity.userId && this.saved.sdkDistinctId !== identity.sdkDistinctId)) this.clear();
    const context: AttributionContext = { platform: 'web', ...this.deps.context, permissionBasis: 'browser_opt_in', permissionPolicyVersion: 'acquisition-v1', sdkDistinctId: identity.sdkDistinctId, ...(identity.sessionId ? { sessionId: identity.sessionId } : {}) };
    if (this.deps.device) context.device = this.deps.device();
    const epoch = this.epoch;
    const controller = this.controller = new AbortController();
    const current = () => epoch === this.epoch && !controller.signal.aborted && this.access.allowed && !this.access.checking;
    const claimObserver = this.observerToken();
    if (this.saved && identity.userId && !this.saved.actor && claimObserver) {
      this.claimId ??= this.uuid();
      try {
        await this.deps.claim(this.saved.touch.receipt, context, this.claimId, claimObserver, controller.signal);
        if (!current()) return;
        this.saved.actor = identity.userId; this.saved.sdkDistinctId = identity.sdkDistinctId; this.persist();
      } catch (error) {
        const code = (error as { errorCode?: string })?.errorCode;
        if (code === 'OBSERVER_EXPIRED' || code === 'OBSERVER_INVALID') { this.expireObserver(); this.rerun = this.pending; return; }
        if (code === 'OBSERVER_REVOKED') { this.discardRevoked(); this.rerun = this.pending; return; }
        const status = (error as { status?: number })?.status;
        if (status && [400, 401, 403, 409, 410].includes(status)) this.clear();
        return;
      }
    }
    if (!this.pending || !current()) return;
    // A prior successful permitted landing remains valid during a later internal
    // transition. If no such entry exists, require current-page readiness as before.
    this.rememberPermittedEntry();
    if (!this.pendingEntry && !this.readyForCurrentPage()) return;
    const entry: Entry | undefined = this.entryCode ? { kind: 'tracked_link', code: this.entryCode } : this.suppressExternal ? { kind: 'external', landingPath: '/' } : this.pendingEntry?.entry;
    if (!entry) return;
    this.observationId ??= this.uuid();
    const observer = this.observerToken();
    try {
      const touch = await this.deps.touch(entry, context, this.observationId, observer, controller.signal);
      if (!current()) {
        // A continued observation returns the token this tab still uses; revoke only an abandoned one.
        if (touch.observerToken !== this.saved?.touch.observerToken) void this.revoke(touch.observerToken);
        return;
      }
      this.saved = { touch, actor: identity.userId, sdkDistinctId: identity.sdkDistinctId };
      this.pending = false; this.pendingEntry = undefined; this.persist();
    } catch (error) {
      const code = (error as { errorCode?: string })?.errorCode;
      if (code === 'OBSERVER_EXPIRED' || code === 'OBSERVER_INVALID') { const retry = !!observer; this.expireObserver(); this.rerun = retry; if (!retry) this.pending = false; }
      else if (code === 'OBSERVER_REVOKED' && observer) { this.discardRevoked(); this.rerun = true; }
      else if ([400, 403, 404, 409, 410].includes((error as { status?: number })?.status ?? 0)) this.pending = false;
      if (!this.pending) this.pendingEntry = undefined;
    }
  }
}
