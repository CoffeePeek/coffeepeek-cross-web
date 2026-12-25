import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useUser } from '../../contexts/UserContext';

export function StaffDiscoveryRoute({ children }: { children: ReactNode }) {
  const { isOwner, isAdmin, isModerator } = useUser();
  return isOwner && !isAdmin && !isModerator ? <Navigate to="/my-shops" replace /> : children;
}
