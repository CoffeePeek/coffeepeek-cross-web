import React from 'react';
import { Button } from './ui/Button';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  resetKey?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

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
    console.error('[Admin ErrorBoundary]', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[50vh] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-border-light dark:border-border-dark bg-white dark:bg-surface-dark p-6 text-center space-y-4">
            <h2 className="font-display text-lg font-bold text-text-main dark:text-white">
              Не удалось отобразить раздел
            </h2>
            <p className="text-sm text-text-muted dark:text-stone-400 font-body">
              Произошла ошибка интерфейса или устарела версия приложения. Попробуйте обновить страницу.
            </p>
            <div className="flex justify-center gap-2">
              <Button type="button" variant="secondary" onClick={() => this.setState({ hasError: false })}>
                Повторить
              </Button>
              <Button type="button" variant="primary" onClick={() => window.location.reload()}>
                Обновить страницу
              </Button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
