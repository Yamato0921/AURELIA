export type AppRole = 'ADMIN' | 'MANAGER' | 'CASHIER' | 'WAITER' | 'KITCHEN';

export type TableStatus =
  | 'AVAILABLE'
  | 'OCCUPIED'
  | 'ORDERING'
  | 'PREPARING'
  | 'WAITING_PAYMENT'
  | 'COMPLETED';

export type OrderStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'PREPARING'
  | 'READY'
  | 'SERVED'
  | 'COMPLETED'
  | 'CANCELLED';

export type OrderType = 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY';

export type UnitType = 'g' | 'kg' | 'ml' | 'L' | 'unidades' | 'paquetes' | 'cajas';

export type InventoryMovementType =
  | 'PURCHASE'
  | 'SALE'
  | 'CONSUMPTION'
  | 'RETURN'
  | 'WASTE'
  | 'ADJUSTMENT'
  | 'TRANSFER'
  | 'REVERSAL';

export type InventoryConsumptionTrigger = 'ON_CONFIRM' | 'ON_PREPARING' | 'ON_SERVED';

export type WasteReason = 'DAMAGED' | 'EXPIRED' | 'PREP_ERROR' | 'SPILL' | 'STORAGE' | 'OTHER';

export type PurchaseOrderStatus = 'DRAFT' | 'ORDERED' | 'PARTIAL' | 'RECEIVED' | 'CANCELLED';

export type StaffRequestType =
  | 'CALL_WAITER'
  | 'CUTLERY'
  | 'NAPKINS'
  | 'DRINKS'
  | 'HELP'
  | 'BILL'
  | 'OTHER';

export type StaffRequestStatus = 'PENDING' | 'ACKNOWLEDGED' | 'RESOLVED';

export type PaymentMethod = 'CASH' | 'CARD' | 'TRANSFER' | 'QR' | 'ONLINE_GATEWAY';

export type ReservationStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'SEATED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'NO_SHOW';

export type KitchenLoadState = 'NORMAL' | 'MODERADA' | 'ALTA DEMANDA' | 'SATURADA';

export interface Restaurant {
  id: string;
  name: string;
  subtitle: string;
  slug: string;
  logo_url: string | null;
  primary_color: string;
  accent_color: string;
  currency: string;
  timezone: string;
  tax_rate: number;
  default_tip_rate: number;
  phone: string | null;
  email: string | null;
  address: string | null;
  schedule_json: Record<string, string>;
  is_active: boolean;
}

export interface Branch {
  id: string;
  restaurant_id: string;
  name: string;
  code: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  kitchen_stations: number;
  is_main: boolean;
  is_active: boolean;
}

export interface UserProfile {
  id: string;
  restaurant_id: string;
  branch_id: string;
  role_id: string;
  role_code: AppRole;
  full_name: string;
  email: string;
  phone: string | null;
  is_active: boolean;
  last_login_at: string | null;
}

export interface RestaurantTable {
  id: string;
  restaurant_id: string;
  branch_id: string;
  number: number;
  name: string;
  zone: string;
  capacity: number;
  status: TableStatus;
  is_active: boolean;
}

export interface TableQRCode {
  id: string;
  restaurant_id: string;
  branch_id: string;
  table_id: string | null;
  token: string;
  is_general_menu: boolean;
  is_active: boolean;
  scan_count: number;
  regenerated_at: string;
  table?: RestaurantTable | null;
}

export interface Category {
  id: string;
  restaurant_id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  sort_order: number;
  is_active: boolean;
}

export interface ProductVariant {
  id: string;
  product_id: string;
  name: string;
  price_delta: number;
  is_default: boolean;
  is_active: boolean;
}

export interface ModifierOption {
  id: string;
  modifier_id: string;
  name: string;
  price_delta: number;
  ingredient_id: string | null;
  ingredient_quantity: number;
  is_default: boolean;
  is_active: boolean;
}

export interface ModifierGroup {
  id: string;
  restaurant_id: string;
  name: string;
  selection_type: 'SINGLE' | 'MULTIPLE';
  min_selections: number;
  max_selections: number;
  is_required: boolean;
  options: ModifierOption[];
}

export interface Product {
  id: string;
  restaurant_id: string;
  branch_id: string | null;
  category_id: string;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  price: number;
  promo_price: number | null;
  prep_time_minutes: number;
  tags: string[];
  is_available: boolean;
  auto_disable_on_zero_stock: boolean;
  sort_order: number;
  is_active: boolean;
  variants?: ProductVariant[];
  modifiers?: ModifierGroup[];
  calculated_stock?: number | null;
}

export interface Ingredient {
  id: string;
  restaurant_id: string;
  branch_id: string;
  name: string;
  sku: string | null;
  category: string;
  unit: UnitType;
  unit_cost: number;
  min_stock: number;
  max_stock: number;
  default_supplier_id: string | null;
  batch_number: string | null;
  expiration_date: string | null;
  is_active: boolean;
  deleted_at: string | null;
}

export interface InventoryRecord {
  id: string;
  restaurant_id: string;
  branch_id: string;
  ingredient_id: string;
  current_stock: number;
  committed_stock: number;
  last_movement_at: string | null;
  ingredient?: Ingredient;
}

export interface RecipeItem {
  id: string;
  recipe_id: string;
  ingredient_id: string;
  quantity: number;
  unit: UnitType;
  waste_factor: number;
  is_optional: boolean;
  substitution_group: string | null;
  ingredient?: Ingredient;
}

