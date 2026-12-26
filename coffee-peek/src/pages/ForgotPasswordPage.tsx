import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { forgotPassword } from '../api/auth';
import { getErrorMessage, getPasswordErrorMessage } from '../utils/errorHandler';
import AuthLayout from '../components/layouts/AuthLayout';
import { usePageTitle } from '../hooks/usePageTitle';

const ForgotPasswordPage: React.FC = () => {
  usePageTitle('Восстановление пароля');
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);


  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim()) {
      setError('Введите email');
      return;
    }
    setIsLoading(true);
    try {
      // API always returns success; email is sent only if account has a password
      await forgotPassword({ email: email.trim() });
      setSent(true);
    } catch (err) {
      setError(getPasswordErrorMessage(err) ?? getErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  if (sent) return <AuthLayout gear="cappuccino" title="Проверь почту">
    <p className="auth-text">Если аккаунт с паролем существует, мы отправили ссылку для сброса на <strong>{email}</strong>.</p>
    <Link to="/login" className="site-button">Вернуться ко входу</Link>
  </AuthLayout>;

  return <AuthLayout gear="moka" title="Забыл пароль?">
    <p className="auth-text">Укажи email, и мы пришлём ссылку для сброса.</p>
    <form onSubmit={handleSubmit} className="auth-form">
      <label>
        <span className="auth-label">Email</span>
        <span className="auth-field">
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoFocus aria-invalid={Boolean(error)} />
        </span>
      </label>
      {error && <p role="alert" className="auth-error">{error}</p>}
      <button type="submit" disabled={isLoading || !email.trim()} className="site-button">{isLoading ? 'Отправляем…' : 'Отправить ссылку'}</button>
      <Link to="/login" className="auth-link">Назад ко входу</Link>
    </form>
  </AuthLayout>;
};

export default ForgotPasswordPage;
