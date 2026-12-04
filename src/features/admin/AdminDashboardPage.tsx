import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  ChefHat,
  DollarSign,
  ShoppingBag,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AdminLayout } from '@/components/ui/AdminLayout';
import { Badge, KitchenLoadBadge, OrderStatusBadge } from '@/components/ui/Badge';
import { Card, StatCard } from '@/components/ui/Card';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { adminService } from '@/services/adminService';
import { catalogService } from '@/services/catalogService';
import { inventoryService } from '@/services/inventoryService';
import { orderService } from '@/services/orderService';
import type {
  Ingredient,
  InventoryRecord,
  NotificationItem,
  Order,
  Product,
  StaffRequest,
} from '@/types/domain';
import { formatClockTime, formatCurrency, getFriendlyErrorMessage } from '@/utils/format';
import { calculateKitchenLoad } from '@/utils/kitchenLoad';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Buenos días 👋';
  if (hour < 19) return 'Buenas tardes 👋';
  return 'Buenas noches 👋';
}

export const AdminDashboardPage: React.FC = () => {
  const { restaurant, branch, profile } = useAuth();
  const { notify } = useToast();

  const [orders, setOrders] = useState<Order[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [inventory, setInventory] = useState<InventoryRecord[]>([]);
  const [requests, setRequests] = useState<StaffRequest[]>([]);

  const loadDashboard = useCallback(async () => {
    if (!branch?.id || !restaurant?.id) return;
    try {
      const [analytics, menu, inv, reqs] = await Promise.all([
        adminService.fetchAnalyticsBundle(branch.id, restaurant.id),
        catalogService.fetchMenuCatalog(restaurant.id),
        inventoryService.fetchInventoryOverview(branch.id),
        orderService.fetchStaffRequests(branch.id),
      ]);
      setOrders(analytics.orders);
      setNotifications(analytics.notifications);
      setProducts(menu.products);
      setIngredients(inv.ingredients);
      setInventory(inv.inventory);
      setRequests(reqs);
    } catch (err) {
      notify('ERROR', 'Error cargando dashboard', getFriendlyErrorMessage(err));
    }
  }, [branch?.id, notify, restaurant?.id]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (!branch?.id) return;
    return orderService.subscribeBranchRealtime(branch.id, {
      onOrdersChange: () => void loadDashboard(),
      onRequestsChange: () => void loadDashboard(),
    });
  }, [branch?.id, loadDashboard]);

  const kpis = useMemo(() => {
    const todayPrefix = new Date().toISOString().slice(0, 10);
    const validToday = orders.filter(
      (o) => o.status !== 'CANCELLED' && o.created_at.slice(0, 10) === todayPrefix
    );
    const salesToday = validToday.reduce((s, o) => s + o.total, 0);
    const ingredientCostToday = validToday.reduce(
      (s, o) => s + (o.items?.reduce((is, it) => is + it.unit_cost * it.quantity, 0) ?? 0),
      0
    );
    const avgTicket = validToday.length > 0 ? salesToday / validToday.length : 0;
    const estProfit = salesToday - ingredientCostToday;

    const invMap = new Map(inventory.map((i) => [i.ingredient_id, i.current_stock]));
    const lowStock = ingredients.filter((ing) => (invMap.get(ing.id) ?? 0) <= ing.min_stock).length;
    const outOfStockProducts = products.filter((p) => !p.is_available).length;
    const pendingRequests = requests.filter((r) => r.status !== 'RESOLVED').length;

    const hourlyBuckets = Array.from({ length: 14 }, (_, idx) => {
      const hour = idx + 10;
      return { hour: `${hour}:00`, ventas: 0, pedidos: 0 };
    });
    for (const o of validToday) {
      const h = new Date(o.created_at).getHours();
      const bucket = hourlyBuckets.find((b) => b.hour === `${h}:00`);
      if (bucket) {
        bucket.ventas += o.total;
        bucket.pedidos += 1;
      }
    }

    return {
      salesToday,
      ordersCount: validToday.length,
      avgTicket,
      estProfit,
      lowStock,
      outOfStockProducts,
      pendingRequests,
      hourlyBuckets,
    };
  }, [ingredients, inventory, orders, products, requests]);

  const kitchenLoad = useMemo(
    () => calculateKitchenLoad(orders, branch?.kitchen_stations ?? 4, 10),
    [branch?.kitchen_stations, orders]
  );

  return (
    <AdminLayout
      title={`${getGreeting()} ${profile?.full_name?.split(' ')[0] || ''}`}
      subtitle={`Resumen operativo en tiempo real — ${branch?.name || ''}`}
      actions={<KitchenLoadBadge state={kitchenLoad.state} />}
    >
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard
            label="Ventas hoy"
            value={formatCurrency(kpis.salesToday, restaurant?.currency)}
            hint={`${kpis.ordersCount} pedidos válidos`}
            icon={<DollarSign className="h-5 w-5" />}
            accent="gold"
          />
          <StatCard
            label="Ticket promedio"
            value={formatCurrency(kpis.avgTicket, restaurant?.currency)}
            hint={`Cocina prom: ${kitchenLoad.avgMinutes} min`}
            icon={<ShoppingBag className="h-5 w-5" />}
            accent="indigo"
          />
          <StatCard
            label="Utilidad bruta est."
            value={formatCurrency(kpis.estProfit, restaurant?.currency)}
            hint="Ventas menos costo de receta"
            icon={<TrendingUp className="h-5 w-5" />}
            accent="emerald"
          />
          <StatCard
            label="Alertas operativas"
            value={kpis.lowStock + kpis.outOfStockProducts + kpis.pendingRequests}
            hint={`${kpis.lowStock} stock bajo · ${kpis.outOfStockProducts} agotados · ${kpis.pendingRequests} solicitudes`}
            icon={<AlertTriangle className="h-5 w-5" />}
            accent="rose"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Gráfica Ventas por Hora */}
          <Card className="lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-stone-100">Ventas por hora (Hoy)</h2>
                <p className="text-xs text-slate-400">Comportamiento en tiempo real de ingresos por franja horaria</p>
              </div>
              <Badge tone="gold">
                <ChefHat className="h-3.5 w-3.5" /> {kitchenLoad.pendingCount + kitchenLoad.preparingCount} activos
              </Badge>
            </div>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={kpis.hourlyBuckets}>
                  <defs>
                    <linearGradient id="aureliaSales" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#E5B869" stopOpacity={0.45} />
                      <stop offset="95%" stopColor="#6366F1" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="hour" stroke="#94A3B8" fontSize={11} />
                  <YAxis stroke="#94A3B8" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0B1021',
                      borderColor: 'rgba(229,184,105,0.35)',
                      borderRadius: '12px',
                      color: '#F8F6F2',
                    }}
                  />
                  <Area type="monotone" dataKey="ventas" stroke="#E5B869" strokeWidth={2.5} fill="url(#aureliaSales)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>

          {/* Centro de Notificaciones */}
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-stone-100 flex items-center gap-2">
                <Bell className="h-4 w-4 text-amber-300" /> Centro de Alertas
              </h2>
              <span className="text-xs text-slate-400">
                {notifications.filter((n) => !n.is_read).length} sin leer
              </span>
            </div>
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {notifications.length === 0 ? (
                <p className="text-xs text-slate-400 py-8 text-center">Sin alertas recientes.</p>
              ) : (
                notifications.slice(0, 12).map((n) => (
                  <div
                    key={n.id}
                    onClick={() => {
                      void adminService.markNotificationRead(n.id).then(loadDashboard);
                    }}
                    className={`cursor-pointer rounded-xl border p-3 text-xs transition ${
                      n.is_read ? 'border-white/5 bg-white/[0.02] opacity-60' : 'border-amber-400/25 bg-white/5'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-stone-100">{n.title}</span>
                      <Badge tone={n.severity === 'ERROR' ? 'rose' : n.severity === 'WARNING' ? 'amber' : 'indigo'}>
                        {n.type}
                      </Badge>
                    </div>
                    <p className="mt-1 text-slate-300">{n.message}</p>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>

        {/* Pedidos Recientes */}
        <Card className="space-y-3">
          <h2 className="text-base font-semibold text-stone-100">Actividad reciente de pedidos</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-slate-400 uppercase">
                <tr>
                  <th className="py-2.5 pr-4">Pedido</th>
                  <th className="py-2.5 pr-4">Mesa</th>
                  <th className="py-2.5 pr-4">Estado</th>
                  <th className="py-2.5 pr-4">Hora</th>
                  <th className="py-2.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {orders.slice(0, 10).map((ord) => (
                  <tr key={ord.id}>
                    <td className="py-2.5 pr-4 font-bold text-amber-200">#{ord.order_number}</td>
                    <td className="py-2.5 pr-4 text-stone-100">{ord.table?.name || 'Para llevar'}</td>
                    <td className="py-2.5 pr-4">
                      <OrderStatusBadge status={ord.status} />
                    </td>
                    <td className="py-2.5 pr-4 text-slate-400">{formatClockTime(ord.created_at)}</td>
                    <td className="py-2.5 text-right font-semibold text-stone-100">
                      {formatCurrency(ord.total, restaurant?.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </AdminLayout>
  );
};
