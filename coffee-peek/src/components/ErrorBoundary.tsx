import React from 'react';
import { logger } from '../utils/logger';
import { updatePageMetadata } from '../hooks/usePageTitle';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  resetKey?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/** Без неё любая ошибка рендера (или повторно упавший lazy-чанк) даёт белый экран. */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo) {
    logger.error('[ErrorBoundary]', error, info.componentStack);
    if (typeof window !== 'undefined' && typeof document !== 'undefined' && document.head) {
      updatePageMetadata('Что-то пошло не так', window.location?.pathname || '/', { noindex: true });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="min-h-screen flex items-center justify-center bg-[#1A1412] px-4 text-white">
          <div className="max-w-md w-full rounded-[28px] border border-[#3D2F28] bg-[#2D241F] p-6 text-center space-y-4">
            <h1 className="site-heading">Что-то пошло не так.</h1>
            <p className="text-sm lowercase text-[#A39E93] leading-relaxed">
              Не удалось отобразить страницу. Попробуй открыть её заново.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false })}
                className="min-h-11 rounded-full border border-[#3D2F28] px-5 text-sm font-semibold lowercase text-white hover:border-[#EAB308]"
              >
                Повторить
              </button>
              <button
                type="button"
                onClick={() => window.location.assign('/')}
                className="min-h-11 rounded-full bg-[#EAB308] px-5 text-sm font-semibold lowercase text-[#1A1412]"
              >
                На главную
              </button>
            </div>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}
