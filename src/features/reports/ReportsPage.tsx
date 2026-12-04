import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Award, Download, TrendingUp } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AdminLayout } from '@/components/ui/AdminLayout';
import { Badge } from '@/components/ui/Badge';
import { Card, StatCard } from '@/components/ui/Card';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { adminService } from '@/services/adminService';
import type { Expense, Order } from '@/types/domain';
import { formatCurrency, getFriendlyErrorMessage } from '@/utils/format';

type PeriodFilter = 'TODAY' | 'WEEK' | 'MONTH' | 'YEAR';

export const ReportsPage: React.FC = () => {
  const { restaurant, branch } = useAuth();
  const { notify } = useToast();

  const [period, setPeriod] = useState<PeriodFilter>('MONTH');
  const [orders, setOrders] = useState<Order[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);

  const loadData = useCallback(async () => {
    if (!branch?.id || !restaurant?.id) return;
    try {
      const data = await adminService.fetchAnalyticsBundle(branch.id, restaurant.id);
      setOrders(data.orders);
      setExpenses(data.expenses);
    } catch (err) {
      notify('ERROR', 'Error cargando reportes', getFriendlyErrorMessage(err));
    }
  }, [branch?.id, notify, restaurant?.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredOrders = useMemo(() => {
    const now = new Date();
    const start = new Date(now);
    if (period === 'TODAY') start.setHours(0, 0, 0, 0);
    else if (period === 'WEEK') start.setDate(now.getDate() - 7);
    else if (period === 'MONTH') start.setDate(1);
    else start.setMonth(0, 1);

    return orders.filter((o) => o.status !== 'CANCELLED' && new Date(o.created_at) >= start);
  }, [orders, period]);

  const summary = useMemo(() => {
    const totalSales = filteredOrders.reduce((s, o) => s + o.total, 0);
    const ingredientCost = filteredOrders.reduce(
      (s, o) => s + (o.items?.reduce((is, it) => is + it.unit_cost * it.quantity, 0) ?? 0),
      0
    );
    const grossProfit = totalSales - ingredientCost;
    const operatingExpenses = expenses.reduce((s, e) => s + e.amount, 0);
    const estimatedNetProfit = grossProfit - operatingExpenses;

    const productMap = new Map<string, { name: string; qty: number; revenue: number; cost: number }>();
    for (const o of filteredOrders) {
      for (const it of o.items ?? []) {
        const prev = productMap.get(it.product_id) ?? { name: it.product_name, qty: 0, revenue: 0, cost: 0 };
        prev.qty += it.quantity;
        prev.revenue += it.line_total;
        prev.cost += it.unit_cost * it.quantity;
        productMap.set(it.product_id, prev);
      }
    }

    const ranking = [...productMap.values()].sort((a, b) => b.qty - a.qty);
    const byMargin = [...productMap.values()].sort((a, b) => (b.revenue - b.cost) - (a.revenue - a.cost));

    return {
      totalSales,
      ingredientCost,
      grossProfit,
      operatingExpenses,
      estimatedNetProfit,
      ranking,
      byMargin,
    };
  }, [expenses, filteredOrders]);

  const exportCSV = () => {
    const headers = ['Pedido', 'Fecha', 'Estado', 'Subtotal', 'Descuento', 'Total'];
    const rows = filteredOrders.map((o) => [
      o.order_number,
      o.created_at,
      o.status,
      o.subtotal,
      o.discount_total,
      o.total,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aurelia-reporte-${period.toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify('SUCCESS', 'Reporte CSV exportado');
  };

  return (
    <AdminLayout
      title="Ventas, Utilidades & Reportes"
      subtitle="Análisis financiero, ranking de productos, costos de receta y exportación"
      actions={
        <div className="flex flex-wrap gap-2">
          {(['TODAY', 'WEEK', 'MONTH', 'YEAR'] as PeriodFilter[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                period === p ? 'bg-amber-400 text-slate-950' : 'bg-white/5 text-slate-300'
              }`}
            >
              {p === 'TODAY' ? 'Hoy' : p === 'WEEK' ? 'Semana' : p === 'MONTH' ? 'Mes' : 'Año'}
            </button>
          ))}
          <button
            type="button"
            onClick={exportCSV}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-slate-950"
          >
            <Download className="h-3.5 w-3.5" /> Exportar CSV
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard
            label="Ventas totales"
            value={formatCurrency(summary.totalSales, restaurant?.currency)}
            hint={`${filteredOrders.length} pedidos`}
            accent="gold"
          />
          <StatCard
            label="Costo de ingredientes"
            value={formatCurrency(summary.ingredientCost, restaurant?.currency)}
            hint="Calculado desde recetas BOM"
            accent="indigo"
          />
          <StatCard
            label="Utilidad bruta"
            value={formatCurrency(summary.grossProfit, restaurant?.currency)}
            hint="Ventas - Costo ingredientes"
            accent="emerald"
          />
          <StatCard
            label="Utilidad neta est."
            value={formatCurrency(summary.estimatedNetProfit, restaurant?.currency)}
            hint={`Gastos op: ${formatCurrency(summary.operatingExpenses, restaurant?.currency)}`}
            icon={<TrendingUp className="h-5 w-5" />}
            accent={summary.estimatedNetProfit >= 0 ? 'emerald' : 'rose'}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="space-y-4">
            <h2 className="text-base font-semibold text-stone-100 flex items-center gap-2">
              <Award className="h-4 w-4 text-amber-300" /> Productos más vendidos
            </h2>
            <div className="space-y-2.5">
              {summary.ranking.length === 0 ? (
                <p className="text-xs text-slate-400">Sin ventas en el período seleccionado.</p>
              ) : (
                summary.ranking.slice(0, 8).map((item, idx) => (
                  <div key={item.name} className="flex items-center justify-between rounded-xl bg-white/5 px-3.5 py-2.5 text-xs">
                    <div className="flex items-center gap-2.5">
                      <span className="text-base">
                        {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}
                      </span>
                      <span className="font-semibold text-stone-100">{item.name}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge tone="indigo">{item.qty} und.</Badge>
                      <span className="font-bold text-amber-200">
                        {formatCurrency(item.revenue, restaurant?.currency)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>

          <Card className="space-y-4">
            <h2 className="text-base font-semibold text-stone-100">Rentabilidad por producto (Top Margen)</h2>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.byMargin.slice(0, 6).map((p) => ({ name: p.name.slice(0, 14), margen: p.revenue - p.cost }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="name" stroke="#94A3B8" fontSize={11} />
                  <YAxis stroke="#94A3B8" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0B1021',
                      borderColor: 'rgba(229,184,105,0.35)',
                      borderRadius: '12px',
                    }}
                  />
                  <Bar dataKey="margen" fill="#E5B869" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      </div>
    </AdminLayout>
  );
};
