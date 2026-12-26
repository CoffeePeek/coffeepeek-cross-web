import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  cancelAccountDeletionRequest,
  confirmAccountDeletion,
  type AccountDeletionReason,
} from '../api/auth';
import { useUser } from '../contexts/UserContext';
import { getErrorMessage } from '../utils/errorHandler';
import AuthLayout from '../components/layouts/AuthLayout';
import { usePageTitle } from '../hooks/usePageTitle';

const REASONS: { value: AccountDeletionReason; label: string }[] = [
  { value: 'PrivacyConcerns', label: 'Беспокойство о конфиденциальности' },
  { value: 'NoLongerUsing', label: 'Больше не пользуюсь сервисом' },
  { value: 'DuplicateAccount', label: 'Дублирующий аккаунт' },
  { value: 'UnsatisfactoryExperience', label: 'Неудовлетворительный опыт' },
  { value: 'Other', label: 'Другое' },
];

type PageStatus = 'form' | 'deleted' | 'cancelled' | 'missing-token';

const ConfirmAccountDeletionPage: React.FC = () => {
  usePageTitle('Подтверждение удаления аккаунта');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { clearSession } = useUser();
  const token = searchParams.get('token')?.trim() ?? '';

  const [reason, setReason] = useState<AccountDeletionReason | ''>('');
  const [otherReason, setOtherReason] = useState('');
  const [status, setStatus] = useState<PageStatus>(token ? 'form' : 'missing-token');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');


  const handleConfirm = async () => {
    setError('');
    if (!token) {
      setStatus('missing-token');
      return;
    }
    if (!reason) {
      setError('Выберите причину удаления.');
      return;
    }
    if (reason === 'Other' && !otherReason.trim()) {
      setError('Опишите причину в поле «Другое».');
      return;
    }
    if (reason === 'Other' && otherReason.trim().length > 500) {
      setError('Текст причины — не больше 500 символов.');
      return;
    }

    setIsSubmitting(true);
    try {
      await confirmAccountDeletion({
        token,
        reason,
        otherReason: reason === 'Other' ? otherReason : undefined,
      });
      clearSession();
      setStatus('deleted');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancel = async () => {
    setError('');
    if (!token) {
      setStatus('missing-token');
      return;
    }

    setIsSubmitting(true);
    try {
      await cancelAccountDeletionRequest(token);
      setStatus('cancelled');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (status === 'missing-token') return <AuthLayout gear="aeropress" title="Ссылка недействительна">
    <p className="auth-text">В ссылке нет токена подтверждения удаления. Запроси новое письмо на странице удаления аккаунта.</p>
    <Link to="/profile/delete" className="site-button">Запросить новое письмо</Link>
  </AuthLayout>;

  if (status === 'deleted') return <AuthLayout gear="cup" title="Аккаунт удалён">
    <p className="auth-text">Данные аккаунта удалены. Локальная сессия очищена.</p>
    <button type="button" onClick={() => navigate('/')} className="site-button">На главную</button>
  </AuthLayout>;

  if (status === 'cancelled') return <AuthLayout gear="cappuccino" title="Аккаунт сохранён">
    <p className="auth-text">Запрос на удаление отменён. Можешь дальше пользоваться coffeepeek.</p>
    <button type="button" onClick={() => navigate('/login')} className="site-button">Войти</button>
  </AuthLayout>;

  return <AuthLayout gear="cup" title="Удалить аккаунт?">
    <p className="auth-text">Открытие этой страницы ничего не удаляет. Подтверди действие или отмени запрос.</p>
    <div className="auth-form">
      <fieldset className="grid gap-2">
        <legend className="auth-label">Почему ты уходишь?</legend>
        {REASONS.map((item) => <label key={item.value} className="auth-choice">
          <input type="radio" name="deletion-reason" value={item.value} checked={reason === item.value} onChange={() => setReason(item.value)} />
          {item.label}
        </label>)}
      </fieldset>
      {reason === 'Other' && <div>
        <label htmlFor="other-reason" className="auth-label">Другое (до 500 символов)</label>
        <textarea id="other-reason" className="auth-textarea" value={otherReason} onChange={(e) => setOtherReason(e.target.value.slice(0, 500))} rows={4} maxLength={500} placeholder="Расскажи подробнее…" />
        <p className="mt-1.5 pr-5 text-right text-caption text-[var(--color-text-secondary)]">{otherReason.length}/500</p>
      </div>}
      {error && <p role="alert" className="auth-error">{error}</p>}
      <button type="button" disabled={isSubmitting} onClick={() => { void handleConfirm(); }} className="site-button is-danger">{isSubmitting ? 'Отправляем…' : 'Да, удалить'}</button>
      <button type="button" disabled={isSubmitting} onClick={() => { void handleCancel(); }} className="site-button is-quiet">Нет, сохранить</button>
    </div>
  </AuthLayout>;
};

export default ConfirmAccountDeletionPage;
