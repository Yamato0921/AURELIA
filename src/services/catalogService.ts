import { APP_CONFIG, getRequiredSupabase } from '@/lib/supabase';
import type {
  Branch,
  BranchSettings,
  Category,
  ModifierGroup,
  ModifierOption,
  Product,
  ProductVariant,
  Promotion,
  Restaurant,
  RestaurantTable,
  TableQRCode,
  WifiSettings,
} from '@/types/domain';

export interface TableContextPayload {
  restaurant: Restaurant;
  branch: Branch;
  table: RestaurantTable | null;
  qrCode: TableQRCode | null;
  wifi: WifiSettings | null;
  settings: BranchSettings | null;
  promotions: Promotion[];
}

export const catalogService = {
  async resolveTableContext(tableIdentifier: string): Promise<TableContextPayload> {
    const db = getRequiredSupabase();

    // 1. Buscar primero restaurante y sucursal por defecto
    const { data: restaurant, error: restErr } = await db
      .from('restaurants')
      .select('*')
      .eq('slug', APP_CONFIG.defaultRestaurantSlug)
      .eq('is_active', true)
      .single();

    if (restErr || !restaurant) {
      throw new Error('No se encontró el restaurante configurado.');
    }

    const { data: branch, error: branchErr } = await db
      .from('branches')
      .select('*')
      .eq('restaurant_id', restaurant.id)
      .eq('code', APP_CONFIG.defaultBranchCode)
      .eq('is_active', true)
      .single();

    if (branchErr || !branch) {
      throw new Error('No se encontró la sucursal activa.');
    }

    let table: RestaurantTable | null = null;
    let qrCode: TableQRCode | null = null;

    const numericTable = Number(tableIdentifier);
    if (tableIdentifier === 'menu' || tableIdentifier === 'general') {
      const { data: generalQr } = await db
        .from('table_qr_codes')
        .select('*')
        .eq('branch_id', branch.id)
        .eq('is_general_menu', true)
        .eq('is_active', true)
        .maybeSingle();
      qrCode = (generalQr as TableQRCode) ?? null;
    } else if (Number.isInteger(numericTable) && numericTable > 0) {
      const { data: tRow } = await db
        .from('tables')
        .select('*')
        .eq('branch_id', branch.id)
        .eq('number', numericTable)
        .eq('is_active', true)
        .maybeSingle();
      table = (tRow as RestaurantTable) ?? null;

      if (table) {
        const { data: qrRow } = await db
          .from('table_qr_codes')
          .select('*')
          .eq('table_id', table.id)
          .eq('is_active', true)
          .maybeSingle();
        qrCode = (qrRow as TableQRCode) ?? null;
      }
    } else {
      const { data: qrByToken } = await db
        .from('table_qr_codes')
        .select('*, table:tables(*)')
        .eq('token', tableIdentifier)
        .eq('is_active', true)
        .maybeSingle();

      if (qrByToken) {
        qrCode = qrByToken as TableQRCode;
        table = (qrByToken.table as RestaurantTable) ?? null;
      }
    }

    const [{ data: wifi }, { data: settings }, { data: promos }] = await Promise.all([
      db
        .from('wifi_settings')
        .select('*')
        .eq('branch_id', branch.id)
        .eq('is_visible_to_clients', true)
        .maybeSingle(),
      db.from('settings').select('*').eq('branch_id', branch.id).maybeSingle(),
      db
        .from('promotions')
        .select('*')
        .eq('restaurant_id', restaurant.id)
        .eq('is_active', true)
        .order('created_at', { ascending: false }),
    ]);

    return {
      restaurant: restaurant as Restaurant,
      branch: branch as Branch,
      table,
      qrCode,
      wifi: (wifi as WifiSettings) ?? null,
      settings: (settings as BranchSettings) ?? null,
      promotions: (promos ?? []) as Promotion[],
    };
  },

  async fetchMenuCatalog(restaurantId: string): Promise<{
    categories: Category[];
    products: Product[];
  }> {
    const db = getRequiredSupabase();

    const [{ data: cats, error: catErr }, { data: prods, error: prodErr }, { data: variants }, { data: prodMods }] =
      await Promise.all([
        db
          .from('categories')
          .select('*')
          .eq('restaurant_id', restaurantId)
          .eq('is_active', true)
          .order('sort_order', { ascending: true }),
        db
          .from('products')
          .select('*')
          .eq('restaurant_id', restaurantId)
          .eq('is_active', true)
          .is('deleted_at', null)
          .order('sort_order', { ascending: true }),
        db.from('product_variants').select('*').eq('is_active', true),
        db
          .from('product_modifiers')
          .select('product_id, sort_order, modifier:modifiers(*, options:modifier_options(*))')
          .order('sort_order', { ascending: true }),
      ]);

    if (catErr) throw catErr;
    if (prodErr) throw prodErr;

    const variantMap = new Map<string, ProductVariant[]>();
    for (const v of (variants ?? []) as ProductVariant[]) {
      const list = variantMap.get(v.product_id) ?? [];
      list.push(v);
      variantMap.set(v.product_id, list);
    }

    const modifierMap = new Map<string, ModifierGroup[]>();
    for (const row of prodMods ?? []) {
      const m = row.modifier as unknown as (ModifierGroup & { options?: ModifierOption[] }) | null;
      if (!m) continue;
      const list = modifierMap.get(row.product_id as string) ?? [];
      list.push({
        ...m,
        options: (m.options ?? []).filter((o) => o.is_active),
      });
      modifierMap.set(row.product_id as string, list);
    }

    const enrichedProducts = ((prods ?? []) as Product[]).map((p) => ({
      ...p,
      variants: variantMap.get(p.id) ?? [],
      modifiers: modifierMap.get(p.id) ?? [],
    }));

    return {
      categories: (cats ?? []) as Category[],
      products: enrichedProducts,
    };
  },

  async saveProduct(
    restaurantId: string,
    payload: Partial<Product> & { id?: string; category_id: string; name: string; price: number }
  ): Promise<Product> {
    const db = getRequiredSupabase();
    const slug =
      payload.slug ||
      payload.name
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');

    if (payload.id) {
      const { data, error } = await db
        .from('products')
        .update({
          category_id: payload.category_id,
          name: payload.name,
          description: payload.description ?? null,
          image_url: payload.image_url ?? null,
          price: payload.price,
          promo_price: payload.promo_price ?? null,
          prep_time_minutes: payload.prep_time_minutes ?? 15,
          tags: payload.tags ?? [],
          is_available: payload.is_available ?? true,
          auto_disable_on_zero_stock: payload.auto_disable_on_zero_stock ?? true,
          updated_at: new Date().toISOString(),
        })
        .eq('id', payload.id)
        .eq('restaurant_id', restaurantId)
        .select()
        .single();
      if (error) throw error;
      return data as Product;
    }

    const { data, error } = await db
      .from('products')
      .insert({
        restaurant_id: restaurantId,
        category_id: payload.category_id,
        name: payload.name,
        slug: `${slug}-${Date.now().toString().slice(-4)}`,
        description: payload.description ?? null,
        image_url: payload.image_url ?? null,
        price: payload.price,
        promo_price: payload.promo_price ?? null,
        prep_time_minutes: payload.prep_time_minutes ?? 15,
        tags: payload.tags ?? [],
        is_available: payload.is_available ?? true,
        auto_disable_on_zero_stock: payload.auto_disable_on_zero_stock ?? true,
      })
      .select()
      .single();
    if (error) throw error;
    return data as Product;
  },

  async saveCategory(restaurantId: string, name: string, description?: string): Promise<Category> {
    const db = getRequiredSupabase();
    const slug = name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const { data, error } = await db
      .from('categories')
      .insert({
        restaurant_id: restaurantId,
        name,
        slug: `${slug}-${Date.now().toString().slice(-3)}`,
        description: description ?? null,
      })
      .select()
      .single();
    if (error) throw error;
    return data as Category;
  },

  async fetchTablesAndQRs(branchId: string): Promise<{
    tables: RestaurantTable[];
    qrCodes: TableQRCode[];
  }> {
    const db = getRequiredSupabase();
    const [{ data: tables, error: tErr }, { data: qrCodes, error: qErr }] = await Promise.all([
      db.from('tables').select('*').eq('branch_id', branchId).eq('is_active', true).order('number'),
      db
        .from('table_qr_codes')
        .select('*, table:tables(*)')
        .eq('branch_id', branchId)
        .order('created_at', { ascending: true }),
    ]);
    if (tErr) throw tErr;
    if (qErr) throw qErr;
    return {
      tables: (tables ?? []) as RestaurantTable[],
      qrCodes: (qrCodes ?? []) as TableQRCode[],
    };
  },

  async createTableWithQR(
    restaurantId: string,
    branchId: string,
    number: number,
    zone: string,
    capacity: number
  ): Promise<RestaurantTable> {
    const db = getRequiredSupabase();
    const { data: table, error } = await db
      .from('tables')
      .insert({
        restaurant_id: restaurantId,
        branch_id: branchId,
        number,
        name: `Mesa ${number}`,
        zone,
        capacity,
        status: 'AVAILABLE',
      })
      .select()
      .single();
    if (error) throw error;

    await db.from('table_qr_codes').insert({
      restaurant_id: restaurantId,
      branch_id: branchId,
      table_id: table.id,
      token: `aurelia-t${number}-${Math.random().toString(36).slice(2, 6)}`,
      is_general_menu: false,
    });

    return table as RestaurantTable;
  },

  async regenerateQR(qrId: string): Promise<TableQRCode> {
    const db = getRequiredSupabase();
    const newToken = `aurelia-${Math.random().toString(36).slice(2, 10)}`;
    const { data, error } = await db
      .from('table_qr_codes')
      .update({ token: newToken, regenerated_at: new Date().toISOString(), is_active: true })
      .eq('id', qrId)
      .select('*, table:tables(*)')
      .single();
    if (error) throw error;
    return data as TableQRCode;
  },

  async toggleQRStatus(qrId: string, isActive: boolean): Promise<void> {
    const db = getRequiredSupabase();
    const { error } = await db.from('table_qr_codes').update({ is_active: isActive }).eq('id', qrId);
    if (error) throw error;
  },
};
