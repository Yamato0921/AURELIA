import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import type { PermissionCode } from '@/utils/permissions';
import { getDefaultRouteForRole } from '@/utils/permissions';
import { SupabaseSetupNotice } from './SupabaseSetupNotice';

export const ProtectedRoute: React.FC<{
  permission?: PermissionCode;
  children: React.ReactNode;
}> = ({ permission, children }) => {
  const { isConfigured, loading, session, profile, can } = useAuth();
  const location = useLocation();

  if (!isConfigured) {
    return <SupabaseSetupNotice />;
  }

  if (loading) {
    return (
      <div className="min-h-dvh flex items-center justify-center">
        <div className="glass-panel rounded-2xl px-8 py-6 text-center">
          <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-amber-300 border-t-transparent" />
          <p className="text-sm text-slate-300">Verificando sesión y permisos...</p>
        </div>
      </div>
    );
  }

  if (!session || !profile) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (permission && !can(permission)) {
    return <Navigate to={getDefaultRouteForRole(profile.role_code)} replace />;
  }

  return <>{children}</>;
};
