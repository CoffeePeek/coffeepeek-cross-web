import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { login, resendEmailConfirmationByEmail } from '../api/auth';
import { isTokenExpired } from '../utils/jwt';
import { useUser } from '../contexts/UserContext';
import { getErrorMessage } from '../utils/errorHandler';
import { usePageTitle } from '../hooks/usePageTitle';
import AppInstallButton from '../components/mobile-app/AppInstallButton';
import GoogleSignInButton from '../components/GoogleSignInButton';
import {
  Envelope, Lock, WarningCircle, Eye, EyeSlash,
  CheckCircle, Clock, ArrowClockwise, Check, X,
} from '@/components/Icon';
import AuthLayout from '../components/layouts/AuthLayout';
import { forceLogoutMessage } from '../realtime/forceLogout';
import { TokenManager } from '../api/core/interceptors';
import { captureAnalyticsEvent } from '../lib/analytics';

interface AuthFieldProps {
  icon?: React.ReactNode;
  type?: string;
  placeholder?: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  label?: string;
  trailing?: React.ReactNode;
  autoFocus?: boolean;
  error?: string;
}

const AuthField: React.FC<AuthFieldProps> = ({ icon, type = 'text', placeholder, value, onChange, label, trailing, autoFocus, error }) => {
  const [focused, setFocused] = useState(false);
  return (
    <label style={{ display: 'block', textAlign: 'left' }}>
      {label && <span className="auth-label">{label}</span>}
      <div style={{ position: 'relative' }}>
        {icon && (
          <span style={{ position: 'absolute', left: 16, top: '50%', transform: 'translateY(-50%)', display: 'flex', alignItems: 'center' }}>
            {icon}
          </span>
        )}
        <input
          type={type} placeholder={placeholder} value={value} onChange={onChange} autoFocus={autoFocus}
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          style={{
            width: '100%', height: 48, borderRadius: 999,
            border: `1px solid ${error ? 'var(--color-error)' : focused ? 'var(--color-accent)' : 'var(--color-border)'}`,
            background: 'var(--color-surface)',
            boxShadow: focused ? '0 0 0 4px color-mix(in srgb, var(--color-accent) 8%, transparent)' : 'none',
            padding: `0 ${trailing ? 44 : 16}px 0 ${icon ? 46 : 16}px`,
            fontSize: 'var(--text-body)', fontFamily: '"Manrope"',
            color: 'var(--color-text)',
            outline: 'none', boxSizing: 'border-box', transition: 'all .15s',
          }}
        />
        {trailing}
      </div>
      {error && (
        <div role="alert" style={{ fontFamily: '"Manrope"', fontSize: 'var(--text-small)', color: 'var(--color-error)', marginTop: 6, display: 'flex', alignItems: 'center', gap: 4 }}>
          <WarningCircle size={14} weight="fill" />{error}
        </div>
      )}
    </label>
  );
};

const Stepper: React.FC = () => {
  const steps = ['Email', 'Вход', 'Готово'];
  return (
    <div className="mb-4 flex min-w-0 items-center justify-center gap-0.5 min-[360px]:gap-1 sm:mb-5 sm:gap-2">
      {steps.map((s, i) => (
        <React.Fragment key={s}>
          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-1.5 py-1 text-small font-semibold min-[360px]:px-2 sm:px-2.5" style={{
            background: i <= 1 ? 'color-mix(in srgb, var(--color-accent) 12%, transparent)' : 'rgba(255,255,255,0.04)',
            color: i <= 1 ? 'var(--color-accent)' : 'var(--color-text-secondary)',
            fontFamily: '"Manrope"',
          }}>
            <span style={{ width: 16, height: 16, borderRadius: 999, background: i <= 1 ? 'var(--color-accent)' : 'transparent', border: i <= 1 ? 'none' : '1px solid var(--color-border)', color: 'var(--color-on-accent)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 'var(--text-small)', fontWeight: 700 }}>
              {i < 1 ? <Check size={10} weight="bold" /> : i + 1}
            </span>
            {s}
          </span>
          {i < steps.length - 1 && <span className="h-px w-1.5 shrink-0 min-[360px]:w-2 sm:w-4" style={{ background: 'var(--color-border)' }} />}
        </React.Fragment>
      ))}
    </div>
  );
};

