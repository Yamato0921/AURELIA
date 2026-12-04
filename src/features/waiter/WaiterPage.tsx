import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCircle2, Clock, CreditCard, Utensils } from 'lucide-react';
import { AdminLayout } from '@/components/ui/AdminLayout';
import { Badge, OrderStatusBadge, TableStatusIndicator } from '@/components/ui/Badge';
import { Card, EmptyState } from '@/components/ui/Card';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { catalogService } from '@/services/catalogService';
import { orderService } from '@/services/orderService';
import type { Order, RestaurantTable, StaffRequest, StaffRequestStatus } from '@/types/domain';
import { formatClockTime, formatCurrency, getFriendlyErrorMessage } from '@/utils/format';

export const WaiterPage: React.FC = () => {
  const { branch, profile, restaurant } = useAuth();
  const { notify } = useToast();

  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [requests, setRequests] = useState<StaffRequest[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    if (!branch?.id) return;
    try {
      const [{ tables: tbls }, ordRows, reqRows] = await Promise.all([
        catalogService.fetchTablesAndQRs(branch.id),
        orderService.fetchBranchOrders(branch.id, ['PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'SERVED']),
        orderService.fetchStaffRequests(branch.id),
      ]);
      setTables(tbls);
      setOrders(ordRows);
      setRequests(reqRows);
    } catch (err) {
      notify('ERROR', 'Error cargando operación de meseros', getFriendlyErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [branch?.id, notify]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!branch?.id) return;
    return orderService.subscribeBranchRealtime(branch.id, {
      onOrdersChange: () => void loadAll(),
      onRequestsChange: () => void loadAll(),
      onTablesChange: () => void loadAll(),
    });
  }, [branch?.id, loadAll]);

  const handleRequestStatus = async (reqId: string, status: StaffRequestStatus) => {
    if (!profile) return;
    try {
      await orderService.updateStaffRequestStatus(reqId, status, profile.id);
      await loadAll();
      notify('SUCCESS', 'Solicitud actualizada');
    } catch (err) {
      notify('ERROR', 'No fue posible actualizar la solicitud', getFriendlyErrorMessage(err));
    }
  };

  const handleDeliverOrder = async (orderId: string) => {
    try {
      await orderService.transitionStatus(orderId, 'SERVED');
      await loadAll();
      notify('SUCCESS', 'Pedido marcado como entregado');
    } catch (err) {
      notify('ERROR', 'No se pudo entregar el pedido', getFriendlyErrorMessage(err));
    }
  };

  const handleConfirmOrder = async (orderId: string) => {
    try {
      await orderService.transitionStatus(orderId, 'CONFIRMED');
      await loadAll();
      notify('SUCCESS', 'Pedido confirmado y enviado a cocina');
    } catch (err) {
      notify('ERROR', 'No se pudo confirmar el pedido', getFriendlyErrorMessage(err));
    }
  };

  const activeRequests = requests.filter((r) => r.status !== 'RESOLVED');
  const readyOrders = orders.filter((o) => o.status === 'READY');
  const pendingOrders = orders.filter((o) => o.status === 'PENDING');

  return (
    <AdminLayout
      title="Meseros — Atención en Sala"
      subtitle="Solicitudes en tiempo real, pedidos listos para entregar y estado de mesas"
    >
      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-64 animate-pulse rounded-2xl bg-white/5" />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Solicitudes Activas */}
          <section className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-amber-200 flex items-center gap-2">
              <Bell className="h-4 w-4" /> Solicitudes activas ({activeRequests.length})
            </h2>
            {activeRequests.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="h-6 w-6" />}
                title="Todas las solicitudes atendidas"
                description="Cuando una mesa llame al mesero o pida la cuenta aparecerá aquí al instante."
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {activeRequests.map((req) => (
                  <Card key={req.id} className="border-amber-400/30 space-y-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-base font-bold text-stone-100">{req.table?.name || 'Mesa'}</p>
                        <p className="text-xs text-slate-400">{formatClockTime(req.created_at)}</p>
                      </div>
                      <Badge tone={req.request_type === 'BILL' ? 'rose' : 'amber'}>
                        {req.request_type === 'BILL' ? <CreditCard className="h-3 w-3" /> : <Bell className="h-3 w-3" />}
                        {req.request_type}
                      </Badge>
                    </div>
                    {req.message && <p className="text-sm text-slate-200">{req.message}</p>}
                    <div className="flex gap-2">
                      {req.status === 'PENDING' && (
                        <button
                          type="button"
                          onClick={() => handleRequestStatus(req.id, 'ACKNOWLEDGED')}
                          className="flex-1 rounded-xl bg-indigo-500/25 px-3 py-2 text-xs font-semibold text-indigo-100 hover:bg-indigo-500/40"
                        >
                          En camino
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRequestStatus(req.id, 'RESOLVED')}
                        className="flex-1 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                      >
                        Resolver
                      </button>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </section>

          {/* Pedidos Listos y Por Confirmar */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="space-y-3">
              <h3 className="text-sm font-semibold text-emerald-300 flex items-center gap-2">
                <Utensils className="h-4 w-4" /> Listos en cocina ({readyOrders.length})
              </h3>
              {readyOrders.length === 0 ? (
                <p className="text-xs text-slate-400 py-4">No hay platos esperando entrega.</p>
              ) : (
                readyOrders.map((ord) => (
                  <div key={ord.id} className="flex items-center justify-between rounded-xl bg-emerald-500/10 border border-emerald-400/25 p-3">
                    <div>
                      <p className="font-bold text-stone-100">
                        Pedido #{ord.order_number} · {ord.table?.name || 'Para llevar'}
                      </p>
                      <p className="text-xs text-slate-300">
                        {ord.items?.map((i) => `${i.quantity}× ${i.product_name}`).join(', ')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeliverOrder(ord.id)}
                      className="rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950"
                    >
                      Entregar
                    </button>
                  </div>
                ))
              )}
            </Card>

            <Card className="space-y-3">
              <h3 className="text-sm font-semibold text-amber-200 flex items-center gap-2">
                <Clock className="h-4 w-4" /> Por confirmar ({pendingOrders.length})
              </h3>
              {pendingOrders.length === 0 ? (
                <p className="text-xs text-slate-400 py-4">No hay pedidos pendientes de confirmación.</p>
              ) : (
                pendingOrders.map((ord) => (
                  <div key={ord.id} className="flex items-center justify-between rounded-xl bg-amber-400/10 border border-amber-400/25 p-3">
                    <div>
                      <p className="font-bold text-stone-100">
                        Pedido #{ord.order_number} · {ord.table?.name || 'Para llevar'}
                      </p>
                      <p className="text-xs text-slate-300">
                        {formatCurrency(ord.total, restaurant?.currency)} · {ord.items?.length ?? 0} item(s)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleConfirmOrder(ord.id)}
                      className="rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-bold text-slate-950"
                    >
                      Confirmar
                    </button>
                  </div>
                ))
              )}
            </Card>
          </section>

          {/* Mapa rápido de Mesas */}
          <section className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">Estado de Mesas</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
              {tables.map((t) => {
                const tableOrder = orders.find((o) => o.table_id === t.id);
                return (
                  <Card key={t.id} className="p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-stone-100">{t.name}</span>
                      <span className="text-[11px] text-slate-400">{t.capacity}p</span>
                    </div>
                    <TableStatusIndicator status={t.status} />
                    {tableOrder && (
                      <div className="pt-1 border-t border-white/10 flex items-center justify-between text-xs">
                        <OrderStatusBadge status={tableOrder.status} />
                        <span className="font-semibold text-amber-200">
                          {formatCurrency(tableOrder.total, restaurant?.currency)}
                        </span>
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </AdminLayout>
  );
};
