import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Boxes, Calculator, History, Plus, Trash2, TrendingDown } from 'lucide-react';
import { AdminLayout } from '@/components/ui/AdminLayout';
import { Badge } from '@/components/ui/Badge';
import { Card, StatCard } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { catalogService } from '@/services/catalogService';
import { inventoryService } from '@/services/inventoryService';
import type {
  Ingredient,
  InventoryMovement,
  InventoryRecord,
  Product,
  Recipe,
  UnitType,
  WasteReason,
  WasteRecord,
} from '@/types/domain';
import { formatClockTime, formatCurrency, getFriendlyErrorMessage } from '@/utils/format';
import { calculateProductionCapacity, simulateTargetProduction } from '@/utils/inventoryMath';

type InventoryTab = 'STOCK' | 'MOVEMENTS' | 'WASTE' | 'SIMULATOR';

export const InventoryPage: React.FC = () => {
  const { restaurant, branch, can } = useAuth();
  const { notify } = useToast();

  const [tab, setTab] = useState<InventoryTab>('STOCK');
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [inventory, setInventory] = useState<InventoryRecord[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [waste, setWaste] = useState<WasteRecord[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);

  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('Proteínas');
  const [newUnit, setNewUnit] = useState<UnitType>('g');
  const [newCost, setNewCost] = useState(25);
  const [newMin, setNewMin] = useState(500);
  const [newMax, setNewMax] = useState(5000);
  const [newInitial, setNewInitial] = useState(2000);

  const [wasteOpen, setWasteOpen] = useState(false);
  const [wasteIngId, setWasteIngId] = useState('');
  const [wasteQty, setWasteQty] = useState(100);
  const [wasteReason, setWasteReason] = useState<WasteReason>('DAMAGED');
  const [wasteNotes, setWasteNotes] = useState('');

  const [adjustIng, setAdjustIng] = useState<{ ing: Ingredient; current: number } | null>(null);
  const [adjustTarget, setAdjustTarget] = useState(0);
  const [adjustReason, setAdjustReason] = useState('Conteo físico');

  const [simProductId, setSimProductId] = useState('');
  const [simTargetUnits, setSimTargetUnits] = useState(50);

  const loadAll = useCallback(async () => {
    if (!branch?.id || !restaurant?.id) return;
    try {
      const [invData, menu, recs] = await Promise.all([
        inventoryService.fetchInventoryOverview(branch.id),
        catalogService.fetchMenuCatalog(restaurant.id),
        inventoryService.fetchRecipes(restaurant.id),
      ]);
      setIngredients(invData.ingredients);
      setInventory(invData.inventory);
      setMovements(invData.movements);
      setWaste(invData.waste);
      setProducts(menu.products);
      setRecipes(recs);
      if (!wasteIngId && invData.ingredients[0]) setWasteIngId(invData.ingredients[0].id);
      if (!simProductId && menu.products[0]) setSimProductId(menu.products[0].id);
    } catch (err) {
      notify('ERROR', 'Error cargando inventario', getFriendlyErrorMessage(err));
    }
  }, [branch?.id, notify, restaurant?.id, simProductId, wasteIngId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const invMap = useMemo(() => new Map(inventory.map((i) => [i.ingredient_id, i])), [inventory]);
  const recipeMap = useMemo(() => new Map(recipes.map((r) => [r.product_id, r])), [recipes]);

  const metrics = useMemo(() => {
    let totalValue = 0;
    let lowCount = 0;
    let outCount = 0;

    for (const ing of ingredients) {
      const rec = invMap.get(ing.id);
      const stock = rec?.current_stock ?? 0;
      totalValue += stock * ing.unit_cost;
      if (stock <= 0) outCount += 1;
      else if (stock <= ing.min_stock) lowCount += 1;
    }

    const totalWasteValue = waste.reduce((s, w) => s + w.economic_impact, 0);
    return { totalValue, lowCount, outCount, totalWasteValue };
  }, [ingredients, invMap, waste]);

  const simRecipe = recipeMap.get(simProductId);
  const simCapacity = useMemo(
    () => (simRecipe ? calculateProductionCapacity(simRecipe.items, invMap) : null),
    [invMap, simRecipe]
  );
  const simPlan = useMemo(
    () => (simRecipe ? simulateTargetProduction(simTargetUnits, simRecipe.items, invMap) : null),
    [invMap, simRecipe, simTargetUnits]
  );

  const handleCreateIngredient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurant?.id || !branch?.id) return;
    try {
      await inventoryService.createIngredient({
        restaurantId: restaurant.id,
        branchId: branch.id,
        name: newName,
        category: newCategory,
        unit: newUnit,
        unitCost: Number(newCost),
        minStock: Number(newMin),
        maxStock: Number(newMax),
        initialStock: Number(newInitial),
      });
      notify('SUCCESS', 'Ingrediente creado');
      setCreateOpen(false);
      setNewName('');
      await loadAll();
    } catch (err) {
      notify('ERROR', 'No se pudo crear el ingrediente', getFriendlyErrorMessage(err));
    }
  };

  const handleRecordWaste = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branch?.id) return;
    try {
      await inventoryService.recordWaste({
        branchId: branch.id,
        ingredientId: wasteIngId,
        quantity: Number(wasteQty),
        reason: wasteReason,
        notes: wasteNotes,
      });
      notify('WARNING', 'Merma registrada y descontada del inventario');
      setWasteOpen(false);
      setWasteNotes('');
      await loadAll();
    } catch (err) {
      notify('ERROR', 'No se pudo registrar la merma', getFriendlyErrorMessage(err));
    }
  };

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branch?.id || !adjustIng) return;
    try {
      await inventoryService.adjustInventory(branch.id, adjustIng.ing.id, Number(adjustTarget), adjustReason);
      notify('SUCCESS', 'Inventario ajustado correctamente');
      setAdjustIng(null);
      await loadAll();
    } catch (err) {
      notify('ERROR', 'Error ajustando inventario', getFriendlyErrorMessage(err));
    }
  };

  const handleSoftDelete = async (ing: Ingredient) => {
    try {
      await inventoryService.softDeleteIngredient(ing.id);
      notify('INFO', `${ing.name} archivado (soft delete manteniendo historial)`);
      await loadAll();
    } catch (err) {
      notify('ERROR', 'No se pudo archivar', getFriendlyErrorMessage(err));
    }
  };

  return (
    <AdminLayout
      title="Inventario, Trazabilidad & Simulador"
      subtitle="Materias primas, movimientos auditables, mermas y capacidad de producción"
      actions={
        can('inventory.write') && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setWasteOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200"
            >
              <TrendingDown className="h-4 w-4" /> Registrar merma
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-bold text-slate-950"
            >
              <Plus className="h-4 w-4" /> Nuevo ingrediente
            </button>
          </div>
        )
      }
    >
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard
            label="Valor inventario"
            value={formatCurrency(metrics.totalValue, restaurant?.currency)}
            hint={`${ingredients.length} ingredientes activos`}
            icon={<Boxes className="h-5 w-5" />}
            accent="gold"
          />
          <StatCard
            label="Stock bajo"
            value={metrics.lowCount}
            hint="Por debajo o igual al mínimo"
            icon={<AlertTriangle className="h-5 w-5" />}
            accent="indigo"
          />
          <StatCard
            label="Agotados"
            value={metrics.outCount}
            hint="Stock en cero"
            icon={<AlertTriangle className="h-5 w-5" />}
            accent="rose"
          />
          <StatCard
            label="Impacto mermas"
            value={formatCurrency(metrics.totalWasteValue, restaurant?.currency)}
            hint={`${waste.length} registros`}
            icon={<TrendingDown className="h-5 w-5" />}
            accent="rose"
          />
        </div>

        {/* Sub-navegación */}
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['STOCK', 'Materias primas', <Boxes key="s" className="h-4 w-4" />],
              ['MOVEMENTS', 'Kardex / Movimientos', <History key="m" className="h-4 w-4" />],
              ['WASTE', 'Mermas', <TrendingDown key="w" className="h-4 w-4" />],
              ['SIMULATOR', '¿Cuánto puedo producir?', <Calculator key="c" className="h-4 w-4" />],
            ] as Array<[InventoryTab, string, React.ReactNode]>
          ).map(([key, label, icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                tab === key ? 'bg-amber-400 text-slate-950' : 'bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              {icon}
              {label}
            </button>
          ))}
        </div>

        {tab === 'STOCK' && (
          <Card className="overflow-x-auto p-0">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-slate-400 uppercase">
                <tr>
                  <th className="p-4">Ingrediente</th>
                  <th className="p-4">Categoría</th>
                  <th className="p-4">Stock actual</th>
                  <th className="p-4">Mín / Máx</th>
                  <th className="p-4">Costo unit.</th>
                  <th className="p-4">Estado</th>
                  <th className="p-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {ingredients.map((ing) => {
                  const rec = invMap.get(ing.id);
                  const current = rec?.current_stock ?? 0;
                  const statusTone = current <= 0 ? 'rose' : current <= ing.min_stock ? 'amber' : 'emerald';
                  const statusLabel = current <= 0 ? 'AGOTADO' : current <= ing.min_stock ? 'STOCK BAJO' : 'ÓPTIMO';

                  return (
                    <tr key={ing.id} className="hover:bg-white/[0.02]">
                      <td className="p-4 font-semibold text-stone-100">{ing.name}</td>
                      <td className="p-4 text-slate-300">{ing.category}</td>
                      <td className="p-4 font-mono font-bold text-amber-200">
                        {current} {ing.unit}
                      </td>
                      <td className="p-4 text-slate-400">
                        {ing.min_stock} / {ing.max_stock} {ing.unit}
                      </td>
                      <td className="p-4 text-slate-200">{formatCurrency(ing.unit_cost, restaurant?.currency)}</td>
                      <td className="p-4">
                        <Badge tone={statusTone}>{statusLabel}</Badge>
                      </td>
                      <td className="p-4 text-right space-x-2">
                        {can('inventory.write') && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setAdjustIng({ ing, current });
                                setAdjustTarget(current);
                              }}
                              className="rounded-lg bg-white/10 px-2.5 py-1.5 text-[11px] font-medium text-stone-100"
                            >
                              Ajustar
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSoftDelete(ing)}
                              className="rounded-lg bg-rose-500/15 p-1.5 text-rose-300 hover:bg-rose-500/25"
                              aria-label={`Archivar ${ing.name}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        )}

        {tab === 'MOVEMENTS' && (
          <Card className="overflow-x-auto p-0">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-slate-400 uppercase">
                <tr>
                  <th className="p-4">Hora</th>
                  <th className="p-4">Tipo</th>
                  <th className="p-4">Ingrediente</th>
                  <th className="p-4">Cantidad</th>
                  <th className="p-4">Antes → Después</th>
                  <th className="p-4">Motivo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td className="p-4 text-slate-400">{formatClockTime(m.created_at)}</td>
                    <td className="p-4">
                      <Badge
                        tone={
                          m.movement_type === 'REVERSAL' || m.movement_type === 'PURCHASE'
                            ? 'emerald'
                            : m.movement_type === 'WASTE'
                              ? 'rose'
                              : 'indigo'
                        }
                      >
                        {m.movement_type}
                      </Badge>
                    </td>
                    <td className="p-4 font-semibold text-stone-100">{m.ingredient?.name || m.ingredient_id}</td>
                    <td className="p-4 font-mono">
                      {m.quantity > 0 ? `+${m.quantity}` : m.quantity} {m.unit}
                    </td>
                    <td className="p-4 text-slate-300">
                      {m.stock_before} → {m.stock_after}
                    </td>
                    <td className="p-4 text-slate-300">{m.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}

        {tab === 'WASTE' && (
          <Card className="overflow-x-auto p-0">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-slate-400 uppercase">
                <tr>
                  <th className="p-4">Fecha</th>
                  <th className="p-4">Ingrediente</th>
                  <th className="p-4">Cantidad</th>
                  <th className="p-4">Motivo</th>
                  <th className="p-4">Impacto económico</th>
                  <th className="p-4">Observación</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {waste.map((w) => (
                  <tr key={w.id}>
                    <td className="p-4 text-slate-400">{new Date(w.recorded_at).toLocaleDateString('es-CO')}</td>
                    <td className="p-4 font-semibold text-stone-100">{w.ingredient?.name}</td>
                    <td className="p-4">
                      {w.quantity} {w.unit}
                    </td>
                    <td className="p-4">
                      <Badge tone="rose">{w.reason}</Badge>
                    </td>
                    <td className="p-4 font-semibold text-rose-300">
                      {formatCurrency(w.economic_impact, restaurant?.currency)}
                    </td>
                    <td className="p-4 text-slate-300">{w.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}

        {tab === 'SIMULATOR' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="space-y-4">
              <h2 className="text-base font-semibold text-stone-100">Simulador de Capacidad de Producción</h2>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Producto a simular</label>
                <select
                  value={simProductId}
                  onChange={(e) => setSimProductId(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-sm text-stone-100"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              {simCapacity ? (
                <div className="glass-gold rounded-2xl p-4 space-y-2">
                  <p className="text-xs uppercase tracking-wider text-amber-300">Capacidad máxima actual</p>
                  <p className="text-3xl font-extrabold text-stone-100">{simCapacity.maxUnits} unidades</p>
                  {simCapacity.limitingIngredient && (
                    <p className="text-xs text-slate-200">
                      Factor limitante: <strong>{simCapacity.limitingIngredient.name}</strong> (disponible:{' '}
                      {simCapacity.limitingIngredient.available} {simCapacity.limitingIngredient.unit})
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-400">Este producto aún no tiene receta BOM configurada.</p>
              )}
            </Card>

            <Card className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <h2 className="text-base font-semibold text-stone-100">Consumo estimado por lote</h2>
                <input
                  type="number"
                  min={1}
                  value={simTargetUnits}
                  onChange={(e) => setSimTargetUnits(Number(e.target.value))}
                  className="w-24 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-stone-100 text-center"
                />
              </div>
              {simPlan && (
                <div className="space-y-2">
                  <Badge tone={simPlan.feasible ? 'emerald' : 'rose'}>
                    {simPlan.feasible
                      ? `Inventario suficiente para ${simPlan.targetUnits} unidades`
                      : `Stock insuficiente para ${simPlan.targetUnits} unidades`}
                  </Badge>
                  <div className="space-y-2 pt-2">
                    {simPlan.requirements.map((r) => (
                      <div key={r.ingredientId} className="flex justify-between text-xs border-b border-white/10 pb-1.5">
                        <span className="text-stone-100">{r.name}</span>
                        <span className={r.shortfall > 0 ? 'text-rose-300 font-semibold' : 'text-slate-300'}>
                          Req: {r.requiredTotal} {r.unit} (Disp: {r.available} {r.unit})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          </div>
        )}
      </div>

      {/* Modal Nuevo Ingrediente */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Nuevo Ingrediente">
        <form onSubmit={handleCreateIngredient} className="space-y-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Nombre</label>
            <input
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Categoría</label>
              <input
                required
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Unidad</label>
              <select
                value={newUnit}
                onChange={(e) => setNewUnit(e.target.value as UnitType)}
                className="w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-sm text-stone-100"
              >
                {['g', 'kg', 'ml', 'L', 'unidades', 'paquetes', 'cajas'].map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Costo por unidad</label>
              <input
                type="number"
                step="0.01"
                min={0}
                required
                value={newCost}
                onChange={(e) => setNewCost(Number(e.target.value))}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Stock inicial</label>
              <input
                type="number"
                step="0.01"
                min={0}
                required
                value={newInitial}
                onChange={(e) => setNewInitial(Number(e.target.value))}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Stock mínimo</label>
              <input
                type="number"
                min={0}
                required
                value={newMin}
                onChange={(e) => setNewMin(Number(e.target.value))}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Stock máximo</label>
              <input
                type="number"
                min={0}
                required
                value={newMax}
                onChange={(e) => setNewMax(Number(e.target.value))}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
              />
            </div>
          </div>
          <button type="submit" className="w-full rounded-xl bg-amber-400 py-2.5 text-sm font-bold text-slate-950">
            Crear ingrediente
          </button>
        </form>
      </Modal>

      {/* Modal Merma */}
      <Modal open={wasteOpen} onClose={() => setWasteOpen(false)} title="Registrar Merma / Desperdicio">
        <form onSubmit={handleRecordWaste} className="space-y-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Ingrediente</label>
            <select
              value={wasteIngId}
              onChange={(e) => setWasteIngId(e.target.value)}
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
              <label className="block text-xs text-slate-400 mb-1">Cantidad perdida</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={wasteQty}
                onChange={(e) => setWasteQty(Number(e.target.value))}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Motivo</label>
              <select
                value={wasteReason}
                onChange={(e) => setWasteReason(e.target.value as WasteReason)}
                className="w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-sm text-stone-100"
              >
                <option value="DAMAGED">Producto dañado</option>
                <option value="EXPIRED">Vencimiento</option>
                <option value="PREP_ERROR">Error de preparación</option>
                <option value="SPILL">Derrame</option>
                <option value="STORAGE">Almacenamiento</option>
                <option value="OTHER">Otro</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Observación</label>
            <input
              value={wasteNotes}
              onChange={(e) => setWasteNotes(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
            />
          </div>
          <button type="submit" className="w-full rounded-xl bg-rose-500 py-2.5 text-sm font-bold text-white">
            Confirmar merma
          </button>
        </form>
      </Modal>

      {/* Modal Ajuste */}
      <Modal
        open={Boolean(adjustIng)}
        onClose={() => setAdjustIng(null)}
        title={`Ajustar ${adjustIng?.ing.name || ''}`}
      >
        {adjustIng && (
          <form onSubmit={handleAdjust} className="space-y-3">
            <p className="text-xs text-slate-300">
              Stock actual: {adjustIng.current} {adjustIng.ing.unit}
            </p>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Nuevo stock físico</label>
              <input
                type="number"
                step="0.01"
                min={0}
                required
                value={adjustTarget}
                onChange={(e) => setAdjustTarget(Number(e.target.value))}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Motivo del ajuste</label>
              <input
                required
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
              />
            </div>
            <button type="submit" className="w-full rounded-xl bg-amber-400 py-2.5 text-sm font-bold text-slate-950">
              Aplicar ajuste
            </button>
          </form>
        )}
      </Modal>
    </AdminLayout>
  );
};
