-- ==============================================================================
-- AURELIA — Cocina & Experiencias
-- Migration 0003: Row Level Security (RLS) Multi-Tenant + Realtime
-- ==============================================================================

-- Habilitar RLS en todas las tablas
ALTER TABLE restaurants ENABLE ROW LEVEL SECURITY;
ALTER TABLE branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE tables ENABLE ROW LEVEL SECURITY;
ALTER TABLE table_qr_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE modifiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_modifiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE modifier_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE ingredients ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE recipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE recipe_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE loyalty_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE loyalty_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE promotions ENABLE ROW LEVEL SECURITY;
ALTER TABLE coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_item_modifiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE waste_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE wifi_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------------------------
-- POLÍTICAS PÚBLICAS DE SOLO LECTURA PARA CLIENTE QR (menú, mesas, wifi, promos)
-- ------------------------------------------------------------------------------
CREATE POLICY "public_read_active_restaurants" ON restaurants
  FOR SELECT USING (is_active = true);

CREATE POLICY "public_read_active_branches" ON branches
  FOR SELECT USING (is_active = true);

CREATE POLICY "public_read_active_tables" ON tables
  FOR SELECT USING (is_active = true);

CREATE POLICY "public_read_active_qr_codes" ON table_qr_codes
  FOR SELECT USING (is_active = true);

CREATE POLICY "public_read_active_categories" ON categories
  FOR SELECT USING (is_active = true);

CREATE POLICY "public_read_active_products" ON products
  FOR SELECT USING (is_active = true AND deleted_at IS NULL);

CREATE POLICY "public_read_product_variants" ON product_variants
  FOR SELECT USING (is_active = true);

CREATE POLICY "public_read_modifiers" ON modifiers
  FOR SELECT USING (is_active = true);

CREATE POLICY "public_read_product_modifiers" ON product_modifiers
  FOR SELECT USING (true);

CREATE POLICY "public_read_modifier_options" ON modifier_options
  FOR SELECT USING (is_active = true);

CREATE POLICY "public_read_visible_wifi" ON wifi_settings
  FOR SELECT USING (is_visible_to_clients = true);

CREATE POLICY "public_read_active_promotions" ON promotions
  FOR SELECT USING (is_active = true AND now() BETWEEN starts_at AND ends_at);

CREATE POLICY "public_read_active_settings" ON settings
  FOR SELECT USING (true);

-- Cliente QR puede consultar el estado de pedidos recientes y sus items/solicitudes
-- (En producción de alta privacidad se recomienda un session_token firmado por mesa)
CREATE POLICY "public_read_orders_status" ON orders
  FOR SELECT USING (true);

CREATE POLICY "public_read_order_items" ON order_items
  FOR SELECT USING (true);

CREATE POLICY "public_read_order_item_modifiers" ON order_item_modifiers
  FOR SELECT USING (true);

CREATE POLICY "public_read_staff_requests" ON staff_requests
  FOR SELECT USING (true);

-- ------------------------------------------------------------------------------
-- POLÍTICAS DE PERSONAL AUTENTICADO CON AISLAMIENTO POR restaurant_id
-- ------------------------------------------------------------------------------
CREATE POLICY "staff_read_roles" ON roles
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "staff_read_permissions" ON permissions
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "staff_read_role_permissions" ON role_permissions
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "staff_read_own_restaurant_users" ON users
  FOR SELECT TO authenticated
  USING (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()));

CREATE POLICY "admin_manage_users" ON users
  FOR ALL TO authenticated
  USING (
    restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile())
    AND (SELECT role_code FROM get_auth_user_profile()) = 'ADMIN'
  )
  WITH CHECK (
    restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile())
    AND (SELECT role_code FROM get_auth_user_profile()) = 'ADMIN'
  );

-- Mesas & QR
CREATE POLICY "staff_manage_tables" ON tables
  FOR ALL TO authenticated
  USING (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()))
  WITH CHECK (
    restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile())
    AND (SELECT role_code FROM get_auth_user_profile()) IN ('ADMIN', 'MANAGER', 'WAITER', 'CASHIER')
  );

CREATE POLICY "admin_manage_qr_codes" ON table_qr_codes
  FOR ALL TO authenticated
  USING (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()))
  WITH CHECK (
    restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile())
    AND (SELECT role_code FROM get_auth_user_profile()) IN ('ADMIN', 'MANAGER')
  );

-- Catálogo: solo ADMIN y MANAGER modifican precios y productos
CREATE POLICY "admin_manager_manage_categories" ON categories
  FOR ALL TO authenticated
  USING (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()))
  WITH CHECK (
    restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile())
    AND (SELECT role_code FROM get_auth_user_profile()) IN ('ADMIN', 'MANAGER')
  );

