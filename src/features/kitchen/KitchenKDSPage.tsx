import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BellRing, ChefHat, Clock, Flame, Volume2, VolumeX, CheckCircle2, AlertTriangle } from 'lucide-react';
import { AdminLayout } from '@/components/ui/AdminLayout';
import { Badge, KitchenLoadBadge } from '@/components/ui/Badge';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { orderService } from '@/services/orderService';
import type { Order, OrderStatus } from '@/types/domain';
import { formatClockTime, formatTimeAgo, getFriendlyErrorMessage } from '@/utils/format';
import { calculateKitchenLoad } from '@/utils/kitchenLoad';

function playKitchenChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.46);
  } catch {
    // Audio bloqueado por autoplay del navegador
  }
}

export const KitchenKDSPage: React.FC = () => {
  const { branch } = useAuth();
  const { notify } = useToast();

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [nowMs, setNowMs] = useState(Date.now());
  const seenOrderIds = useRef<Set<string>>(new Set());

  const loadOrders = useCallback(async () => {
    if (!branch?.id) return;
    try {
      const rows = await orderService.fetchBranchOrders(branch.id, [
        'PENDING',
        'CONFIRMED',
        'PREPARING',
        'READY',
        'SERVED',
      ]);
      // Detectar pedidos nuevos para alarma visual/sonora
      const fresh = rows.filter(
        (r) => (r.status === 'PENDING' || r.status === 'CONFIRMED') && !seenOrderIds.current.has(r.id)
      );
      if (seenOrderIds.current.size > 0 && fresh.length > 0) {
        if (soundEnabled) playKitchenChime();
        notify('INFO', `Nuevo pedido #${fresh[0].order_number}`, fresh[0].table?.name || 'Para llevar');
      }
      rows.forEach((r) => seenOrderIds.current.add(r.id));
      setOrders(rows);
    } catch (err) {
      notify('ERROR', 'Error cargando comandas', getFriendlyErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [branch?.id, notify, soundEnabled]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    if (!branch?.id) return;
    return orderService.subscribeBranchRealtime(branch.id, {
      onOrdersChange: () => {
        void loadOrders();
      },
    });
  }, [branch?.id, loadOrders]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const handleTransition = async (orderId: string, nextStatus: OrderStatus) => {
    try {
      await orderService.transitionStatus(orderId, nextStatus);
      await loadOrders();
    } catch (err) {
      notify('ERROR', 'No se pudo actualizar la comanda', getFriendlyErrorMessage(err));
    }
  };

  const loadSummary = useMemo(
    () => calculateKitchenLoad(orders, branch?.kitchen_stations ?? 4, 10, nowMs),
    [branch?.kitchen_stations, nowMs, orders]
  );

  const columns: Array<{
    title: string;
    statuses: OrderStatus[];
    accent: string;
    nextAction?: { status: OrderStatus; label: string; btnClass: string };
  }> = [
    {
      title: 'NUEVOS',
      statuses: ['PENDING', 'CONFIRMED'],
      accent: 'border-amber-400/40',
      nextAction: {
        status: 'PREPARING',
        label: 'Iniciar preparación',
        btnClass: 'bg-indigo-500 hover:bg-indigo-400 text-white',
      },
    },
    {
      title: 'PREPARANDO',
      statuses: ['PREPARING'],
      accent: 'border-violet-400/40',
      nextAction: {
        status: 'READY',
        label: 'Marcar LISTO',
        btnClass: 'bg-emerald-500 hover:bg-emerald-400 text-slate-950',
      },
    },
    {
      title: 'LISTOS',
      statuses: ['READY'],
      accent: 'border-emerald-400/40',
      nextAction: {
        status: 'SERVED',
        label: 'Entregado',
        btnClass: 'bg-amber-400 hover:bg-amber-300 text-slate-950',
      },
    },
    {
      title: 'ENTREGADOS',
      statuses: ['SERVED'],
      accent: 'border-slate-500/40',
    },
  ];

  return (
    <AdminLayout
      title="Cocina — KDS en Tiempo Real"
      subtitle="Pantalla de comandas de alto contraste con temporizadores y alerta sonora"
      actions={
        <div className="flex items-center gap-2">
          <KitchenLoadBadge state={loadSummary.state} />
          <Badge tone="indigo">Prom: {loadSummary.avgMinutes} min</Badge>
          <button
            type="button"
            onClick={() => setSoundEnabled((s) => !s)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-stone-100"
          >
            {soundEnabled ? <Volume2 className="h-4 w-4 text-emerald-300" /> : <VolumeX className="h-4 w-4 text-slate-400" />}
            {soundEnabled ? 'Sonido ON' : 'Silencio'}
          </button>
        </div>
      }
    >
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-96 animate-pulse rounded-2xl bg-white/5" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {columns.map((col) => {
            const colOrders = orders.filter((o) => col.statuses.includes(o.status));
            return (
              <section key={col.title} className={`glass-panel rounded-2xl border-t-4 ${col.accent} p-3 flex flex-col min-h-[70dvh]`}>
                <div className="flex items-center justify-between px-2 pb-3 border-b border-white/10">
                  <h2 className="text-sm font-bold tracking-wider text-stone-100 flex items-center gap-2">
                    {col.title === 'NUEVOS' && <BellRing className="h-4 w-4 text-amber-300" />}
                    {col.title === 'PREPARANDO' && <Flame className="h-4 w-4 text-violet-300" />}
                    {col.title === 'LISTOS' && <CheckCircle2 className="h-4 w-4 text-emerald-300" />}
                    {col.title === 'ENTREGADOS' && <ChefHat className="h-4 w-4 text-slate-300" />}
                    {col.title}
                  </h2>
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-bold text-stone-100">
                    {colOrders.length}
                  </span>
                </div>

                <div className="mt-3 space-y-3 flex-1 overflow-y-auto">
                  {colOrders.length === 0 ? (
                    <p className="py-10 text-center text-xs text-slate-500">Sin comandas en esta columna</p>
                  ) : (
                    colOrders.map((order) => {
                      const elapsedMin = Math.floor((nowMs - new Date(order.created_at).getTime()) / 60000);
                      const isDelayed = elapsedMin >= (order.estimated_prep_minutes || 18) && order.status !== 'SERVED';

                      return (
                        <article
                          key={order.id}
                          className={`rounded-2xl border p-4 space-y-3 transition ${
                            isDelayed
                              ? 'border-rose-500/60 bg-rose-950/35'
                              : order.status === 'READY'
                                ? 'border-emerald-400/50 bg-emerald-950/25 animate-soft-pulse'
                                : 'border-white/10 bg-slate-950/75'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <span className="text-xl font-extrabold text-amber-200">#{order.order_number}</span>
                              <p className="text-sm font-semibold text-white">
                                {order.table?.name || 'Para llevar'}
                              </p>
                            </div>
                            <div className="text-right">
                              <span
                                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold ${
                                  isDelayed ? 'bg-rose-500 text-white' : 'bg-white/10 text-stone-100'
                                }`}
                              >
                                {isDelayed && <AlertTriangle className="h-3.5 w-3.5" />}
                                <Clock className="h-3.5 w-3.5" />
                                {formatTimeAgo(order.created_at, nowMs)}
                              </span>
                              <p className="mt-1 text-[11px] text-slate-400">{formatClockTime(order.created_at)}</p>
                            </div>
                          </div>

                          <ul className="space-y-2 border-y border-white/10 py-2.5">
                            {order.items?.map((item) => (
                              <li key={item.id} className="text-sm">
                                <div className="flex items-baseline gap-2 font-semibold text-stone-100">
                                  <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-xs text-amber-200">
                                    {item.quantity}×
                                  </span>
                                  <span>
                                    {item.product_name}
                                    {item.variant_name ? ` — ${item.variant_name}` : ''}
                                  </span>
                                </div>
                                {item.modifiers && item.modifiers.length > 0 && (
                                  <p className="ml-7 text-xs text-indigo-300">
                                    {item.modifiers.map((m) => m.option_name).join(' • ')}
                                  </p>
                                )}
                                {item.notes && (
                                  <p className="ml-7 mt-0.5 text-xs font-medium text-amber-300">Nota: {item.notes}</p>
                                )}
                              </li>
                            ))}
                          </ul>

                          {order.notes && (
                            <p className="rounded-xl bg-amber-400/10 px-2.5 py-1.5 text-xs text-amber-200">
                              Obs. mesa: {order.notes}
                            </p>
                          )}

                          <div className="flex gap-2">
                            {order.status === 'PENDING' && (
                              <button
                                type="button"
                                onClick={() => handleTransition(order.id, 'CONFIRMED')}
                                className="flex-1 rounded-xl bg-amber-400 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-300"
                              >
                                Confirmar
                              </button>
                            )}
                            {col.nextAction && order.status !== 'PENDING' && (
                              <button
                                type="button"
                                onClick={() => handleTransition(order.id, col.nextAction!.status)}
                                className={`flex-1 rounded-xl py-2.5 text-xs font-bold ${col.nextAction.btnClass}`}
                              >
                                {col.nextAction.label}
                              </button>
                            )}
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </AdminLayout>
  );
};
