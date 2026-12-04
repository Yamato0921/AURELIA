import React, { useCallback, useEffect, useState } from 'react';
import { CreditCard, Banknote, QrCode, ArrowRightLeft, CheckCircle2, Globe } from 'lucide-react';
import { AdminLayout } from '@/components/ui/AdminLayout';
import { Badge, OrderStatusBadge } from '@/components/ui/Badge';
import { Card, EmptyState } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { orderService } from '@/services/orderService';
import type { Order, PaymentMethod } from '@/types/domain';
import { formatClockTime, formatCurrency, getFriendlyErrorMessage } from '@/utils/format';

export const CashierPage: React.FC = () => {
  const { branch, restaurant } = useAuth();
  const { notify } = useToast();

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [method, setMethod] = useState<PaymentMethod>('CARD');
  const [tipPercent, setTipPercent] = useState<number>(10);
  const [reference, setReference] = useState('');
  const [processing, setProcessing] = useState(false);

  const loadOrders = useCallback(async () => {
    if (!branch?.id) return;
    try {
      const rows = await orderService.fetchBranchOrders(branch.id, [
        'CONFIRMED',
        'PREPARING',
        'READY',
        'SERVED',
        'COMPLETED',
      ]);
      setOrders(rows);
    } catch (err) {
      notify('ERROR', 'Error cargando cuentas', getFriendlyErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [branch?.id, notify]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    if (!branch?.id) return;
    return orderService.subscribeBranchRealtime(branch.id, {
      onOrdersChange: () => void loadOrders(),
    });
  }, [branch?.id, loadOrders]);

  const openOrders = orders.filter((o) => !['COMPLETED', 'CANCELLED'].includes(o.status));
  const completedOrders = orders.filter((o) => o.status === 'COMPLETED').slice(0, 12);

  const handleCharge = async () => {
    if (!selectedOrder) return;
    setProcessing(true);
    try {
      const tipAmount = Math.round((selectedOrder.total * tipPercent) / 100);
      await orderService.registerPayment({
        orderId: selectedOrder.id,
        amount: selectedOrder.total,
        tipAmount,
        method,
        reference: reference.trim() || undefined,
      });
      notify('SUCCESS', `Cuenta #${selectedOrder.order_number} cobrada`, `Método: ${method}`);
      setSelectedOrder(null);
      setReference('');
      await loadOrders();
    } catch (err) {
      notify('ERROR', 'No fue posible registrar el cobro', getFriendlyErrorMessage(err));
    } finally {
      setProcessing(false);
    }
  };

  return (
    <AdminLayout
      title="Caja & Cuentas"
      subtitle="Gestión de cobros, propinas, descuentos y cierre de mesas"
    >
      {loading ? (
        <div className="h-64 animate-pulse rounded-2xl bg-white/5" />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <section className="lg:col-span-2 space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-amber-200">
              Cuentas abiertas ({openOrders.length})
            </h2>
            {openOrders.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="h-6 w-6" />}
                title="No hay cuentas pendientes"
                description="Los pedidos confirmados o servidos aparecerán aquí listos para cobro."
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {openOrders.map((ord) => (
                  <Card key={ord.id} className="space-y-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-lg font-bold text-stone-100">
                          {ord.table?.name || 'Para llevar'} · #{ord.order_number}
                        </p>
                        <p className="text-xs text-slate-400">{formatClockTime(ord.created_at)}</p>
                      </div>
                      <OrderStatusBadge status={ord.status} />
                    </div>

                    <div className="space-y-1 border-y border-white/10 py-2 text-xs text-slate-300">
                      <div className="flex justify-between">
                        <span>Subtotal</span>
                        <span>{formatCurrency(ord.subtotal, restaurant?.currency)}</span>
                      </div>
                      {ord.discount_total > 0 && (
                        <div className="flex justify-between text-emerald-300">
                          <span>Descuento</span>
                          <span>-{formatCurrency(ord.discount_total, restaurant?.currency)}</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span>Impuesto incluido</span>
                        <span>{formatCurrency(ord.tax_total, restaurant?.currency)}</span>
                      </div>
                      <div className="flex justify-between text-sm font-bold text-amber-200 pt-1">
                        <span>Total cuenta</span>
                        <span>{formatCurrency(ord.total, restaurant?.currency)}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedOrder(ord)}
                      className="w-full rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 py-2.5 text-xs font-bold text-slate-950"
                    >
                      Cobrar cuenta
                    </button>
                  </Card>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
              Últimos cobros cerrados
            </h2>
            <Card className="space-y-2.5">
              {completedOrders.length === 0 ? (
                <p className="text-xs text-slate-400">Aún no hay cobros cerrados hoy.</p>
              ) : (
                completedOrders.map((ord) => (
                  <div key={ord.id} className="flex items-center justify-between border-b border-white/10 pb-2 last:border-0 text-xs">
                    <div>
                      <p className="font-semibold text-stone-100">
                        #{ord.order_number} · {ord.table?.name || 'General'}
                      </p>
                      <p className="text-slate-400">{formatClockTime(ord.completed_at || ord.created_at)}</p>
                    </div>
                    <Badge tone="emerald">{formatCurrency(ord.total + ord.tip_total, restaurant?.currency)}</Badge>
                  </div>
                ))
              )}
            </Card>
          </section>
        </div>
      )}

      <Modal
        open={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        title={`Cobrar Pedido #${selectedOrder?.order_number || ''}`}
        subtitle={selectedOrder?.table?.name || 'Cuenta general'}
      >
        {selectedOrder && (
          <div className="space-y-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Método de pago</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(
                  [
                    ['CASH', 'Efectivo', <Banknote key="c" className="h-4 w-4" />],
                    ['CARD', 'Tarjeta', <CreditCard key="t" className="h-4 w-4" />],
                    ['TRANSFER', 'Transferencia', <ArrowRightLeft key="tr" className="h-4 w-4" />],
                    ['QR', 'QR Bancario', <QrCode key="q" className="h-4 w-4" />],
                    ['ONLINE_GATEWAY', 'Pasarela (Pend.)', <Globe key="g" className="h-4 w-4" />],
                  ] as Array<[PaymentMethod, string, React.ReactNode]>
                ).map(([m, label, icon]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMethod(m)}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold ${
                      method === m
                        ? 'border-amber-400 bg-amber-400/15 text-amber-200'
                        : 'border-white/10 bg-white/5 text-slate-300'
                    }`}
                  >
                    {icon}
                    <span>{label}</span>
                  </button>
                ))}
              </div>
              {method === 'ONLINE_GATEWAY' && (
                <p className="mt-2 rounded-xl bg-amber-500/10 border border-amber-400/25 p-2.5 text-[11px] text-amber-200">
                  Pendiente de implementación: configura una pasarela externa antes de procesar pagos online reales.
                </p>
              )}
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Propina voluntaria</p>
              <div className="flex gap-2">
                {[0, 10, 15].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setTipPercent(pct)}
                    className={`flex-1 rounded-xl border py-2 text-xs font-semibold ${
                      tipPercent === pct
                        ? 'border-indigo-400 bg-indigo-500/25 text-white'
                        : 'border-white/10 bg-white/5 text-slate-300'
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="pay-ref" className="block text-xs text-slate-400 mb-1">
                Referencia / Comprobante (opcional)
              </label>
              <input
                id="pay-ref"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Ej: Aprobación #482910"
                className="w-full rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-sm text-stone-100"
              />
            </div>

            <div className="rounded-2xl bg-white/5 p-4 space-y-1 text-sm">
              <div className="flex justify-between text-slate-300">
                <span>Consumo</span>
                <span>{formatCurrency(selectedOrder.total, restaurant?.currency)}</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Propina ({tipPercent}%)</span>
                <span>{formatCurrency(Math.round((selectedOrder.total * tipPercent) / 100), restaurant?.currency)}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-amber-200 pt-2 border-t border-white/10">
                <span>Total a cobrar</span>
                <span>
                  {formatCurrency(
                    selectedOrder.total + Math.round((selectedOrder.total * tipPercent) / 100),
                    restaurant?.currency
                  )}
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={processing || method === 'ONLINE_GATEWAY'}
              onClick={handleCharge}
              className="w-full rounded-xl bg-gradient-to-r from-emerald-400 to-emerald-500 py-3 text-sm font-bold text-slate-950 disabled:opacity-45"
            >
              {processing ? 'Procesando cobro...' : 'Confirmar pago y liberar mesa'}
            </button>
          </div>
        )}
      </Modal>
    </AdminLayout>
  );
};
