import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Bell,
  Check,
  Clock,
  CreditCard,
  Eye,
  EyeOff,
  HelpCircle,
  Minus,
  Plus,
  ShoppingBag,
  Sparkles,
  Tag,
  Trash2,
  UtensilsCrossed,
  Wifi,
} from 'lucide-react';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { Badge, OrderStatusBadge } from '@/components/ui/Badge';
import { EmptyState, SkeletonBlock } from '@/components/ui/Card';
import { Drawer, Modal } from '@/components/ui/Modal';
import { SupabaseSetupNotice } from '@/components/ui/SupabaseSetupNotice';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { catalogService, type TableContextPayload } from '@/services/catalogService';
import { orderService } from '@/services/orderService';
import type {
  Category,
  ModifierOption,
  Order,
  OrderStatus,
  Product,
  ProductVariant,
  StaffRequestType,
} from '@/types/domain';
import { formatClockTime, formatCurrency, getFriendlyErrorMessage } from '@/utils/format';
import { useCart } from './CartContext';

type ClientTab = 'MENU' | 'TRACKING' | 'PROMOS' | 'WIFI' | 'HELP';

const ORDER_STEPS: Array<{ key: OrderStatus; label: string }> = [
  { key: 'PENDING', label: 'Pedido recibido' },
  { key: 'CONFIRMED', label: 'Cocina aceptó' },
  { key: 'PREPARING', label: 'Preparando' },
  { key: 'READY', label: 'Listo' },
  { key: 'SERVED', label: 'Entregado' },
];