const LoginPage: React.FC = () => {
  usePageTitle('Вход');
  const navigate = useNavigate();
  const location = useLocation();
  const { updateUserFromToken } = useUser();
  const returnLocation = (location.state as { from?: { pathname?: string; search?: string; hash?: string } } | null)?.from;
  const rawFrom = (returnLocation?.pathname || '') + (returnLocation?.search || '') + (returnLocation?.hash || '');
  const from = /^\/(?!\/)/.test(rawFrom) && !rawFrom.includes('\\') && !/^\/(?:login|logout)(?:[/?#]|$)/i.test(rawFrom)
    ? rawFrom
    : '/';
  const passedEmail = (location.state as { email?: string } | null)?.email || '';
  const sessionReason = new URLSearchParams(location.search).get('reason');
  const sessionMessage = sessionReason ? forceLogoutMessage(sessionReason) : null;

  const [email, setEmail] = useState(passedEmail);
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emailNotConfirmed, setEmailNotConfirmed] = useState(false);
  const [resendState, setResendState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [emailValidDebounced, setEmailValidDebounced] = useState(false);

  // Дебаунс валидации email — обновляем индикатор через 400ms после последнего ввода
  useEffect(() => {
    const t = setTimeout(() => {
      setEmailValidDebounced(/\S+@\S+\.\S+/.test(email.trim()));
    }, 400);
    return () => clearTimeout(t);
  }, [email]);

  // Countdown for resend cooldown
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const handleResend = async () => {
    if (resendCooldown > 0 || resendState === 'sending') return;
    setResendState('sending');
    try {
      await resendEmailConfirmationByEmail(email.trim());
      setResendState('sent');
      setResendCooldown(60);
    } catch {
      setResendState('error');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim()) { setError('Введите email'); return; }
    if (!password) { setError('Введите пароль'); return; }
    setIsLoading(true);
    try {
      const response = await login({ email, password });
      if (!response.data?.accessToken) throw new Error('Токен не получен от сервера');
      const { accessToken } = response.data;
      if (isTokenExpired(accessToken)) throw new Error('Токен истёк');
      TokenManager.setAccessToken(accessToken);
      updateUserFromToken(accessToken);
      captureAnalyticsEvent('sign_in_completed', { method: 'password', entry_point: 'login' });
      navigate(from, { replace: true });
    } catch (err: unknown) {
      const rawMsg = (err as any)?.message || '';
      if (rawMsg.toLowerCase().includes('not confirmed')) {
        setEmailNotConfirmed(true);
        setError(null);
        // Auto-send a new confirmation email
        setResendState('sending');
        resendEmailConfirmationByEmail(email.trim())
          .then(() => { setResendState('sent'); setResendCooldown(60); })
          .catch(() => { setResendState('idle'); });
      } else {
        setEmailNotConfirmed(false);
        setError(getErrorMessage(err, 'login'));
      }
    } finally {
      setIsLoading(false);
    }
  };

  const cardBorder = 'var(--color-border)';
  const textMuted = 'var(--color-text-secondary)';
  const gold = 'var(--color-accent)';

  const PwdToggle = (
    <button type="button" onClick={() => setShowPwd(s => !s)} aria-label={showPwd ? 'Скрыть пароль' : 'Показать пароль'}
      style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', padding: 4 }}>
      {showPwd ? <EyeSlash size={20} color={textMuted} /> : <Eye size={20} color={textMuted} />}
    </button>
  );

  return (
    <AuthLayout gear="cup" title={passedEmail ? 'С возвращением' : 'Вход'}>
      {emailNotConfirmed && (
        <div
          role="status"
          aria-live="polite"
          style={{
            position: 'fixed',
            top: 80,
            right: 16,
            left: 16,
            zIndex: 40,
            display: 'flex',
            justifyContent: 'flex-end',
            pointerEvents: 'none',
          }}
        >
          <div
            style={{
              pointerEvents: 'auto',
              width: 'min(100%, 380px)',
              padding: '14px 16px',
              borderRadius: 'var(--radius-card)',
              background: 'var(--color-surface)',
              border: '1px solid color-mix(in srgb, var(--color-accent) 35%, transparent)',
              boxShadow: '0 16px 40px -12px rgba(0,0,0,0.55)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
              <WarningCircle size={20} weight="fill" color="var(--color-accent)" style={{ flexShrink: 0, marginTop: 1 }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ margin: 0, fontFamily: '"Manrope"', fontWeight: 700, fontSize: 'var(--text-caption)', color: gold, lineHeight: 1.4 }}>
                  Email не подтверждён
                </p>
                <p style={{ margin: '4px 0 0', fontFamily: '"Manrope"', fontSize: 'var(--text-caption)', color: 'var(--color-text-secondary)', lineHeight: 1.5 }}>
                  {resendState === 'sending'
                    ? 'Отправляем письмо подтверждения…'
                    : resendState === 'sent'
                      ? <>Новое письмо отправлено на <span style={{ fontWeight: 600 }}>{email}</span>. Проверьте почту.</>
                      : resendState === 'error'
                        ? <>Не удалось отправить письмо. Попробуйте позже или <a href="/support" className="font-semibold underline">обратитесь в поддержку</a>.</>
                        : <>Найдите письмо от <span style={{ fontWeight: 600 }}>info@coffeepeek.by</span> и перейдите по ссылке.</>
                  }
                </p>
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={resendState === 'sending' || resendCooldown > 0}
                  style={{
                    marginTop: 10,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '6px 12px',
                    borderRadius: 999,
                    border: '1px solid color-mix(in srgb, var(--color-accent) 40%, transparent)',
                    background: 'color-mix(in srgb, var(--color-accent) 12%, transparent)',
                    color: gold,
                    fontFamily: '"Manrope"',
                    fontWeight: 600,
                    fontSize: 'var(--text-small)',
                    cursor: resendState === 'sending' || resendCooldown > 0 ? 'not-allowed' : 'pointer',
                    opacity: resendState === 'sending' || resendCooldown > 0 ? 0.6 : 1,
                  }}
                >
                  {resendState === 'sending'
                    ? <><span style={{ width: 12, height: 12, border: '2px solid currentColor', borderTopColor: 'transparent', borderRadius: 999, display: 'inline-block', animation: 'spin 1s linear infinite' }} />Отправляем…</>
                    : resendCooldown > 0
                      ? <><Clock size={14} />Повторно через {resendCooldown}с</>
                      : <><ArrowClockwise size={14} />Отправить письмо повторно</>
                  }
                </button>
              </div>
              <button
                type="button"
                onClick={() => setEmailNotConfirmed(false)}
                aria-label="Закрыть уведомление"
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2, color: textMuted, flexShrink: 0 }}
              >
                <X size={16} />
              </button>
            </div>
          </div>
        </div>
      )}

          {passedEmail && <Stepper />}

          {passedEmail && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '4px 10px', borderRadius: 999, background: 'color-mix(in srgb, var(--color-success) 14%, transparent)', color: 'var(--color-success)', fontFamily: '"Manrope"', fontSize: 'var(--text-small)', fontWeight: 700, textTransform: 'lowercase' as const }}>
              <CheckCircle size={14} weight="fill" color="var(--color-success)" />
              Аккаунт найден
            </span>
          )}

          {!passedEmail && (
            <p className="auth-text">Вход нужен, чтобы настроить рассылку или удалить аккаунт. Избранное и чекины живут в приложении.</p>
          )}

          {sessionMessage && (
            <div
              role="status"
              style={{
                marginBottom: 16,
                padding: '12px 14px',
                borderRadius: 'var(--radius-block)',
                background: 'color-mix(in srgb, var(--color-accent) 9%, transparent)',
                border: '1px solid color-mix(in srgb, var(--color-accent) 30%, transparent)',
                fontFamily: '"Manrope", sans-serif',
                fontSize: 'var(--text-caption)',
                color: gold,
                lineHeight: 1.5,
              }}
            >
              {sessionMessage}
            </div>
          )}

          <div style={{ marginTop: passedEmail ? 20 : 0, marginBottom: 14 }}>
            <GoogleSignInButton
              disabled={isLoading}
              onAuthenticated={(accessToken) => {
                if (isTokenExpired(accessToken)) {
                  setError('Токен истёк');
                  return;
                }
                updateUserFromToken(accessToken);
                captureAnalyticsEvent('sign_in_completed', { method: 'google', entry_point: 'login' });
                navigate(from, { replace: true });
              }}
              onError={setError}
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: textMuted, fontSize: 'var(--text-small)', fontFamily: '"Manrope"', marginBottom: 14 }}>
            <div style={{ flex: 1, height: 1, background: cardBorder }} />или<div style={{ flex: 1, height: 1, background: cardBorder }} />
          </div>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <AuthField
              icon={<Envelope size={20} color={gold} />}
              type="email"
              placeholder="name@example.com"
              label="Email"
              value={email}
              onChange={e => { setEmail(e.target.value); setError(null); setEmailNotConfirmed(false); setResendState('idle'); setResendCooldown(0); }}
              trailing={emailValidDebounced ? (
                <span style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', display: 'flex' }}>
                  <CheckCircle size={18} weight="fill" color="var(--color-success)" />
                </span>
              ) : undefined}
            />

            <AuthField icon={<Lock size={20} color={gold} />} type={showPwd ? 'text' : 'password'} placeholder="Пароль" label="Пароль"
              value={password} onChange={e => setPassword(e.target.value)} trailing={PwdToggle} error={error || undefined} />

            <Link to="/forgot-password" className="auth-link">Забыл пароль?</Link>

            <button type="submit" disabled={isLoading || !password} className="site-button">{isLoading ? 'Входим…' : 'Войти'}</button>
          </form>

          <section aria-labelledby="login-app-title" className="mt-6 grid gap-3 border-t pt-6 text-center" style={{ borderColor: cardBorder }}>
            <h2 id="login-app-title" className="site-heading">Нет аккаунта?</h2>
            <p className="auth-text">Создай его в приложении: там карта кофеен, избранное и чекины.</p>
            <AppInstallButton placement="login" className="site-button is-quiet">Скачать приложение</AppInstallButton>
          </section>
      <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
    </AuthLayout>
  );
};

export default LoginPage;
