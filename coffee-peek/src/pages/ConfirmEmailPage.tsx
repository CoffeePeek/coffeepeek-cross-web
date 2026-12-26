import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { confirmEmail } from '../api/auth';
import { isApiRequestError } from '../api/core/apiError';
import AuthLayout from '../components/layouts/AuthLayout';
import { usePageTitle } from '../hooks/usePageTitle';

function getEmailConfirmationToken(searchParams: URLSearchParams): string | null {
  const tokenFromQuery = searchParams.get('token');
  if (tokenFromQuery) {
    return tokenFromQuery;
  }

  const hash = window.location.hash;
  if (!hash.startsWith('#')) {
    return null;
  }

  const tokenFromHash = hash.slice(1).split('&')[0];
  return tokenFromHash || null;
}

const ConfirmEmailPage: React.FC = () => {
  usePageTitle('Подтверждение email');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(5);
  const confirmStarted = useRef(false);

  useEffect(() => {
    if (confirmStarted.current) {
      return;
    }

    const token = getEmailConfirmationToken(searchParams);
    if (!token) {
      setStatus('error');
      setErrorMessage('В ссылке отсутствует код подтверждения.');
      return;
    }

    confirmStarted.current = true;
    confirmEmail(token)
      .then(() => setStatus('success'))
      .catch((error: unknown) => {
        if (isApiRequestError(error)) {
          setErrorMessage(error.message);
        }
        setStatus('error');
      });
  }, [searchParams]);

  useEffect(() => {
    if (status !== 'success') return;
    if (countdown <= 0) {
      navigate('/login');
      return;
    }
    const t = setTimeout(() => setCountdown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [status, countdown, navigate]);


  if (status === 'loading') return <AuthLayout gear="v60" title="Подтверждаем email…">
    <p role="status" className="auth-text">Пожалуйста, подожди.</p>
  </AuthLayout>;

  if (status === 'success') return <AuthLayout gear="cappuccino" title="Email подтверждён">
    <p className="auth-text">Аккаунт активирован. Перейдём ко входу через {countdown} сек.</p>
    <button type="button" onClick={() => navigate('/login')} className="site-button">Войти</button>
  </AuthLayout>;

  return <AuthLayout gear="aeropress" title="Ссылка недействительна">
    <p className="auth-text">{errorMessage ?? 'Ссылка для подтверждения устарела или уже использована. Попробуй войти, чтобы запросить новое письмо.'}</p>
    <button type="button" onClick={() => navigate('/login')} className="site-button is-quiet">На страницу входа</button>
  </AuthLayout>;
};

export default ConfirmEmailPage;