CREATE POLICY "admin_manager_manage_products" ON products
  FOR ALL TO authenticated
  USING (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()))
  WITH CHECK (
    restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile())
    AND (SELECT role_code FROM get_auth_user_profile()) IN ('ADMIN', 'MANAGER')
  );

-- Inventario, Ingredientes, Recetas y Compras: Cocina NO puede modificar inventario ni precios
CREATE POLICY "staff_read_ingredients" ON ingredients
  FOR SELECT TO authenticated
  USING (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()));

CREATE POLICY "admin_manager_write_ingredients" ON ingredients
  FOR ALL TO authenticated
  USING (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()))
  WITH CHECK (
    restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile())
    AND (SELECT role_code FROM get_auth_user_profile()) IN ('ADMIN', 'MANAGER')
  );

CREATE POLICY "staff_read_inventory" ON inventory
  FOR SELECT TO authenticated
  USING (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()));

CREATE POLICY "admin_manager_write_inventory" ON inventory
  FOR ALL TO authenticated
  USING (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()))
  WITH CHECK (
    restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile())
    AND (SELECT role_code FROM get_auth_user_profile()) IN ('ADMIN', 'MANAGER')
  );

CREATE POLICY "staff_read_recipes" ON recipes
  FOR SELECT TO authenticated
  USING (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()));

CREATE POLICY "admin_manager_write_recipes" ON recipes
  FOR ALL TO authenticated
  USING (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()))
  WITH CHECK (
    restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile())
    AND (SELECT role_code FROM get_auth_user_profile()) IN ('ADMIN', 'MANAGER')
  );

CREATE POLICY "staff_read_recipe_items" ON recipe_items
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM recipes r
      WHERE r.id = recipe_items.recipe_id
        AND r.restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile())
    )
  );

CREATE POLICY "admin_manager_write_recipe_items" ON recipe_items
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM recipes r
      WHERE r.id = recipe_items.recipe_id
        AND r.restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile())
        AND (SELECT role_code FROM get_auth_user_profile()) IN ('ADMIN', 'MANAGER')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM recipes r
      WHERE r.id = recipe_items.recipe_id
        AND r.restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile())
        AND (SELECT role_code FROM get_auth_user_profile()) IN ('ADMIN', 'MANAGER')
    )
  );

CREATE POLICY "staff_read_movements" ON inventory_movements
  FOR SELECT TO authenticated
  USING (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()));

CREATE POLICY "admin_manager_manage_suppliers" ON suppliers
  FOR ALL TO authenticated
  USING (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()))
  WITH CHECK (
    restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile())
    AND (SELECT role_code FROM get_auth_user_profile()) IN ('ADMIN', 'MANAGER')
  );

CREATE POLICY "admin_manager_manage_purchase_orders" ON purchase_orders
  FOR ALL TO authenticated
  USING (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()))
  WITH CHECK (
    restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile())
    AND (SELECT role_code FROM get_auth_user_profile()) IN ('ADMIN', 'MANAGER')
  );

CREATE POLICY "admin_manager_manage_po_items" ON purchase_order_items
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM purchase_orders po
      WHERE po.id = purchase_order_items.purchase_order_id
        AND po.restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM purchase_orders po
      WHERE po.id = purchase_order_items.purchase_order_id
        AND po.restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile())
        AND (SELECT role_code FROM get_auth_user_profile()) IN ('ADMIN', 'MANAGER')
    )
  );

CREATE POLICY "staff_read_waste" ON waste_records
  FOR SELECT TO authenticated
  USING (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()));

-- Pedidos, Solicitudes, Pagos, Reservas, Notificaciones, Auditoría
CREATE POLICY "staff_manage_orders" ON orders
  FOR UPDATE TO authenticated
  USING (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()))
  WITH CHECK (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()));

CREATE POLICY "staff_manage_requests" ON staff_requests
  FOR ALL TO authenticated
  USING (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()))
  WITH CHECK (
    restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile())
    AND (SELECT role_code FROM get_auth_user_profile()) IN ('ADMIN', 'MANAGER', 'WAITER', 'CASHIER')
  );

CREATE POLICY "staff_read_payments" ON payments
  FOR SELECT TO authenticated
  USING (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()));

CREATE POLICY "cashier_admin_write_payments" ON payments
  FOR INSERT TO authenticated
  WITH CHECK (
    restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile())
    AND (SELECT role_code FROM get_auth_user_profile()) IN ('ADMIN', 'MANAGER', 'CASHIER')
  );

CREATE POLICY "staff_manage_reservations" ON reservations
  FOR ALL TO authenticated
  USING (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()))
  WITH CHECK (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()));

CREATE POLICY "staff_manage_customers" ON customers
  FOR ALL TO authenticated
  USING (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()))
  WITH CHECK (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()));