export interface Recipe {
  id: string;
  restaurant_id: string;
  product_id: string;
  yield_quantity: number;
  yield_unit: string;
  waste_percentage: number;
  notes: string | null;
  version: number;
  items: RecipeItem[];
}

export interface InventoryMovement {
  id: string;
  restaurant_id: string;
  branch_id: string;
  ingredient_id: string;
  movement_type: InventoryMovementType;
  quantity: number;
  unit: UnitType;
  stock_before: number;
  stock_after: number;
  unit_cost: number;
  total_cost: number;
  reason: string;
  order_id: string | null;
  user_id: string | null;
  created_at: string;
  ingredient?: { name: string; unit: UnitType };
}

export interface OrderItemModifier {
  id: string;
  modifier_name: string;
  option_name: string;
  price_delta: number;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string;
  product_name: string;
  variant_id: string | null;
  variant_name: string | null;
  quantity: number;
  unit_price: number;
  modifiers_total: number;
  line_total: number;
  unit_cost: number;
  notes: string | null;
  modifiers?: OrderItemModifier[];
}

export interface Order {
  id: string;
  restaurant_id: string;
  branch_id: string;
  table_id: string | null;
  customer_id: string | null;
  order_number: number;
  order_type: OrderType;
  status: OrderStatus;
  subtotal: number;
  discount_total: number;
  tax_total: number;
  tip_total: number;
  total: number;
  promo_code: string | null;
  notes: string | null;
  estimated_prep_minutes: number;
  estimated_ready_at: string | null;
  inventory_consumed: boolean;
  confirmed_at: string | null;
  preparing_at: string | null;
  ready_at: string | null;
  served_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  created_at: string;
  updated_at: string;
  table?: RestaurantTable | null;
  items?: OrderItem[];
}

export interface StaffRequest {
  id: string;
  restaurant_id: string;
  branch_id: string;
  table_id: string;
  order_id: string | null;
  request_type: StaffRequestType;
  message: string | null;
  status: StaffRequestStatus;
  created_at: string;
  resolved_at: string | null;
  table?: RestaurantTable | null;
}

export interface Supplier {
  id: string;
  restaurant_id: string;
  name: string;
  tax_id: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  supplied_categories: string[];
  notes: string | null;
  is_active: boolean;
}

export interface PurchaseOrderItem {
  id: string;
  purchase_order_id: string;
  ingredient_id: string;
  quantity_ordered: number;
  quantity_received: number;
  unit: UnitType;
  unit_cost: number;
  total_cost: number;
  ingredient?: Ingredient;
}

export interface PurchaseOrder {
  id: string;
  restaurant_id: string;
  branch_id: string;
  supplier_id: string;
  order_number: string;
  status: PurchaseOrderStatus;
  subtotal: number;
  tax: number;
  total: number;
  notes: string | null;
  ordered_at: string | null;
  received_at: string | null;
  created_at: string;
  supplier?: Supplier;
  items?: PurchaseOrderItem[];
}

export interface WasteRecord {
  id: string;
  restaurant_id: string;
  branch_id: string;
  ingredient_id: string;
  quantity: number;
  unit: UnitType;
  reason: WasteReason;
  economic_impact: number;
  notes: string | null;
  recorded_at: string;
  ingredient?: Ingredient;
}

export interface NotificationItem {
  id: string;
  restaurant_id: string;
  branch_id: string;
  target_role: AppRole | null;
  type: string;
  severity: 'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR';
  title: string;
  message: string;
  entity_type: string | null;
  entity_id: string | null;
  is_read: boolean;
  created_at: string;
}

export interface WifiSettings {
  id: string;
  restaurant_id: string;
  branch_id: string;
  network_name: string;
  password: string;
  security_type: 'WPA' | 'WPA2' | 'NOPASS';
  is_visible_to_clients: boolean;
}

export interface BranchSettings {
  id: string;
  restaurant_id: string;
  branch_id: string;
  inventory_consumption_trigger: InventoryConsumptionTrigger;
  kitchen_capacity_orders: number;
  base_prep_minutes: number;
  allow_guest_orders: boolean;
  auto_accept_orders: boolean;
  tax_included_in_prices: boolean;
  printer_config_json: Record<string, unknown>;
  invoicing_config_json: Record<string, unknown>;
  delivery_config_json: Record<string, unknown>;
}

export interface Reservation {
  id: string;
  restaurant_id: string;
  branch_id: string;
  table_id: string | null;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  reservation_date: string;
  reservation_time: string;
  party_size: number;
  status: ReservationStatus;
  notes: string | null;
  created_at: string;
  table?: RestaurantTable | null;
}

export interface Promotion {
  id: string;
  restaurant_id: string;
  name: string;
  description: string | null;
  promo_type: string;
  discount_value: number;
  starts_at: string;
  ends_at: string;
  start_time: string | null;
  end_time: string | null;
  is_active: boolean;
}

export interface Customer {
  id: string;
  restaurant_id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  created_at: string;
  loyalty_account?: {
    points_balance: number;
    lifetime_points: number;
    tier: string;
  } | null;
}

export interface AuditLog {
  id: string;
  user_email: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  created_at: string;
}

export interface Expense {
  id: string;
  restaurant_id: string;
  branch_id: string;
  category: 'PAYROLL' | 'RENT' | 'UTILITIES' | 'COMMISSIONS' | 'TAXES' | 'OTHER';
  description: string;
  amount: number;
  expense_date: string;
  is_recurring: boolean;
}

export interface CartItem {
  cartKey: string;
  product: Product;
  variant: ProductVariant | null;
  selectedModifiers: ModifierOption[];
  quantity: number;
  notes: string;
}
