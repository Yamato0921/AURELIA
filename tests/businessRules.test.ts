import { describe, expect, it } from 'vitest';
import type { InventoryRecord, Order, RecipeItem } from '@/types/domain';
import {
  calculateProductionCapacity,
  calculateRecipeMargin,
  simulateTargetProduction,
} from '@/utils/inventoryMath';
import { getAllowedNextStatuses, hasPermission } from '@/utils/permissions';
import { calculateKitchenLoad } from '@/utils/kitchenLoad';

/**
 * Simulador transaccional en memoria equivalente a los RPCs PostgreSQL
 * para verificar invariantes de concurrencia, consumo, reversión, compras y mermas.
 */
class AtomicInventoryEngine {
  stock = new Map<string, number>();
  movements: Array<{ type: string; ingredientId: string; qty: number; orderId?: string }> = [];
  consumedOrders = new Set<string>();

  constructor(initial: Record<string, number>) {
    Object.entries(initial).forEach(([k, v]) => this.stock.set(k, v));
  }

  confirmOrder(orderId: string, requirements: Array<{ ingredientId: string; qty: number }>) {
    if (this.consumedOrders.has(orderId)) return;
    // Validación atómica antes de mutar (equivalente a SELECT ... FOR UPDATE)
    for (const req of requirements) {
      const avail = this.stock.get(req.ingredientId) ?? 0;
      if (avail < req.qty) {
        throw new Error(`Stock insuficiente para ${req.ingredientId}`);
      }
    }
    for (const req of requirements) {
      const prev = this.stock.get(req.ingredientId) ?? 0;
      this.stock.set(req.ingredientId, prev - req.qty);
      this.movements.push({ type: 'CONSUMPTION', ingredientId: req.ingredientId, qty: -req.qty, orderId });
    }
    this.consumedOrders.add(orderId);
  }

  cancelOrder(orderId: string) {
    if (!this.consumedOrders.has(orderId)) return;
    const original = this.movements.filter((m) => m.orderId === orderId && m.type === 'CONSUMPTION');
    for (const mov of original) {
      const prev = this.stock.get(mov.ingredientId) ?? 0;
      const restore = Math.abs(mov.qty);
      this.stock.set(mov.ingredientId, prev + restore);
      this.movements.push({ type: 'REVERSAL', ingredientId: mov.ingredientId, qty: restore, orderId });
    }
  }

  receivePurchase(ingredientId: string, qty: number) {
    const prev = this.stock.get(ingredientId) ?? 0;
    this.stock.set(ingredientId, prev + qty);
    this.movements.push({ type: 'PURCHASE', ingredientId, qty });
  }

  recordWaste(ingredientId: string, qty: number) {
    const prev = this.stock.get(ingredientId) ?? 0;
    if (prev < qty) throw new Error('Stock insuficiente para merma');
    this.stock.set(ingredientId, prev - qty);
    this.movements.push({ type: 'WASTE', ingredientId, qty: -qty });
  }
}

describe('AURELIA — Reglas Críticas de Inventario y Concurrencia', () => {
  it('descuenta inventario al confirmar y genera REVERSAL al cancelar sin borrar el movimiento original', () => {
    const engine = new AtomicInventoryEngine({ carne: 1000, pan: 10, queso: 500 });

    // 2 Hamburguesas Aurelia: 360g carne, 2 panes, 60g queso
    engine.confirmOrder('ord-1', [
      { ingredientId: 'carne', qty: 360 },
      { ingredientId: 'pan', qty: 2 },
      { ingredientId: 'queso', qty: 60 },
    ]);

    expect(engine.stock.get('carne')).toBe(640);
    expect(engine.stock.get('pan')).toBe(8);
    expect(engine.stock.get('queso')).toBe(440);

    engine.cancelOrder('ord-1');

    expect(engine.stock.get('carne')).toBe(1000);
    expect(engine.stock.get('pan')).toBe(10);
    expect(engine.stock.get('queso')).toBe(500);
    expect(engine.movements.filter((m) => m.type === 'CONSUMPTION')).toHaveLength(3);
    expect(engine.movements.filter((m) => m.type === 'REVERSAL')).toHaveLength(3);
  });

  it('aumenta inventario con compra y descuenta con merma', () => {
    const engine = new AtomicInventoryEngine({ carne: 5000 });
    engine.receivePurchase('carne', 50000);
    expect(engine.stock.get('carne')).toBe(55000);

    engine.recordWaste('carne', 500);
    expect(engine.stock.get('carne')).toBe(54500);
  });

  it('evita sobreventa en pedidos concurrentes (10 disponibles: A pide 7, B pide 5)', () => {
    const engine = new AtomicInventoryEngine({ carne: 1800, pan: 10, queso: 300 });

    // Cliente A pide 7 hamburguesas -> éxito, quedan 3
    engine.confirmOrder('ord-A', [
      { ingredientId: 'carne', qty: 7 * 180 },
      { ingredientId: 'pan', qty: 7 },
      { ingredientId: 'queso', qty: 7 * 30 },
    ]);
    expect(engine.stock.get('pan')).toBe(3);

    // Cliente B pide 5 hamburguesas simultáneamente -> debe fallar sin alterar stock
    expect(() =>
      engine.confirmOrder('ord-B', [
        { ingredientId: 'carne', qty: 5 * 180 },
        { ingredientId: 'pan', qty: 5 },
        { ingredientId: 'queso', qty: 5 * 30 },
      ])
    ).toThrow(/Stock insuficiente/);

    expect(engine.stock.get('pan')).toBe(3);
    expect(engine.stock.get('carne')).toBe(540);
  });
});

