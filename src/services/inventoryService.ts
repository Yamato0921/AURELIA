import { getRequiredSupabase } from '@/lib/supabase';
import type {
  Ingredient,
  InventoryMovement,
  InventoryRecord,
  PurchaseOrder,
  Recipe,
  Supplier,
  UnitType,
  WasteReason,
  WasteRecord,
} from '@/types/domain';

export const inventoryService = {
  async fetchInventoryOverview(branchId: string): Promise<{
    ingredients: Ingredient[];
    inventory: InventoryRecord[];
    movements: InventoryMovement[];
    waste: WasteRecord[];
  }> {
    const db = getRequiredSupabase();
    const [{ data: ings, error: iErr }, { data: inv, error: invErr }, { data: movs, error: mErr }, { data: waste }] =
      await Promise.all([
        db
          .from('ingredients')
          .select('*')
          .eq('branch_id', branchId)
          .is('deleted_at', null)
          .eq('is_active', true)
          .order('name'),
        db.from('inventory').select('*, ingredient:ingredients(*)').eq('branch_id', branchId),
        db
          .from('inventory_movements')
          .select('*, ingredient:ingredients(name, unit)')
          .eq('branch_id', branchId)
          .order('created_at', { ascending: false })
          .limit(100),
        db
          .from('waste_records')
          .select('*, ingredient:ingredients(name, unit)')
          .eq('branch_id', branchId)
          .order('recorded_at', { ascending: false })
          .limit(50),
      ]);

    if (iErr) throw iErr;
    if (invErr) throw invErr;
    if (mErr) throw mErr;

    return {
      ingredients: (ings ?? []) as Ingredient[],
      inventory: (inv ?? []) as InventoryRecord[],
      movements: (movs ?? []) as InventoryMovement[],
      waste: (waste ?? []) as WasteRecord[],
    };
  },

  async createIngredient(params: {
    restaurantId: string;
    branchId: string;
    name: string;
    sku?: string;
    category: string;
    unit: UnitType;
    unitCost: number;
    minStock: number;
    maxStock: number;
    initialStock: number;
    defaultSupplierId?: string | null;
    expirationDate?: string | null;
    batchNumber?: string | null;
  }): Promise<Ingredient> {
    const db = getRequiredSupabase();
    const { data: ing, error } = await db
      .from('ingredients')
      .insert({
        restaurant_id: params.restaurantId,
        branch_id: params.branchId,
        name: params.name,
        sku: params.sku || null,
        category: params.category,
        unit: params.unit,
        unit_cost: params.unitCost,
        min_stock: params.minStock,
        max_stock: params.maxStock,
        default_supplier_id: params.defaultSupplierId || null,
        expiration_date: params.expirationDate || null,
        batch_number: params.batchNumber || null,
      })
      .select()
      .single();
    if (error) throw error;

    const { error: invErr } = await db.from('inventory').insert({
      restaurant_id: params.restaurantId,
      branch_id: params.branchId,
      ingredient_id: ing.id,
      current_stock: params.initialStock,
      committed_stock: 0,
    });
    if (invErr) throw invErr;

    return ing as Ingredient;
  },

  async updateIngredient(ingredientId: string, patch: Partial<Ingredient>): Promise<void> {
    const db = getRequiredSupabase();
    const { error } = await db
      .from('ingredients')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', ingredientId);
    if (error) throw error;
  },

  async softDeleteIngredient(ingredientId: string): Promise<void> {
    const db = getRequiredSupabase();
    const { error } = await db.rpc('soft_delete_ingredient', { p_ingredient_id: ingredientId });
    if (error) throw error;
  },

  async adjustInventory(branchId: string, ingredientId: string, newStock: number, reason: string) {
    const db = getRequiredSupabase();
    const { data, error } = await db.rpc('adjust_inventory_atomic', {
      p_branch_id: branchId,
      p_ingredient_id: ingredientId,
      p_new_stock: newStock,
      p_reason: reason,
    });
    if (error) throw error;
    return data;
  },

  async recordWaste(params: {
    branchId: string;
    ingredientId: string;
    quantity: number;
    reason: WasteReason;
    notes?: string;
  }) {
    const db = getRequiredSupabase();
    const { data, error } = await db.rpc('record_waste_atomic', {
      p_branch_id: params.branchId,
      p_ingredient_id: params.ingredientId,
      p_quantity: params.quantity,
      p_reason: params.reason,
      p_notes: params.notes ?? null,
    });
    if (error) throw error;
    return data;
  },

  async fetchRecipes(restaurantId: string): Promise<Recipe[]> {
    const db = getRequiredSupabase();
    const { data, error } = await db
      .from('recipes')
      .select('*, items:recipe_items(*, ingredient:ingredients(*))')
      .eq('restaurant_id', restaurantId);
    if (error) throw error;
    return (data ?? []) as Recipe[];
  },

  async saveRecipe(params: {
    restaurantId: string;
    productId: string;
    yieldQuantity: number;
    yieldUnit: string;
    notes?: string;
    items: Array<{ ingredient_id: string; quantity: number; unit: UnitType; waste_factor: number }>;
  }): Promise<void> {
    const db = getRequiredSupabase();
    const { data: recipe, error } = await db
      .from('recipes')
      .upsert(
        {
          restaurant_id: params.restaurantId,
          product_id: params.productId,
          yield_quantity: params.yieldQuantity,
          yield_unit: params.yieldUnit,
          notes: params.notes ?? null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'product_id' }
      )
      .select()
      .single();
    if (error) throw error;

    await db.from('recipe_items').delete().eq('recipe_id', recipe.id);
    if (params.items.length > 0) {
      const { error: itemErr } = await db.from('recipe_items').insert(
        params.items.map((i) => ({
          recipe_id: recipe.id,
          ingredient_id: i.ingredient_id,
          quantity: i.quantity,
          unit: i.unit,
          waste_factor: i.waste_factor || 1,
        }))
      );
      if (itemErr) throw itemErr;
    }
  },

  async fetchSuppliersAndPurchases(restaurantId: string, branchId: string): Promise<{
    suppliers: Supplier[];
    purchaseOrders: PurchaseOrder[];
  }> {
    const db = getRequiredSupabase();
    const [{ data: sups, error: sErr }, { data: pos, error: pErr }] = await Promise.all([
      db.from('suppliers').select('*').eq('restaurant_id', restaurantId).eq('is_active', true).order('name'),
      db
        .from('purchase_orders')
        .select('*, supplier:suppliers(*), items:purchase_order_items(*, ingredient:ingredients(*))')
        .eq('branch_id', branchId)
        .order('created_at', { ascending: false })
        .limit(50),
    ]);
    if (sErr) throw sErr;
    if (pErr) throw pErr;
    return {
      suppliers: (sups ?? []) as Supplier[],
      purchaseOrders: (pos ?? []) as PurchaseOrder[],
    };
  },

  async createSupplier(params: {
    restaurantId: string;
    name: string;
    taxId?: string;
    phone?: string;
    email?: string;
    address?: string;
  }): Promise<Supplier> {
    const db = getRequiredSupabase();
    const { data, error } = await db
      .from('suppliers')
      .insert({
        restaurant_id: params.restaurantId,
        name: params.name,
        tax_id: params.taxId ?? null,
        phone: params.phone ?? null,
        email: params.email ?? null,
        address: params.address ?? null,
      })
      .select()
      .single();
    if (error) throw error;
    return data as Supplier;
  },

  async createPurchaseOrder(params: {
    restaurantId: string;
    branchId: string;
    supplierId: string;
    notes?: string;
    items: Array<{ ingredient_id: string; quantity_ordered: number; unit: UnitType; unit_cost: number }>;
  }): Promise<PurchaseOrder> {
    const db = getRequiredSupabase();
    const subtotal = params.items.reduce((s, i) => s + i.quantity_ordered * i.unit_cost, 0);
    const orderNumber = `OC-${Date.now().toString().slice(-6)}`;

    const { data: po, error } = await db
      .from('purchase_orders')
      .insert({
        restaurant_id: params.restaurantId,
        branch_id: params.branchId,
        supplier_id: params.supplierId,
        order_number: orderNumber,
        status: 'ORDERED',
        subtotal,
        tax: 0,
        total: subtotal,
        notes: params.notes ?? null,
        ordered_at: new Date().toISOString(),
      })
      .select()
      .single();
    if (error) throw error;

    const { error: itemsErr } = await db.from('purchase_order_items').insert(
      params.items.map((i) => ({
        purchase_order_id: po.id,
        ingredient_id: i.ingredient_id,
        quantity_ordered: i.quantity_ordered,
        unit: i.unit,
        unit_cost: i.unit_cost,
        total_cost: Number((i.quantity_ordered * i.unit_cost).toFixed(2)),
      }))
    );
    if (itemsErr) throw itemsErr;

    return po as PurchaseOrder;
  },

  async receivePurchaseOrder(purchaseOrderId: string): Promise<PurchaseOrder> {
    const db = getRequiredSupabase();
    const { data, error } = await db.rpc('receive_purchase_order', {
      p_purchase_order_id: purchaseOrderId,
    });
    if (error) throw error;
    return data as PurchaseOrder;
  },
};
