import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../contexts/ThemeContext';
import { getThemeColors } from '../design-system';
import { fullStop } from '../utils/fullStop';
import { usePageTitle } from '../hooks/usePageTitle';
import Gear from '../components/Gear';
import { LEGAL } from '../constants/legal';

interface ErrorPageProps {
  errorCode?: number | string;
  title?: string;
  message?: string;
  onGoHome?: () => void;
}

function getErrorContent(
  errorCode: number | string,
  title?: string,
  message?: string,
): { title: string; message: string } {
  switch (errorCode) {
    case 403:
      return {
        title: title || 'Доступ запрещён',
        message: message || 'У тебя нет доступа к этой странице.',
      };
    case 404:
      return {
        title: title || 'Страница не найдена',
        message: message || 'Возможно, её перенесли или удалили.',
      };
    case 500:
      return {
        title: title || 'Ошибка сервера',
        message: message || 'Мы уже разбираемся.',
      };
    default:
      return {
        title: title || 'Произошла ошибка',
        message: message || 'Что-то пошло не так. Попробуй позже.',
      };
  }
}

const ErrorPage: React.FC<ErrorPageProps> = ({
  errorCode = 404,
  title,
  message,
  onGoHome,
}) => {
  const errorContent = getErrorContent(errorCode, title, message);
  usePageTitle(errorContent.title, { noindex: true });
  const { theme } = useTheme();
  const navigate = useNavigate();
  const c = getThemeColors(theme);

  const handleGoHome = () => {
    if (onGoHome) {
      onGoHome();
    } else {
      navigate('/', { replace: true });
    }
  };

  const handleGoBack = () => {
    navigate(-1);
  };

  return (
    <main id="main-content" className="min-h-screen px-5 pb-10 pt-12 text-center sm:pt-20" style={{ background: c.background, color: c.textPrimary }}>
      <h1 className="flex items-center justify-center gap-3 text-[clamp(110px,30vw,230px)] font-extrabold leading-none tracking-[-.06em] text-[#EAB308]" aria-label={String(errorCode)}>
        {errorCode === 404 ? <>4<Gear name="cappuccino" className="h-[.62em] w-auto" lazy={false} />4</> : errorCode}
      </h1>
      <h2 className="site-heading mt-6">{fullStop(errorContent.title)}</h2>
      <p className="site-lead mx-auto mt-4">{errorContent.message}</p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <button type="button" className="site-button" onClick={handleGoHome}>На главную</button>
        <button type="button" className="site-button is-quiet" onClick={handleGoBack}>Назад</button>
      </div>
      <p className="mt-8 text-sm lowercase" style={{ color: c.textSecondary }}>
        Если проблема не уходит, <a href={`mailto:${LEGAL.contactEmail}`} className="font-semibold underline underline-offset-4">напиши нам</a>.
      </p>
    </main>
  );
};

export default ErrorPage;