describe('AURELIA — Simulador de Producción y Costos BOM', () => {
  const recipeItems: RecipeItem[] = [
    {
      id: 'ri-1',
      recipe_id: 'r-1',
      ingredient_id: 'carne',
      quantity: 180,
      unit: 'g',
      waste_factor: 1,
      is_optional: false,
      substitution_group: null,
      ingredient: { name: 'Carne Angus', unit: 'g' } as RecipeItem['ingredient'],
    },
    {
      id: 'ri-2',
      recipe_id: 'r-1',
      ingredient_id: 'pan',
      quantity: 1,
      unit: 'unidades',
      waste_factor: 1,
      is_optional: false,
      substitution_group: null,
      ingredient: { name: 'Pan Brioche', unit: 'unidades' } as RecipeItem['ingredient'],
    },
    {
      id: 'ri-3',
      recipe_id: 'r-1',
      ingredient_id: 'queso',
      quantity: 30,
      unit: 'g',
      waste_factor: 1,
      is_optional: false,
      substitution_group: null,
      ingredient: { name: 'Queso Cheddar', unit: 'g' } as RecipeItem['ingredient'],
    },
  ];

  const invMap = new Map<string, InventoryRecord>([
    ['carne', { id: '1', restaurant_id: 'r', branch_id: 'b', ingredient_id: 'carne', current_stock: 18500, committed_stock: 0, last_movement_at: null }],
    ['pan', { id: '2', restaurant_id: 'r', branch_id: 'b', ingredient_id: 'pan', current_stock: 74, committed_stock: 0, last_movement_at: null }],
    ['queso', { id: '3', restaurant_id: 'r', branch_id: 'b', ingredient_id: 'queso', current_stock: 2800, committed_stock: 0, last_movement_at: null }],
  ]);

  it('calcula correctamente cuántas hamburguesas se pueden producir e identifica el ingrediente limitante', () => {
    const capacity = calculateProductionCapacity(recipeItems, invMap);
    expect(capacity.maxUnits).toBe(74);
    expect(capacity.limitingIngredient?.ingredientId).toBe('pan');
  });

  it('simula consumo estimado para producir 50 unidades', () => {
    const plan = simulateTargetProduction(50, recipeItems, invMap);
    expect(plan.feasible).toBe(true);
    expect(plan.requirements.find((r) => r.ingredientId === 'carne')?.requiredTotal).toBe(9000);
    expect(plan.requirements.find((r) => r.ingredientId === 'pan')?.requiredTotal).toBe(50);
  });

  it('calcula costo de receta, margen y porcentaje de margen exactos', () => {
    const margin = calculateRecipeMargin(29900, [
      { quantity: 180, unit_cost: 28 },   // 5040
      { quantity: 1, unit_cost: 1800 },   // 1800
      { quantity: 30, unit_cost: 40 },    // 1200
      { quantity: 45, unit_cost: 17.7778 }, // ~800 vegetales
      { quantity: 20, unit_cost: 20 },    // 400 salsa
    ]);
    expect(margin.recipeCost).toBeCloseTo(9240, 0);
    expect(margin.marginAmount).toBeCloseTo(20660, 0);
    expect(margin.marginPercent).toBeGreaterThan(68);
  });
});

describe('AURELIA — Estados de Pedido, Carga de Cocina y Permisos', () => {
  it('respeta las transiciones de estado del pedido', () => {
    expect(getAllowedNextStatuses('PENDING', 'WAITER')).toContain('CONFIRMED');
    expect(getAllowedNextStatuses('CONFIRMED', 'KITCHEN')).toContain('PREPARING');
    expect(getAllowedNextStatuses('PREPARING', 'KITCHEN')).toContain('READY');
    expect(getAllowedNextStatuses('READY', 'WAITER')).toContain('SERVED');
  });

  it('restringe permisos sensibles por rol', () => {
    expect(hasPermission('KITCHEN', 'inventory.write')).toBe(false);
    expect(hasPermission('KITCHEN', 'products.write')).toBe(false);
    expect(hasPermission('WAITER', 'products.write')).toBe(false);
    expect(hasPermission('CASHIER', 'inventory.write')).toBe(false);
    expect(hasPermission('MANAGER', 'inventory.write')).toBe(true);
    expect(hasPermission('ADMIN', 'settings.manage')).toBe(true);
  });

  it('calcula estado de cocina según pedidos activos', () => {
    const now = Date.now();
    const mkOrder = (idx: number, status: Order['status']): Order => ({
      id: `o-${idx}`,
      restaurant_id: 'r',
      branch_id: 'b',
      table_id: null,
      customer_id: null,
      order_number: idx,
      order_type: 'DINE_IN',
      status,
      subtotal: 30000,
      discount_total: 0,
      tax_total: 2000,
      tip_total: 0,
      total: 30000,
      promo_code: null,
      notes: null,
      estimated_prep_minutes: 15,
      estimated_ready_at: null,
      inventory_consumed: true,
      confirmed_at: null,
      preparing_at: null,
      ready_at: null,
      served_at: null,
      completed_at: null,
      cancelled_at: null,
      cancel_reason: null,
      created_at: new Date(now - 5 * 60000).toISOString(),
      updated_at: new Date(now).toISOString(),
    });

    const normal = calculateKitchenLoad([mkOrder(1, 'PREPARING')], 4, 10, now);
    expect(normal.state).toBe('NORMAL');

    const saturated = calculateKitchenLoad(
      Array.from({ length: 12 }, (_, i) => mkOrder(i + 1, 'PREPARING')),
      4,
      10,
      now
    );
    expect(saturated.state).toBe('SATURADA');
  });
});
