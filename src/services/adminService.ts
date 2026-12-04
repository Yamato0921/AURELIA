import { getRequiredSupabase } from '@/lib/supabase';
import type {
  AuditLog,
  Branch,
  BranchSettings,
  Customer,
  Expense,
  NotificationItem,
  Order,
  Promotion,
  Reservation,
  ReservationStatus,
  Restaurant,
  UserProfile,
  WifiSettings,
} from '@/types/domain';

export const adminService = {
  async fetchAnalyticsBundle(branchId: string, restaurantId: string): Promise<{
    orders: Order[];
    expenses: Expense[];
    notifications: NotificationItem[];
  }> {
    const db = getRequiredSupabase();
    const [{ data: orders, error: oErr }, { data: expenses }, { data: notifications }] = await Promise.all([
      db
        .from('orders')
        .select('*, table:tables(*), items:order_items(*)')
        .eq('branch_id', branchId)
        .order('created_at', { ascending: false })
        .limit(400),
      db.from('expenses').select('*').eq('branch_id', branchId).order('expense_date', { ascending: false }),
      db
        .from('notifications')
        .select('*')
        .eq('restaurant_id', restaurantId)
        .order('created_at', { ascending: false })
        .limit(40),
    ]);
    if (oErr) throw oErr;
    return {
      orders: (orders ?? []) as Order[],
      expenses: (expenses ?? []) as Expense[],
      notifications: (notifications ?? []) as NotificationItem[],
    };
  },

  async markNotificationRead(id: string): Promise<void> {
    const db = getRequiredSupabase();
    await db.from('notifications').update({ is_read: true }).eq('id', id);
  },

  async fetchReservations(branchId: string): Promise<Reservation[]> {
    const db = getRequiredSupabase();
    const { data, error } = await db
      .from('reservations')
      .select('*, table:tables(*)')
      .eq('branch_id', branchId)
      .order('reservation_date', { ascending: true })
      .order('reservation_time', { ascending: true });
    if (error) throw error;
    return (data ?? []) as Reservation[];
  },

  async createReservation(params: {
    restaurantId: string;
    branchId: string;
    tableId?: string | null;
    customerName: string;
    customerPhone: string;
    customerEmail?: string;
    reservationDate: string;
    reservationTime: string;
    partySize: number;
    notes?: string;
  }): Promise<Reservation> {
    const db = getRequiredSupabase();
    const { data, error } = await db
      .from('reservations')
      .insert({
        restaurant_id: params.restaurantId,
        branch_id: params.branchId,
        table_id: params.tableId || null,
        customer_name: params.customerName,
        customer_phone: params.customerPhone,
        customer_email: params.customerEmail || null,
        reservation_date: params.reservationDate,
        reservation_time: params.reservationTime,
        party_size: params.partySize,
        notes: params.notes || null,
      })
      .select('*, table:tables(*)')
      .single();
    if (error) throw error;
    return data as Reservation;
  },

  async updateReservationStatus(id: string, status: ReservationStatus): Promise<void> {
    const db = getRequiredSupabase();
    const { error } = await db.from('reservations').update({ status, updated_at: new Date().toISOString() }).eq('id', id);
    if (error) throw error;
  },

  async fetchPromotionsAndCustomers(restaurantId: string): Promise<{
    promotions: Promotion[];
    customers: Customer[];
  }> {
    const db = getRequiredSupabase();
    const [{ data: promotions }, { data: customers }] = await Promise.all([
      db.from('promotions').select('*').eq('restaurant_id', restaurantId).order('created_at', { ascending: false }),
      db
        .from('customers')
        .select('*, loyalty_account:loyalty_accounts(points_balance, lifetime_points, tier)')
        .eq('restaurant_id', restaurantId)
        .order('created_at', { ascending: false })
        .limit(100),
    ]);

    const normalizedCustomers = (customers ?? []).map((c) => ({
      ...(c as Customer),
      loyalty_account: Array.isArray((c as { loyalty_account?: unknown }).loyalty_account)
        ? ((c as { loyalty_account: Customer['loyalty_account'][] }).loyalty_account[0] ?? null)
        : ((c as { loyalty_account?: Customer['loyalty_account'] }).loyalty_account ?? null),
    }));

    return {
      promotions: (promotions ?? []) as Promotion[],
      customers: normalizedCustomers,
    };
  },

  async createPromotion(params: {
    restaurantId: string;
    branchId: string;
    name: string;
    description?: string;
    promoType: string;
    discountValue: number;
    startsAt: string;
    endsAt: string;
  }): Promise<void> {
    const db = getRequiredSupabase();
    const { error } = await db.from('promotions').insert({
      restaurant_id: params.restaurantId,
      branch_id: params.branchId,
      name: params.name,
      description: params.description || null,
      promo_type: params.promoType,
      discount_value: params.discountValue,
      starts_at: params.startsAt,
      ends_at: params.endsAt,
    });
    if (error) throw error;
  },

  async createCustomer(params: {
    restaurantId: string;
    fullName: string;
    phone?: string;
    email?: string;
  }): Promise<void> {
    const db = getRequiredSupabase();
    const { data: cust, error } = await db
      .from('customers')
      .insert({
        restaurant_id: params.restaurantId,
        full_name: params.fullName,
        phone: params.phone || null,
        email: params.email || null,
      })
      .select()
      .single();
    if (error) throw error;

    await db.from('loyalty_accounts').insert({
      restaurant_id: params.restaurantId,
      customer_id: cust.id,
      points_balance: 0,
      lifetime_points: 0,
      tier: 'BRONZE',
    });
  },

  async fetchUsersAndAudit(restaurantId: string): Promise<{
    users: UserProfile[];
    auditLogs: AuditLog[];
  }> {
    const db = getRequiredSupabase();
    const [{ data: users }, { data: auditLogs }] = await Promise.all([
      db.from('users').select('*').eq('restaurant_id', restaurantId).order('created_at', { ascending: false }),
      db.from('audit_logs').select('*').eq('restaurant_id', restaurantId).order('created_at', { ascending: false }).limit(80),
    ]);
    return {
      users: (users ?? []) as UserProfile[],
      auditLogs: (auditLogs ?? []) as AuditLog[],
    };
  },

  async fetchSettingsBundle(restaurantId: string, branchId: string): Promise<{
    restaurant: Restaurant;
    branches: Branch[];
    settings: BranchSettings | null;
    wifi: WifiSettings | null;
  }> {
    const db = getRequiredSupabase();
    const [{ data: rest, error: rErr }, { data: branches }, { data: settings }, { data: wifi }] = await Promise.all([
      db.from('restaurants').select('*').eq('id', restaurantId).single(),
      db.from('branches').select('*').eq('restaurant_id', restaurantId).order('is_main', { ascending: false }),
      db.from('settings').select('*').eq('branch_id', branchId).maybeSingle(),
      db.from('wifi_settings').select('*').eq('branch_id', branchId).maybeSingle(),
    ]);
    if (rErr) throw rErr;
    return {
      restaurant: rest as Restaurant,
      branches: (branches ?? []) as Branch[],
      settings: (settings as BranchSettings) ?? null,
      wifi: (wifi as WifiSettings) ?? null,
    };
  },

  async updateSettingsBundle(params: {
    restaurantId: string;
    branchId: string;
    restaurantPatch: Partial<Restaurant>;
    settingsPatch: Partial<BranchSettings>;
    wifiPatch: Partial<WifiSettings>;
  }): Promise<void> {
    const db = getRequiredSupabase();
    await Promise.all([
      db
        .from('restaurants')
        .update({ ...params.restaurantPatch, updated_at: new Date().toISOString() })
        .eq('id', params.restaurantId),
      db
        .from('settings')
        .upsert({
          restaurant_id: params.restaurantId,
          branch_id: params.branchId,
          ...params.settingsPatch,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'branch_id' }),
      db
        .from('wifi_settings')
        .upsert({
          restaurant_id: params.restaurantId,
          branch_id: params.branchId,
          ...params.wifiPatch,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'branch_id' }),
    ]);
  },

  async createBranch(params: {
    restaurantId: string;
    name: string;
    code: string;
    address?: string;
    phone?: string;
    kitchenStations: number;
  }): Promise<Branch> {
    const db = getRequiredSupabase();
    const { data: branch, error } = await db
      .from('branches')
      .insert({
        restaurant_id: params.restaurantId,
        name: params.name,
        code: params.code.toUpperCase(),
        address: params.address || null,
        phone: params.phone || null,
        kitchen_stations: params.kitchenStations,
        is_main: false,
      })
      .select()
      .single();
    if (error) throw error;

    await db.from('settings').insert({
      restaurant_id: params.restaurantId,
      branch_id: branch.id,
      inventory_consumption_trigger: 'ON_CONFIRM',
      kitchen_capacity_orders: 10,
      base_prep_minutes: 12,
    });

    return branch as Branch;
  },
};
