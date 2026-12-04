import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Plus, ShoppingBag, Truck } from 'lucide-react';
import { AdminLayout } from '@/components/ui/AdminLayout';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { inventoryService } from '@/services/inventoryService';
import type { Ingredient, PurchaseOrder, Supplier, UnitType } from '@/types/domain';
import { formatCurrency, getFriendlyErrorMessage } from '@/utils/format';

export const PurchasesPage: React.FC = () => {
  const { restaurant, branch } = useAuth();
  const { notify } = useToast();

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);

  const [supModal, setSupModal] = useState(false);
  const [supName, setSupName] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supEmail, setSupEmail] = useState('');

  const [poModal, setPoModal] = useState(false);
  const [poSupplierId, setPoSupplierId] = useState('');
  const [poIngId, setPoIngId] = useState('');
  const [poQty, setPoQty] = useState(5000);
  const [poCost, setPoCost] = useState(28);

  const loadAll = useCallback(async () => {
    if (!restaurant?.id || !branch?.id) return;
    try {
      const [{ suppliers: sups, purchaseOrders: pos }, inv] = await Promise.all([
        inventoryService.fetchSuppliersAndPurchases(restaurant.id, branch.id),
        inventoryService.fetchInventoryOverview(branch.id),
      ]);
      setSuppliers(sups);
      setPurchaseOrders(pos);
      setIngredients(inv.ingredients);
      if (!poSupplierId && sups[0]) setPoSupplierId(sups[0].id);
      if (!poIngId && inv.ingredients[0]) {
        setPoIngId(inv.ingredients[0].id);
        setPoCost(inv.ingredients[0].unit_cost);
      }
    } catch (err) {
      notify('ERROR', 'Error cargando compras', getFriendlyErrorMessage(err));
    }
  }, [branch?.id, notify, poIngId, poSupplierId, restaurant?.id]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurant?.id) return;
    try {
      await inventoryService.createSupplier({
        restaurantId: restaurant.id,
        name: supName,
        phone: supPhone,
        email: supEmail,
      });
      notify('SUCCESS', 'Proveedor registrado');
      setSupModal(false);
      setSupName('');
      await loadAll();
    } catch (err) {
      notify('ERROR', 'No se pudo registrar proveedor', getFriendlyErrorMessage(err));
    }
  };

  const handleCreatePO = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurant?.id || !branch?.id) return;
    const ing = ingredients.find((i) => i.id === poIngId);
    if (!ing) return;
    try {
      await inventoryService.createPurchaseOrder({
        restaurantId: restaurant.id,
        branchId: branch.id,
        supplierId: poSupplierId,
        items: [
          {
            ingredient_id: ing.id,
            quantity_ordered: Number(poQty),
            unit: ing.unit as UnitType,
            unit_cost: Number(poCost),
          },
        ],
      });
      notify('SUCCESS', 'Orden de compra creada');
      setPoModal(false);
      await loadAll();
    } catch (err) {
      notify('ERROR', 'No se pudo crear la orden', getFriendlyErrorMessage(err));
    }
  };

  const handleReceive = async (poId: string) => {
    try {
      await inventoryService.receivePurchaseOrder(poId);
      notify('SUCCESS', 'Recepción confirmada', 'El inventario y los costos fueron actualizados.');
      await loadAll();
    } catch (err) {
      notify('ERROR', 'No se pudo confirmar recepción', getFriendlyErrorMessage(err));
    }
  };

  return (
    <AdminLayout
      title="Compras & Proveedores"
      subtitle="Órdenes de compra con ingreso atómico al inventario al confirmar recepción"
      actions={
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setSupModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-stone-100"
          >
            <Truck className="h-4 w-4" /> Nuevo proveedor
          </button>
          <button
            type="button"
            onClick={() => setPoModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-bold text-slate-950"
          >
            <Plus className="h-4 w-4" /> Nueva orden
          </button>
        </div>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-amber-200 flex items-center gap-2">
            <ShoppingBag className="h-4 w-4" /> Órdenes de Compra ({purchaseOrders.length})
          </h2>
          {purchaseOrders.map((po) => (
            <Card key={po.id} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-stone-100">
                    {po.order_number} · {po.supplier?.name}
                  </p>
                  <p className="text-xs text-slate-400">{new Date(po.created_at).toLocaleString('es-CO')}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={po.status === 'RECEIVED' ? 'emerald' : 'amber'}>{po.status}</Badge>
                  <span className="font-bold text-amber-200">{formatCurrency(po.total, restaurant?.currency)}</span>
                </div>
              </div>
              <div className="text-xs text-slate-300 space-y-1">
                {po.items?.map((item) => (
                  <div key={item.id} className="flex justify-between">
                    <span>
                      {item.ingredient?.name}: {item.quantity_ordered} {item.unit}
                    </span>
                    <span>{formatCurrency(item.total_cost, restaurant?.currency)}</span>
                  </div>
                ))}
              </div>
              {po.status !== 'RECEIVED' && po.status !== 'CANCELLED' && (
                <button
                  type="button"
                  onClick={() => handleReceive(po.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950"
                >
                  <CheckCircle2 className="h-4 w-4" /> Confirmar recepción e ingresar stock
                </button>
              )}
            </Card>
          ))}
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
            Proveedores ({suppliers.length})
          </h2>
          <div className="space-y-3">
            {suppliers.map((s) => (
              <Card key={s.id} className="p-4 space-y-1">
                <p className="font-semibold text-stone-100">{s.name}</p>
                <p className="text-xs text-slate-400">{s.phone || 'Sin teléfono'}</p>
                <p className="text-xs text-indigo-300">{s.email || 'Sin correo'}</p>
              </Card>
            ))}
          </div>
        </section>
      </div>

      <Modal open={supModal} onClose={() => setSupModal(false)} title="Nuevo Proveedor">
        <form onSubmit={handleCreateSupplier} className="space-y-3">
          <input
            required
            placeholder="Nombre o razón social"
            value={supName}
            onChange={(e) => setSupName(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
          />
          <input
            placeholder="Teléfono"
            value={supPhone}
            onChange={(e) => setSupPhone(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
          />
          <input
            type="email"
            placeholder="Correo electrónico"
            value={supEmail}
            onChange={(e) => setSupEmail(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
          />
          <button type="submit" className="w-full rounded-xl bg-amber-400 py-2.5 text-sm font-bold text-slate-950">
            Guardar proveedor
          </button>
        </form>
      </Modal>

      <Modal open={poModal} onClose={() => setPoModal(false)} title="Nueva Orden de Compra">
        <form onSubmit={handleCreatePO} className="space-y-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Proveedor</label>
            <select
              value={poSupplierId}
              onChange={(e) => setPoSupplierId(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-sm text-stone-100"
            >
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Ingrediente</label>
            <select
              value={poIngId}
              onChange={(e) => {
                setPoIngId(e.target.value);
                const found = ingredients.find((i) => i.id === e.target.value);
                if (found) setPoCost(found.unit_cost);
              }}
              className="w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-sm text-stone-100"
            >
              {ingredients.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name} ({i.unit})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Cantidad</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={poQty}
                onChange={(e) => setPoQty(Number(e.target.value))}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Costo unitario</label>
              <input
                type="number"
                step="0.01"
                min={0}
                required
                value={poCost}
                onChange={(e) => setPoCost(Number(e.target.value))}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
              />
            </div>
          </div>
          <button type="submit" className="w-full rounded-xl bg-amber-400 py-2.5 text-sm font-bold text-slate-950">
            Emitir orden de compra
          </button>
        </form>
      </Modal>
    </AdminLayout>
  );
};
