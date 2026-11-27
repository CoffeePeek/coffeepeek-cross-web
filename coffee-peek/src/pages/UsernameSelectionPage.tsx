import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTheme } from '../contexts/ThemeContext';
import { brand, dark, light } from '../design-system/tokens';
import { validateRegistrationUserName } from '../utils/registrationValidation';
import { CoffeeBean } from '../components/Icon';
import ThemeToggle from '../components/ThemeToggle';
import { usePageTitle } from '../hooks/usePageTitle';
import type { UsernameError } from '../lib/usernameSession';

const schema = z.object({
  username: z.string().trim().superRefine((value, context) => {
    const message = validateRegistrationUserName(value);
    if (message) context.addIssue({ code: z.ZodIssueCode.custom, message });
  }),
});

interface Props {
  initialUsername: string;
  submitting: boolean;
  error?: UsernameError;
  onSubmit: (username: string) => Promise<void>;
  onLogout: () => void;
}

export default function UsernameSelectionPage({ initialUsername, submitting, error, onSubmit, onLogout }: Props) {
  usePageTitle('Выберите ник');
  const { theme } = useTheme();
  const colors = theme === 'dark' ? dark : light;
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema), defaultValues: { username: initialUsername }, mode: 'onBlur',
  });
  const busy = submitting || isSubmitting;
  const fieldError = errors.username?.message;
  const errorMessage = fieldError || error?.message;

  return (
    <main className="flex min-h-[100dvh] items-center justify-center px-5 py-24" style={{ background: colors.background, color: colors.textPrimary }}>
      <div className="absolute right-5 top-5"><ThemeToggle /></div>
      <section className="w-full max-w-[460px] rounded-[28px] border p-6 sm:p-9" aria-labelledby="username-heading" style={{ background: colors.surface, borderColor: colors.border }}>
        <div aria-hidden="true" className="mb-6 flex h-14 w-14 items-center justify-center rounded-full" style={{ background: `${brand.goldWarm}18`, color: brand.goldWarm }}><CoffeeBean size={28} /></div>
        <h1 id="username-heading" className="text-[26px] font-bold tracking-tight">Выберите ник</h1>
        <p className="mb-7 mt-3 text-sm leading-relaxed" style={{ color: colors.textSecondary }}>Он будет виден в профиле, чекинах и отзывах. Подтвердите этот ник или придумайте свой.</p>
        <form onSubmit={handleSubmit(values => onSubmit(values.username))} aria-busy={busy} noValidate>
          <label htmlFor="selection-username" className="mb-2 block text-sm font-semibold">Ваш ник</label>
          <input
            {...register('username')}
            id="selection-username" autoComplete="username" autoCapitalize="none" spellCheck={false}
            autoFocus disabled={busy} maxLength={30} aria-invalid={Boolean(errorMessage)}
            aria-describedby={`username-hint${errorMessage ? ' username-error' : ''}`}
            className="h-[52px] w-full rounded-full border px-5 text-base outline-none focus-visible:ring-2 focus-visible:ring-[#D4A84B] focus-visible:ring-offset-2 disabled:opacity-60"
            style={{ background: colors.input, borderColor: errorMessage ? '#EF4444' : colors.border, color: colors.textPrimary }}
          />
          <p id="username-hint" className="mt-3 text-xs leading-relaxed" style={{ color: colors.textSecondary }}>От 3 до 30 символов. Начните с буквы, дальше — буквы, цифры, точка или _</p>
          {errorMessage && <p id="username-error" role="alert" className="mt-4 text-sm" style={{ color: theme === 'dark' ? '#FDA4AF' : '#B91C1C' }}>{errorMessage}</p>}
          <button type="submit" disabled={busy} className="mt-7 min-h-[50px] w-full rounded-full px-5 text-sm font-bold transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 disabled:opacity-60" style={{ background: brand.primary, color: colors.textOnPrimary }}>{busy ? 'Подтверждаем…' : 'Подтвердить ник'}</button>
        </form>
        <button type="button" onClick={onLogout} className="mt-3 min-h-11 w-full rounded-full text-sm font-semibold underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" style={{ color: colors.textSecondary }}>Выйти из аккаунта</button>
      </section>
    </main>
  );
}
