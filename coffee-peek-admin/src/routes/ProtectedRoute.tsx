import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { LoadError } from '../components/ui/LoadError';
import { useUser } from '../contexts/UserContext';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requireAdmin?: boolean;
  requireModerator?: boolean;
  requireOwner?: boolean;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  requireAdmin = false,
  requireModerator = false,
  requireOwner = false,
}) => {
  const { user, isLoading, isAdmin, isModerator, isOwner, ownerCheck, retryOwnerCheck } = useUser();
  const location = useLocation();

  // Moderators keep working while ownership is unknown; only the owner pages wait for it.
  if (isLoading || (requireOwner && ownerCheck === 'pending')) {
    return (
      <div className="min-h-screen bg-background-dark flex items-center justify-center">
        <div className="animate-spin w-6 h-6 border-2 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  if (ownerCheck === 'error' && (!user || requireOwner)) {
    return (
      <div className="mx-auto w-full max-w-lg p-4 pt-16">
        <LoadError message="Не удалось проверить доступ к вашим кофейням. Проверьте соединение и повторите." onRetry={retryOwnerCheck} />
      </div>
    );
  }

  if (!user || (!isAdmin && !isModerator && !isOwner)) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (requireAdmin && !isAdmin) {
    return <Navigate to="/dashboard" replace />;
  }

  if (requireModerator && !isModerator) {
    return <Navigate to="/dashboard" replace />;
  }

  if (requireOwner && !isOwner) {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
};
