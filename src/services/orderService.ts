import { getRequiredSupabase } from '@/lib/supabase';
import type {
  CartItem,
  Order,
  OrderStatus,
  OrderType,
  PaymentMethod,
  StaffRequest,
  StaffRequestStatus,
  StaffRequestType,
} from '@/types/domain';

export const orderService = {
  async createOrder(params: {
    restaurantId: string;
    branchId: string;
    tableId: string | null;
    items: CartItem[];
    orderType?: OrderType;
    notes?: string;
    promoCode?: string;
    customerId?: string | null;
  }): Promise<Order> {
    const db = getRequiredSupabase();
    const payloadItems = params.items.map((item) => ({
      product_id: item.product.id,
      variant_id: item.variant?.id ?? null,
      quantity: item.quantity,
      modifier_option_ids: item.selectedModifiers.map((m) => m.id),
      notes: item.notes || null,
    }));

    const { data, error } = await db.rpc('create_order_atomic', {
      p_restaurant_id: params.restaurantId,
      p_branch_id: params.branchId,
      p_table_id: params.tableId,
      p_items: payloadItems,
      p_order_type: params.orderType ?? 'DINE_IN',
      p_notes: params.notes ?? null,
      p_promo_code: params.promoCode ?? null,
      p_customer_id: params.customerId ?? null,
    });

    if (error) throw error;
    return data as Order;
  },

  async fetchOrderById(orderId: string): Promise<Order | null> {
    const db = getRequiredSupabase();
    const { data, error } = await db
      .from('orders')
      .select(
        `
        *,
        table:tables(*),
        items:order_items(
          *,
          modifiers:order_item_modifiers(*)
        )
      `
      )
      .eq('id', orderId)
      .maybeSingle();

    if (error) throw error;
    return (data as Order) ?? null;
  },

  async fetchOrdersForTable(tableId: string): Promise<Order[]> {
    const db = getRequiredSupabase();
    const { data, error } = await db
      .from('orders')
      .select(
        `
        *,
        table:tables(*),
        items:order_items(*, modifiers:order_item_modifiers(*))
      `
      )
      .eq('table_id', tableId)
      .order('created_at', { ascending: false })
      .limit(10);

    if (error) throw error;
    return (data ?? []) as Order[];
  },

  async fetchBranchOrders(branchId: string, statuses?: OrderStatus[]): Promise<Order[]> {
    const db = getRequiredSupabase();
    let query = db
      .from('orders')
      .select(
        `
        *,
        table:tables(*),
        items:order_items(*, modifiers:order_item_modifiers(*))
      `
      )
      .eq('branch_id', branchId)
      .order('created_at', { ascending: false })
      .limit(120);

    if (statuses && statuses.length > 0) {
      query = query.in('status', statuses);
    }

    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []) as Order[];
  },

  async transitionStatus(orderId: string, nextStatus: OrderStatus, cancelReason?: string): Promise<Order> {
    const db = getRequiredSupabase();
    const { data, error } = await db.rpc('transition_order_status', {
      p_order_id: orderId,
      p_next_status: nextStatus,
      p_cancel_reason: cancelReason ?? null,
    });
    if (error) throw error;
    return data as Order;
  },

  async createStaffRequest(params: {
    restaurantId: string;
    branchId: string;
    tableId: string;
    requestType: StaffRequestType;
    message?: string;
    orderId?: string | null;
  }): Promise<StaffRequest> {
    const db = getRequiredSupabase();
    const { data, error } = await db.rpc('create_staff_request_public', {
      p_restaurant_id: params.restaurantId,
      p_branch_id: params.branchId,
      p_table_id: params.tableId,
      p_request_type: params.requestType,
      p_message: params.message ?? null,
      p_order_id: params.orderId ?? null,
    });
    if (error) throw error;
    return data as StaffRequest;
  },

  async fetchStaffRequests(branchId: string): Promise<StaffRequest[]> {
    const db = getRequiredSupabase();
    const { data, error } = await db
      .from('staff_requests')
      .select('*, table:tables(*)')
      .eq('branch_id', branchId)
      .order('created_at', { ascending: false })
      .limit(60);
    if (error) throw error;
    return (data ?? []) as StaffRequest[];
  },

  async updateStaffRequestStatus(requestId: string, status: StaffRequestStatus, userId: string): Promise<void> {
    const db = getRequiredSupabase();
    const patch: Record<string, unknown> = { status };
    if (status === 'ACKNOWLEDGED') patch.acknowledged_by = userId;
    if (status === 'RESOLVED') {
      patch.resolved_by = userId;
      patch.resolved_at = new Date().toISOString();
    }
    const { error } = await db.from('staff_requests').update(patch).eq('id', requestId);
    if (error) throw error;
  },

  async registerPayment(params: {
    orderId: string;
    amount: number;
    tipAmount: number;
    method: PaymentMethod;
    reference?: string;
  }) {
    const db = getRequiredSupabase();
    const { data, error } = await db.rpc('register_payment_atomic', {
      p_order_id: params.orderId,
      p_amount: params.amount,
      p_tip_amount: params.tipAmount,
      p_method: params.method,
      p_reference: params.reference ?? null,
    });
    if (error) throw error;
    return data;
  },

  subscribeBranchRealtime(
    branchId: string,
    handlers: {
      onOrdersChange?: () => void;
      onRequestsChange?: () => void;
      onTablesChange?: () => void;
    }
  ) {
    const db = getRequiredSupabase();
    const channel = db
      .channel(`branch-ops-${branchId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders', filter: `branch_id=eq.${branchId}` },
        () => handlers.onOrdersChange?.()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'staff_requests', filter: `branch_id=eq.${branchId}` },
        () => handlers.onRequestsChange?.()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tables', filter: `branch_id=eq.${branchId}` },
        () => handlers.onTablesChange?.()
      )
      .subscribe();

    return () => {
      void db.removeChannel(channel);
    };
  },
};