export const ClientTablePage: React.FC = () => {
  const { tableId: tableParam = '12' } = useParams();
  const { isConfigured, isOnline } = useAuth();
  const { notify } = useToast();
  const cart = useCart();

  const [loading, setLoading] = useState(true);
  const [context, setContext] = useState<TableContextPayload | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('ALL');
  const [activeTab, setActiveTab] = useState<ClientTab>('MENU');

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(null);
  const [selectedModIds, setSelectedModIds] = useState<Set<string>>(new Set());
  const [itemNotes, setItemNotes] = useState('');
  const [itemQty, setItemQty] = useState(1);

  const [cartOpen, setCartOpen] = useState(false);
  const [orderNotes, setOrderNotes] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);

  const [tableOrders, setTableOrders] = useState<Order[]>([]);
  const [showWifiPassword, setShowWifiPassword] = useState(false);
  const [assistMessage, setAssistMessage] = useState('');

  const loadOrders = useCallback(async (tblId: string) => {
    try {
      const rows = await orderService.fetchOrdersForTable(tblId);
      setTableOrders(rows);
    } catch {
      // silencioso en carga secundaria
    }
  }, []);

  useEffect(() => {
    if (!isConfigured) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const ctx = await catalogService.resolveTableContext(tableParam);
        const menu = await catalogService.fetchMenuCatalog(ctx.restaurant.id);
        if (cancelled) return;
        setContext(ctx);
        setCategories(menu.categories);
        setProducts(menu.products);
        if (ctx.table) {
          await loadOrders(ctx.table.id);
        }
      } catch (err) {
        if (!cancelled) {
          notify('ERROR', 'No se pudo cargar el menú de la mesa', getFriendlyErrorMessage(err));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isConfigured, loadOrders, notify, tableParam]);

  useEffect(() => {
    if (!context?.branch?.id || !context?.table?.id) return;
    const tblId = context.table.id;
    return orderService.subscribeBranchRealtime(context.branch.id, {
      onOrdersChange: () => {
        void loadOrders(tblId);
      },
    });
  }, [context?.branch?.id, context?.table?.id, loadOrders]);

  const openProductModal = (prod: Product) => {
    setSelectedProduct(prod);
    const defaultVar = prod.variants?.find((v) => v.is_default) ?? prod.variants?.[0] ?? null;
    setSelectedVariant(defaultVar);
    const defaults = new Set<string>();
    for (const group of prod.modifiers ?? []) {
      for (const opt of group.options) {
        if (opt.is_default) defaults.add(opt.id);
      }
    }
    setSelectedModIds(defaults);
    setItemNotes('');
    setItemQty(1);
  };

  const toggleModifierOption = (groupId: string, option: ModifierOption, selectionType: 'SINGLE' | 'MULTIPLE') => {
    setSelectedModIds((prev) => {
      const next = new Set(prev);
      if (selectionType === 'SINGLE') {
        const group = selectedProduct?.modifiers?.find((g) => g.id === groupId);
        for (const o of group?.options ?? []) next.delete(o.id);
        next.add(option.id);
      } else {
        if (next.has(option.id)) next.delete(option.id);
        else next.add(option.id);
      }
      return next;
    });
  };

  const handleAddToCart = () => {
    if (!selectedProduct) return;
    const allOptions = (selectedProduct.modifiers ?? []).flatMap((m) => m.options);
    const chosen = allOptions.filter((o) => selectedModIds.has(o.id));
    cart.addItem({
      product: selectedProduct,
      variant: selectedVariant,
      selectedModifiers: chosen,
      quantity: itemQty,
      notes: itemNotes,
    });
    notify('SUCCESS', `${selectedProduct.name} añadido`, `${itemQty} unidad(es) en tu pedido`);
    setSelectedProduct(null);
  };

  const handleSubmitOrder = async () => {
    if (!context || cart.items.length === 0) return;
    if (!isOnline) {
      notify('ERROR', 'Sin conexión', 'Necesitas conexión para enviar tu pedido a cocina.');
      return;
    }
    setSubmittingOrder(true);
    try {
      const order = await orderService.createOrder({
        restaurantId: context.restaurant.id,
        branchId: context.branch.id,
        tableId: context.table?.id ?? null,
        items: cart.items,
        orderType: context.table ? 'DINE_IN' : 'TAKEAWAY',
        notes: orderNotes,
        promoCode: promoCode.trim() || undefined,
      });
      cart.clearCart();
      setCartOpen(false);
      setOrderNotes('');
      setPromoCode('');
      setActiveTab('TRACKING');
      notify('SUCCESS', `Pedido #${order.order_number} enviado`, `Tiempo estimado: ${order.estimated_prep_minutes} min`);
      if (context.table) await loadOrders(context.table.id);
    } catch (err) {
      notify('ERROR', 'No se pudo enviar el pedido', getFriendlyErrorMessage(err));
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleStaffRequest = async (type: StaffRequestType, customMessage?: string) => {
    if (!context?.table) {
      notify('WARNING', 'QR de menú general', 'Escanea el QR de tu mesa para llamar al mesero o pedir la cuenta.');
      return;
    }
    try {
      await orderService.createStaffRequest({
        restaurantId: context.restaurant.id,
        branchId: context.branch.id,
        tableId: context.table.id,
        requestType: type,
        message: customMessage,
        orderId: tableOrders[0]?.id ?? null,
      });
      notify(
        'SUCCESS',
        type === 'BILL' ? 'Cuenta solicitada' : 'Mesero notificado',
        `${context.table.name} ha enviado una solicitud en tiempo real.`
      );
    } catch (err) {
      notify('ERROR', 'No fue posible enviar la solicitud', getFriendlyErrorMessage(err));
    }
  };

  const filteredProducts = useMemo(() => {
    if (selectedCategoryId === 'ALL') return products;
    return products.filter((p) => p.category_id === selectedCategoryId);
  }, [products, selectedCategoryId]);

  const activeOrder = tableOrders.find((o) => !['COMPLETED', 'CANCELLED'].includes(o.status)) ?? tableOrders[0];

  if (!isConfigured) return <SupabaseSetupNotice />;

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl p-4 space-y-4">
        <SkeletonBlock className="h-28" />
        <SkeletonBlock className="h-12" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <SkeletonBlock className="h-64" />
          <SkeletonBlock className="h-64" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh pb-28">
      {/* Header Premium QR */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#070A16]/85 backdrop-blur-xl px-4 py-3.5">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
          <BrandLogo subtitle={context?.restaurant.subtitle} />
          <div className="flex items-center gap-2">
            <Badge tone="gold" className="text-xs px-3 py-1">
              {context?.table ? context.table.name : 'Menú General'}
            </Badge>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 pt-5 space-y-6">
        {/* Hero Card Mesa & Accesos Rápidos */}
        <section className="glass-gold rounded-3xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-300">
                {context?.branch.name}
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-semibold text-stone-100 mt-1">
                {context?.table ? `Bienvenido a ${context.table.name}` : 'Descubre nuestra carta'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 mt-1">
                Personaliza cada plato y sigue tu preparación en tiempo real.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleStaffRequest('CALL_WAITER', 'Cliente solicita mesero en mesa')}
                className="inline-flex items-center gap-2 rounded-2xl bg-white/10 px-3.5 py-2.5 text-xs font-semibold text-stone-100 hover:bg-white/15"
              >
                <Bell className="h-4 w-4 text-amber-300" /> Llamar mesero
              </button>
              <button
                type="button"
                onClick={() => handleStaffRequest('BILL', 'Cliente solicita la cuenta')}
                className="inline-flex items-center gap-2 rounded-2xl bg-amber-400/20 border border-amber-400/35 px-3.5 py-2.5 text-xs font-semibold text-amber-200 hover:bg-amber-400/30"
              >
                <CreditCard className="h-4 w-4" /> Solicitar cuenta
              </button>
            </div>
          </div>
        </section>

        {/* Tabs de Experiencia Cliente */}
        {activeTab === 'MENU' && (
          <>
            {/* Categorías */}
            <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
              <button
                type="button"
                onClick={() => setSelectedCategoryId('ALL')}
                className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition ${
                  selectedCategoryId === 'ALL'
                    ? 'bg-gradient-to-r from-amber-400 to-amber-300 text-slate-950'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                Todo el menú
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition ${
                    selectedCategoryId === cat.id
                      ? 'bg-gradient-to-r from-amber-400 to-amber-300 text-slate-950'
                      : 'bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            {/* Grid de Productos */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {filteredProducts.map((prod) => {
                const effectivePrice = prod.promo_price ?? prod.price;
                return (
                  <article
                    key={prod.id}
                    className={`glass-panel overflow-hidden rounded-3xl flex flex-col justify-between transition ${
                      !prod.is_available ? 'opacity-60' : 'hover:border-amber-300/35'
                    }`}
                  >
                    <div className="relative h-48 w-full overflow-hidden bg-slate-900">
                      {prod.image_url ? (
                        <img
                          src={prod.image_url}
                          alt={prod.name}
                          loading="lazy"
                          className="h-full w-full object-cover transition duration-500 hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-slate-600">
                          <UtensilsCrossed className="h-10 w-10" />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-[#070A16] via-transparent to-transparent" />
                      <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                        {prod.tags.map((t) => (
                          <Badge key={t} tone="gold">
                            {t}
                          </Badge>
                        ))}
                      </div>
                      {!prod.is_available && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/65">
                          <Badge tone="rose" className="text-sm px-4 py-1.5">
                            Agotado temporalmente
                          </Badge>
                        </div>
                      )}
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h2 className="text-base font-semibold text-stone-100">{prod.name}</h2>
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 shrink-0">
                            <Clock className="h-3 w-3 text-amber-300" /> {prod.prep_time_minutes}m
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs text-slate-300 line-clamp-2">{prod.description}</p>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-white/10">
                        <div>
                          <span className="text-lg font-bold text-amber-200">
                            {formatCurrency(effectivePrice, context?.restaurant.currency)}
                          </span>
                          {prod.promo_price && (
                            <span className="ml-2 text-xs text-slate-400 line-through">
                              {formatCurrency(prod.price, context?.restaurant.currency)}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={!prod.is_available}
                          onClick={() => openProductModal(prod)}
                          className="rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 px-4 py-2 text-xs font-semibold text-white shadow-md hover:brightness-110 disabled:opacity-40"
                        >
                          {prod.is_available ? 'Personalizar' : 'Agotado'}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}

        {activeTab === 'TRACKING' && (
          <section className="space-y-4">
            {!activeOrder ? (
              <EmptyState
                icon={<Clock className="h-6 w-6" />}
                title="Aún no tienes pedidos activos"
                description="Explora el menú y envía tu primer pedido. Podrás seguir cada paso en tiempo real."
                action={
                  <button
                    type="button"
                    onClick={() => setActiveTab('MENU')}
                    className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-semibold text-slate-950"
                  >
                    Ver Menú
                  </button>
                }
              />
            ) : (
              <div className="glass-panel rounded-3xl p-6 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                  <div>
                    <p className="text-xs text-slate-400">Seguimiento en tiempo real</p>
                    <h2 className="text-2xl font-bold text-stone-100">Pedido #{activeOrder.order_number}</h2>
                  </div>
                  <OrderStatusBadge status={activeOrder.status} />
                </div>

                {activeOrder.status !== 'CANCELLED' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-2xl bg-white/5 p-4">
                    <div>
                      <p className="text-[11px] text-slate-400">Tiempo estimado</p>
                      <p className="text-sm font-semibold text-amber-200">
                        {Math.max(5, activeOrder.estimated_prep_minutes - 3)}–{activeOrder.estimated_prep_minutes + 3} minutos
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-400">Hora aproximada</p>
                      <p className="text-sm font-semibold text-stone-100">
                        {activeOrder.estimated_ready_at ? formatClockTime(activeOrder.estimated_ready_at) : '--:--'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-400">Total</p>
                      <p className="text-sm font-semibold text-emerald-300">
                        {formatCurrency(activeOrder.total, context?.restaurant.currency)}
                      </p>
                    </div>
                  </div>
                )}

                <ol className="space-y-3">
                  {ORDER_STEPS.map((step, idx) => {
                    const currentIdx = ORDER_STEPS.findIndex((s) => s.key === activeOrder.status);
                    const done = currentIdx > idx || activeOrder.status === 'COMPLETED';
                    const active = currentIdx === idx;
                    return (
                      <li
                        key={step.key}
                        className={`flex items-center gap-3 rounded-2xl border px-4 py-3 transition ${
                          active
                            ? 'border-amber-400/50 bg-amber-400/10 animate-soft-pulse'
                            : done
                              ? 'border-emerald-400/30 bg-emerald-500/10'
                              : 'border-white/5 bg-white/[0.02] opacity-55'
                        }`}
                      >
                        <div
                          className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                            done
                              ? 'bg-emerald-500 text-slate-950'
                              : active
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-white/10 text-slate-400'
                          }`}
                        >
                          {done ? <Check className="h-4 w-4" /> : idx + 1}
                        </div>
                        <span className="text-sm font-medium text-stone-100">{step.label}</span>
                      </li>
                    );
                  })}
                </ol>

                {activeOrder.items && (
                  <div className="border-t border-white/10 pt-4 space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Detalle</p>
                    {activeOrder.items.map((it) => (
                      <div key={it.id} className="flex justify-between text-sm text-slate-200">
                        <span>
                          {it.quantity}× {it.product_name} {it.variant_name ? `(${it.variant_name})` : ''}
                        </span>
                        <span>{formatCurrency(it.line_total, context?.restaurant.currency)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {activeTab === 'PROMOS' && (
          <section className="space-y-4">
            <h2 className="text-lg font-semibold text-stone-100">Promociones vigentes</h2>
            {context?.promotions.length === 0 ? (
              <EmptyState
                icon={<Tag className="h-6 w-6" />}
                title="Sin promociones activas hoy"
                description="Consulta los platos destacados directamente en nuestro menú."
              />
            ) : (
              <div className="grid gap-3">
                {context?.promotions.map((promo) => (
                  <div key={promo.id} className="glass-gold rounded-2xl p-5">
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold text-amber-200">{promo.name}</h3>
                      <Badge tone="gold">{promo.promo_type}</Badge>
                    </div>
                    <p className="mt-1 text-sm text-slate-200">{promo.description}</p>
                    <p className="mt-2 text-xs text-slate-400">
                      Usa el cupón <code className="rounded bg-black/40 px-2 py-0.5 text-amber-200">AURELIA10</code> en
                      tu carrito para obtener 10% de descuento en pedidos desde $30.000.
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {activeTab === 'WIFI' && (
          <section className="glass-panel rounded-3xl p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/20 text-indigo-300">
                <Wifi className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-stone-100">Wi-Fi para Clientes</h2>
                <p className="text-xs text-slate-400">Cortesía de {context?.restaurant.name}</p>
              </div>
            </div>
            {context?.wifi ? (
              <div className="space-y-3 rounded-2xl bg-white/5 p-4">
                <div>
                  <p className="text-xs text-slate-400">Nombre de red (SSID)</p>
                  <p className="text-base font-semibold text-stone-100">{context.wifi.network_name}</p>
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-slate-400">Contraseña</p>
                    <p className="font-mono text-base font-semibold text-amber-200">
                      {showWifiPassword ? context.wifi.password : '••••••••••••'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowWifiPassword((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-medium text-stone-100"
                  >
                    {showWifiPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    {showWifiPassword ? 'Ocultar' : 'Mostrar'}
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-400">La información Wi-Fi no está configurada.</p>
            )}
          </section>
        )}

        {activeTab === 'HELP' && (
          <section className="glass-panel rounded-3xl p-6 space-y-4">
            <h2 className="text-lg font-semibold text-stone-100">Solicitar asistencia en mesa</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {(
                [
                  ['CALL_WAITER', 'Llamar mesero'],
                  ['CUTLERY', 'Cubiertos'],
                  ['NAPKINS', 'Servilletas'],
                  ['DRINKS', 'Bebidas / Agua'],
                  ['BILL', 'Solicitar cuenta'],
                  ['HELP', 'Ayuda general'],
                ] as Array<[StaffRequestType, string]>
              ).map(([type, label]) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => handleStaffRequest(type, assistMessage || label)}
                  className="rounded-2xl border border-white/10 bg-white/5 px-3 py-3 text-xs font-semibold text-stone-100 hover:border-amber-300/40 hover:bg-amber-400/10"
                >
                  {label}
                </button>
              ))}
            </div>
            <div>
              <label htmlFor="assist-msg" className="block text-xs text-slate-400 mb-1">
                Mensaje opcional para tu mesero
              </label>
              <input
                id="assist-msg"
                value={assistMessage}
                onChange={(e) => setAssistMessage(e.target.value)}
                placeholder="Ej: Traer salsa picante o silla para bebé"
                className="w-full rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-sm text-stone-100"
              />
            </div>
          </section>
        )}
      </main>

      {/* Botón Flotante Carrito */}
      {cart.totalCount > 0 && (
        <div className="fixed bottom-20 inset-x-0 z-40 px-4">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="mx-auto flex w-full max-w-md items-center justify-between rounded-2xl bg-gradient-to-r from-amber-400 via-amber-300 to-amber-500 px-5 py-3.5 text-slate-950 shadow-2xl shadow-amber-500/30"
          >
            <div className="flex items-center gap-2.5 font-semibold text-sm">
              <ShoppingBag className="h-5 w-5" />
              <span>Ver mi pedido ({cart.totalCount})</span>
            </div>
            <span className="font-bold text-sm">
              {formatCurrency(cart.subtotal, context?.restaurant.currency)}
            </span>
          </button>
        </div>
      )}

      {/* Barra de Navegación Inferior Móvil */}
      <nav
        aria-label="Navegación cliente"
        className="fixed bottom-0 inset-x-0 z-40 border-t border-white/10 bg-[#0B1021]/95 backdrop-blur-xl px-2 py-2"
      >
        <div className="mx-auto flex max-w-lg items-center justify-around">
          {(
            [
              ['MENU', 'Menú', <UtensilsCrossed key="m" className="h-4 w-4" />],
              ['TRACKING', 'Estado', <Clock key="t" className="h-4 w-4" />],
              ['PROMOS', 'Promos', <Sparkles key="p" className="h-4 w-4" />],
              ['WIFI', 'Wi-Fi', <Wifi key="w" className="h-4 w-4" />],
              ['HELP', 'Asistencia', <HelpCircle key="h" className="h-4 w-4" />],
            ] as Array<[ClientTab, string, React.ReactNode]>
          ).map(([tab, label, icon]) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`flex flex-col items-center gap-1 rounded-xl px-3 py-1 text-[11px] font-medium ${
                activeTab === tab ? 'text-amber-300' : 'text-slate-400'
              }`}
            >
              {icon}
              <span>{label}</span>
            </button>
          ))}
        </div>
      </nav>

      {/* Modal Personalización de Producto */}
      <Modal
        open={Boolean(selectedProduct)}
        onClose={() => setSelectedProduct(null)}
        title={selectedProduct?.name || ''}
        subtitle={selectedProduct?.description || undefined}
      >
        {selectedProduct && (
          <div className="space-y-5">
            {selectedProduct.variants && selectedProduct.variants.length > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Tamaño / Corte</p>
                <div className="grid grid-cols-1 gap-2">
                  {selectedProduct.variants.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedVariant(v)}
                      className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm ${
                        selectedVariant?.id === v.id
                          ? 'border-amber-400 bg-amber-400/15 text-amber-100'
                          : 'border-white/10 bg-white/5 text-slate-200'
                      }`}
                    >
                      <span>{v.name}</span>
                      <span className="text-xs font-semibold">
                        {v.price_delta > 0 ? `+${formatCurrency(v.price_delta)}` : 'Incluido'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {selectedProduct.modifiers?.map((group) => (
              <div key={group.id}>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  {group.name} {group.is_required ? '(Requerido)' : ''}
                </p>
                <div className="space-y-2">
                  {group.options.map((opt) => {
                    const checked = selectedModIds.has(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => toggleModifierOption(group.id, opt, group.selection_type)}
                        className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm ${
                          checked
                            ? 'border-indigo-400 bg-indigo-500/20 text-white'
                            : 'border-white/10 bg-white/5 text-slate-300'
                        }`}
                      >
                        <span>{opt.name}</span>
                        <span className="text-xs">
                          {opt.price_delta > 0 ? `+${formatCurrency(opt.price_delta)}` : 'Sin costo'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            <div>
              <label htmlFor="item-notes" className="block text-xs font-medium text-slate-400 mb-1.5">
                Notas especiales para cocina
              </label>
              <input
                id="item-notes"
                value={itemNotes}
                onChange={(e) => setItemNotes(e.target.value)}
                placeholder="Ej: Sin cebolla, salsa aparte..."
                className="w-full rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-sm text-stone-100"
              />
            </div>

            <div className="flex items-center justify-between gap-4 pt-2 border-t border-white/10">
              <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 p-1">
                <button
                  type="button"
                  onClick={() => setItemQty((q) => Math.max(1, q - 1))}
                  className="rounded-lg p-2 text-slate-200 hover:bg-white/10"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-8 text-center text-sm font-semibold">{itemQty}</span>
                <button
                  type="button"
                  onClick={() => setItemQty((q) => q + 1)}
                  className="rounded-lg p-2 text-slate-200 hover:bg-white/10"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={handleAddToCart}
                className="flex-1 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-4 py-3 text-sm font-semibold text-slate-950"
              >
                Agregar al pedido
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Drawer Carrito */}
      <Drawer open={cartOpen} onClose={() => setCartOpen(false)} title="Mi Pedido">
        <div className="space-y-4">
          {cart.items.map((item) => {
            const unit =
              (item.product.promo_price ?? item.product.price) +
              (item.variant?.price_delta ?? 0) +
              item.selectedModifiers.reduce((s, m) => s + m.price_delta, 0);
            return (
              <div key={item.cartKey} className="rounded-2xl border border-white/10 bg-white/5 p-3.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-sm text-stone-100">{item.product.name}</p>
                    {item.variant && <p className="text-xs text-slate-400">{item.variant.name}</p>}
                    {item.selectedModifiers.length > 0 && (
                      <p className="text-xs text-indigo-300">
                        {item.selectedModifiers.map((m) => m.name).join(', ')}
                      </p>
                    )}
                    {item.notes && <p className="text-xs italic text-amber-200/90">“{item.notes}”</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => cart.removeItem(item.cartKey)}
                    className="p-1 text-slate-400 hover:text-rose-400"
                    aria-label="Eliminar producto"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => cart.updateQuantity(item.cartKey, item.quantity - 1)}
                      className="rounded-lg bg-white/10 p-1.5"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="text-sm font-semibold">{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() => cart.updateQuantity(item.cartKey, item.quantity + 1)}
                      className="rounded-lg bg-white/10 p-1.5"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <span className="text-sm font-semibold text-amber-200">
                    {formatCurrency(unit * item.quantity, context?.restaurant.currency)}
                  </span>
                </div>
              </div>
            );
          })}

          <div>
            <label htmlFor="promo-code" className="block text-xs text-slate-400 mb-1">
              Cupón promocional (opcional)
            </label>
            <input
              id="promo-code"
              value={promoCode}
              onChange={(e) => setPromoCode(e.target.value)}
              placeholder="Ej: AURELIA10"
              className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm uppercase text-stone-100"
            />
          </div>

          <div>
            <label htmlFor="order-notes" className="block text-xs text-slate-400 mb-1">
              Observaciones generales del pedido
            </label>
            <textarea
              id="order-notes"
              rows={2}
              value={orderNotes}
              onChange={(e) => setOrderNotes(e.target.value)}
              placeholder="Alergias o instrucciones especiales..."
              className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
            />
          </div>

          <div className="rounded-2xl bg-white/5 p-4 space-y-1.5 text-sm">
            <div className="flex justify-between text-slate-300">
              <span>Subtotal estimado</span>
              <span>{formatCurrency(cart.subtotal, context?.restaurant.currency)}</span>
            </div>
            <p className="text-[11px] text-slate-400">
              El total final, impuestos y descuentos se validan automáticamente en el servidor al confirmar.
            </p>
          </div>

          <button
            type="button"
            disabled={submittingOrder || cart.items.length === 0}
            onClick={handleSubmitOrder}
            className="w-full rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 py-3.5 text-sm font-bold text-slate-950 disabled:opacity-50"
          >
            {submittingOrder ? 'Enviando a cocina...' : 'Confirmar y enviar pedido'}
          </button>
        </div>
      </Drawer>
    </div>
  );
};
