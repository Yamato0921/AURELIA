import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, FileClock } from 'lucide-react';
import { AdminLayout } from '@/components/ui/AdminLayout';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { adminService } from '@/services/adminService';
import type { AuditLog, UserProfile } from '@/types/domain';
import { getFriendlyErrorMessage } from '@/utils/format';

export const UsersAuditPage: React.FC = () => {
  const { restaurant } = useAuth();
  const { notify } = useToast();

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  const loadAll = useCallback(async () => {
    if (!restaurant?.id) return;
    try {
      const data = await adminService.fetchUsersAndAudit(restaurant.id);
      setUsers(data.users);
      setAuditLogs(data.auditLogs);
    } catch (err) {
      notify('ERROR', 'Error cargando usuarios y auditoría', getFriendlyErrorMessage(err));
    }
  }, [notify, restaurant?.id]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  return (
    <AdminLayout
      title="Usuarios, Roles & Auditoría"
      subtitle="Control de acceso basado en roles (RBAC + RLS) y bitácora inmutable de acciones críticas"
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="space-y-4">
          <h2 className="text-base font-semibold text-stone-100 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-amber-300" /> Personal registrado ({users.length})
          </h2>
          <div className="space-y-2.5">
            {users.map((u) => (
              <div key={u.id} className="flex items-center justify-between rounded-xl bg-white/5 p-3 text-xs">
                <div>
                  <p className="font-semibold text-stone-100">{u.full_name}</p>
                  <p className="text-slate-400">{u.email}</p>
                </div>
                <Badge tone={u.role_code === 'ADMIN' ? 'gold' : 'indigo'}>{u.role_code}</Badge>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-slate-400">
            Para alta segura de nuevas cuentas de personal, crea el usuario en Supabase Auth y vincúlalo en la tabla{' '}
            <code>users</code> con su <code>role_code</code>.
          </p>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-base font-semibold text-stone-100 flex items-center gap-2">
            <FileClock className="h-4 w-4 text-indigo-300" /> Registro de Auditoría ({auditLogs.length})
          </h2>
          <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
            {auditLogs.length === 0 ? (
              <p className="text-xs text-slate-400">Sin eventos auditados aún.</p>
            ) : (
              auditLogs.map((log) => (
                <div key={log.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <Badge tone="indigo">{log.action}</Badge>
                    <span className="text-slate-400">{new Date(log.created_at).toLocaleString('es-CO')}</span>
                  </div>
                  <p className="text-stone-100">
                    Entidad: <strong>{log.entity_type}</strong> · Por: {log.user_email || 'Sistema'}
                  </p>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </AdminLayout>
  );
};
