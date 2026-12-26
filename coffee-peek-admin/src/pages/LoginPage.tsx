import { Input } from '@/src/components/ui/Input';
import React, { useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { googleLogin, login } from '../api/auth';
import { useUser } from '../contexts/UserContext';
import { useToast } from '../contexts/ToastContext';
import { Button } from '../components/ui/Button';
import LogoMark from '../components/LogoMark';
import { forceLogoutMessage } from '../realtime/forceLogout';
import { getUserId, getUserRoles, hasStaffRole, isTokenExpired } from '../utils/jwt';
import { ownerAccessQuery } from '../lib/ownerAccess';
import { getErrorMessage } from '../utils/errors';
import { getGoogleClientId } from '../lib/googleIdentity';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { safeInternalRedirect } from '../utils/safeUrl';

const schema = z.object({
  email: z.string().email('Введите корректный email'),
  password: z.string().min(1, 'Введите пароль'),
});

type FormData = z.infer<typeof schema>;

const EyeIcon = ({ open }: { open: boolean }) => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    {open ? (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
    ) : (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
    )}
  </svg>
);

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { updateUserFromToken, logout } = useUser();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [showPassword, setShowPassword] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const authenticating = useRef(false);
  const googleConfigured = (location.state?.from?.pathname !== '/telegram') && Boolean(getGoogleClientId());
  const sessionMessage = forceLogoutMessage(searchParams.get('reason') || undefined);
  const showSessionNotice = Boolean(searchParams.get('reason'));
  const returnLocation = (location.state as { from?: { pathname?: string; search?: string; hash?: string } } | null)?.from;
  const redirectTarget = safeInternalRedirect(
    returnLocation ? `${returnLocation.pathname ?? ''}${returnLocation.search ?? ''}${returnLocation.hash ?? ''}` : null,
    '/dashboard'
  );

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  const completeLogin = async (accessToken?: string) => {
    if (!accessToken || isTokenExpired(accessToken)) {
      await logout();
      throw new Error('Не удалось получить сессию. Попробуйте войти ещё раз.');
    }
    let hasAccess = hasStaffRole(getUserRoles(accessToken));
    if (!hasAccess) {
      try {
        hasAccess = await queryClient.fetchQuery(ownerAccessQuery(getUserId(accessToken) ?? ''));
      } catch {
        await logout();
        throw new Error('Не удалось проверить доступ к вашим кофейням. Попробуйте войти ещё раз.');
      }
    }
    if (!hasAccess) {
      // Не пускаем в панель и отзываем только что созданную сессию.
      await logout();
      showToast('У этого аккаунта нет доступа к панели', 'error');
      return;
    }
    updateUserFromToken(accessToken);
    navigate(redirectTarget, { replace: true });
  };

  const onSubmit = async (data: FormData) => {
    if (authenticating.current) return;
    authenticating.current = true;
    try {
      const response = await login(data);
      await completeLogin(response.data?.accessToken);
    } catch (err) {
      showToast(getErrorMessage(err, 'Ошибка входа. Проверьте данные.'), 'error');
    } finally {
      authenticating.current = false;
    }
  };

  const onGoogleCredential = async (credential: string) => {
    if (authenticating.current) return;
    authenticating.current = true;
    setGoogleSubmitting(true);
    try {
      const response = await googleLogin(credential);
      await completeLogin(response.data?.accessToken);
    } catch (err) {
      const message = getErrorMessage(err, 'Не удалось войти через Google. Попробуйте ещё раз.');
      showToast(/already exists|email and password/i.test(message)
        ? 'Этот аккаунт использует вход по почте и паролю. Войдите с паролем.'
        : /invalid token/i.test(message) ? 'Не удалось подтвердить аккаунт Google. Попробуйте ещё раз.' : message, 'error');
    } finally {
      authenticating.current = false;
      setGoogleSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-background-dark flex items-center justify-center p-4 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="flex flex-col items-center mb-8">
          <LogoMark size={48} variant="dark" className="rounded-xl mb-3" />
          <h1 className="text-white font-display font-bold text-xl tracking-tight">CoffeePeek</h1>
          <p className="text-stone-400 text-sm font-body mt-1">Панель администратора</p>
        </div>

        {/* Form */}
        <div className="bg-surface-dark border border-border-dark rounded-2xl p-6">
          <h2 className="text-white font-display font-semibold text-base mb-5">Вход в систему</h2>

          {showSessionNotice && (
            <p className="mb-4 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2.5 text-xs text-primary font-body leading-5">
              {sessionMessage}
            </p>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label htmlFor="admin-email" className="block text-stone-300 text-xs font-medium mb-1.5 font-body">
                Email
              </label>
              <Input
                id="admin-email"
                {...register('email')}
                type="email"
                autoComplete="email"
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'admin-email-error' : undefined}
                placeholder="admin@coffeepeek.ru"
                className="w-full bg-[#1A1412] border border-border-dark rounded-lg px-3 py-2.5 text-sm text-white placeholder:text-stone-400 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/30 transition-colors font-body"
              />
              {errors.email && (
                <p id="admin-email-error" className="text-red-400 text-xs mt-1">{errors.email.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="admin-password" className="block text-stone-300 text-xs font-medium mb-1.5 font-body">
                Пароль
              </label>
              <div className="relative">
                <Input
                  id="admin-password"
                  {...register('password')}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={errors.password ? 'admin-password-error' : undefined}
                  placeholder="••••••••"
                  className="w-full bg-[#1A1412] border border-border-dark rounded-lg px-3 py-2.5 pr-10 text-sm text-white placeholder:text-stone-400 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/30 transition-colors font-body"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                  aria-pressed={showPassword}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded text-stone-400 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <EyeIcon open={showPassword} />
                </button>
              </div>
              {errors.password && (
                <p id="admin-password-error" className="text-red-400 text-xs mt-1">{errors.password.message}</p>
              )}
            </div>

            <Button
              type="submit"
              variant="primary"
              size="md"
              loading={isSubmitting}
              disabled={googleSubmitting}
              className="w-full mt-2"
            >
              Войти
            </Button>
          </form>

          {googleConfigured && (
            <>
              <div className="my-5 flex items-center gap-3 text-xs text-stone-400" aria-hidden="true">
                <span className="h-px flex-1 bg-border-dark" />или<span className="h-px flex-1 bg-border-dark" />
              </div>
              <GoogleSignInButton
                disabled={isSubmitting || googleSubmitting}
                loading={googleSubmitting}
                onCredential={onGoogleCredential}
                onError={message => showToast(message, 'error')}
              />
            </>
          )}
        </div>

        <p className="text-center text-stone-400 text-xs mt-6 font-body">
          Для сотрудников CoffeePeek и владельцев кофеен
        </p>
      </div>
    </div>
  );
};
