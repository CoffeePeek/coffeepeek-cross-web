import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { resetPassword } from '../api/auth';
import { useUser } from '../contexts/UserContext';
import { getErrorMessage, getPasswordErrorMessage } from '../utils/errorHandler';
import AuthLayout from '../components/layouts/AuthLayout';
import { usePageTitle } from '../hooks/usePageTitle';
import { AppIcon } from '../components/icons';

const ResetPasswordPage: React.FC = () => {
  usePageTitle('Новый пароль');
  const navigate = useNavigate();
  const { clearSession } = useUser();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);


  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!token) {
      setError('Ссылка недействительна: отсутствует токен.');
      return;
    }
    if (newPassword.length < 8) {
      setError('Пароль должен содержать минимум 8 символов');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Пароли не совпадают');
      return;
    }

    setIsLoading(true);
    try {
      await resetPassword({ token, newPassword });
      // After reset all sessions are cleared — force re-login (and drop user state/cache, not just the token)
      clearSession();
      setDone(true);
    } catch (err) {
      setError(getPasswordErrorMessage(err) ?? getErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  if (!token) return <AuthLayout gear="aeropress" title="Ссылка недействительна">
    <p className="auth-text">В ссылке нет токена сброса пароля.</p>
    <Link to="/forgot-password" className="site-button">Запросить новую ссылку</Link>
  </AuthLayout>;

  if (done) return <AuthLayout gear="cappuccino" title="Пароль обновлён">
    <p className="auth-text">Все сессии сброшены. Войди с новым паролем.</p>
    <button type="button" onClick={() => navigate('/login')} className="site-button">Войти</button>
  </AuthLayout>;

  return <AuthLayout gear="moka" title="Новый пароль">
    <p className="auth-text">Придумай новый пароль для входа.</p>
    <form onSubmit={handleSubmit} className="auth-form">
      <label>
        <span className="auth-label">Новый пароль</span>
        <span className="auth-field">
          <input type={showPwd ? 'text' : 'password'} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Не менее 8 символов" autoFocus />
          <button type="button" onClick={() => setShowPwd((v) => !v)} aria-label={showPwd ? 'Скрыть' : 'Показать'}>
            <AppIcon name={showPwd ? 'visibility_off' : 'visibility'} size={20} color="currentColor" />
          </button>
        </span>
      </label>
      <label>
        <span className="auth-label">Повтори пароль</span>
        <span className="auth-field">
          <input type={showPwd ? 'text' : 'password'} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Ещё раз" />
        </span>
      </label>
      {error && <p role="alert" className="auth-error">{error}</p>}
      <button type="submit" disabled={isLoading || newPassword.length < 8} className="site-button">{isLoading ? 'Сохраняем…' : 'Сохранить пароль'}</button>
    </form>
  </AuthLayout>;
};

export default ResetPasswordPage;