CREATE POLICY "staff_manage_loyalty" ON loyalty_accounts
  FOR ALL TO authenticated
  USING (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()))
  WITH CHECK (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()));

CREATE POLICY "staff_read_loyalty_tx" ON loyalty_transactions
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM loyalty_accounts la
      WHERE la.id = loyalty_transactions.loyalty_account_id
        AND la.restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile())
    )
  );

CREATE POLICY "admin_manager_promotions" ON promotions
  FOR ALL TO authenticated
  USING (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()))
  WITH CHECK (
    restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile())
    AND (SELECT role_code FROM get_auth_user_profile()) IN ('ADMIN', 'MANAGER')
  );

CREATE POLICY "admin_manager_coupons" ON coupons
  FOR ALL TO authenticated
  USING (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()))
  WITH CHECK (
    restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile())
    AND (SELECT role_code FROM get_auth_user_profile()) IN ('ADMIN', 'MANAGER')
  );

CREATE POLICY "staff_manage_notifications" ON notifications
  FOR ALL TO authenticated
  USING (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()))
  WITH CHECK (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()));

CREATE POLICY "admin_manager_read_audit" ON audit_logs
  FOR SELECT TO authenticated
  USING (
    restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile())
    AND (SELECT role_code FROM get_auth_user_profile()) IN ('ADMIN', 'MANAGER')
  );

CREATE POLICY "admin_manager_wifi" ON wifi_settings
  FOR ALL TO authenticated
  USING (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()))
  WITH CHECK (
    restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile())
    AND (SELECT role_code FROM get_auth_user_profile()) IN ('ADMIN', 'MANAGER')
  );

CREATE POLICY "admin_manager_expenses" ON expenses
  FOR ALL TO authenticated
  USING (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()))
  WITH CHECK (
    restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile())
    AND (SELECT role_code FROM get_auth_user_profile()) IN ('ADMIN', 'MANAGER')
  );

CREATE POLICY "admin_manage_settings" ON settings
  FOR ALL TO authenticated
  USING (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()))
  WITH CHECK (
    restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile())
    AND (SELECT role_code FROM get_auth_user_profile()) = 'ADMIN'
  );

CREATE POLICY "admin_manage_restaurants" ON restaurants
  FOR ALL TO authenticated
  USING (id = (SELECT restaurant_id FROM get_auth_user_profile()))
  WITH CHECK (
    id = (SELECT restaurant_id FROM get_auth_user_profile())
    AND (SELECT role_code FROM get_auth_user_profile()) = 'ADMIN'
  );

CREATE POLICY "admin_manage_branches" ON branches
  FOR ALL TO authenticated
  USING (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()))
  WITH CHECK (
    restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile())
    AND (SELECT role_code FROM get_auth_user_profile()) = 'ADMIN'
  );

CREATE POLICY "staff_manage_deliveries" ON deliveries
  FOR ALL TO authenticated
  USING (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()))
  WITH CHECK (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()));

CREATE POLICY "staff_manage_invoices" ON invoices
  FOR ALL TO authenticated
  USING (restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile()))
  WITH CHECK (
    restaurant_id = (SELECT restaurant_id FROM get_auth_user_profile())
    AND (SELECT role_code FROM get_auth_user_profile()) IN ('ADMIN', 'MANAGER', 'CASHIER')
  );

-- Permisos de ejecución en RPCs públicas para cliente QR (anon) y personal (authenticated)
GRANT EXECUTE ON FUNCTION create_order_atomic TO anon, authenticated;
GRANT EXECUTE ON FUNCTION create_staff_request_public TO anon, authenticated;
GRANT EXECUTE ON FUNCTION transition_order_status TO authenticated;
GRANT EXECUTE ON FUNCTION receive_purchase_order TO authenticated;
GRANT EXECUTE ON FUNCTION record_waste_atomic TO authenticated;
GRANT EXECUTE ON FUNCTION adjust_inventory_atomic TO authenticated;
GRANT EXECUTE ON FUNCTION soft_delete_ingredient TO authenticated;
GRANT EXECUTE ON FUNCTION register_payment_atomic TO authenticated;

-- ------------------------------------------------------------------------------
-- SUPABASE REALTIME
-- ------------------------------------------------------------------------------
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE orders;
  ALTER PUBLICATION supabase_realtime ADD TABLE order_items;
  ALTER PUBLICATION supabase_realtime ADD TABLE staff_requests;
  ALTER PUBLICATION supabase_realtime ADD TABLE tables;
  ALTER PUBLICATION supabase_realtime ADD TABLE inventory;
  ALTER PUBLICATION supabase_realtime ADD TABLE notifications;
  ALTER PUBLICATION supabase_realtime ADD TABLE products;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;
