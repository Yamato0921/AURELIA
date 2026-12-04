-- ==============================================================================
-- AURELIA — Cocina & Experiencias
-- Migration 0004: Matriz de Permisos por Rol y Vistas de Analítica
-- ==============================================================================

-- Vincular permisos por defecto cuando existan los roles y permisos
DO $$
DECLARE
  v_admin uuid;
  v_manager uuid;
  v_cashier uuid;
  v_waiter uuid;
  v_kitchen uuid;
BEGIN
  SELECT id INTO v_admin FROM roles WHERE code = 'ADMIN';
  SELECT id INTO v_manager FROM roles WHERE code = 'MANAGER';
  SELECT id INTO v_cashier FROM roles WHERE code = 'CASHIER';
  SELECT id INTO v_waiter FROM roles WHERE code = 'WAITER';
  SELECT id INTO v_kitchen FROM roles WHERE code = 'KITCHEN';

  IF v_admin IS NOT NULL THEN
    INSERT INTO role_permissions (role_id, permission_id)
    SELECT v_admin, id FROM permissions ON CONFLICT DO NOTHING;
  END IF;

  IF v_manager IS NOT NULL THEN
    INSERT INTO role_permissions (role_id, permission_id)
    SELECT v_manager, id FROM permissions
    WHERE code IN ('orders.read','orders.write','orders.cancel','products.read','products.write','inventory.read','inventory.write','purchases.write','reports.read','payments.write')
    ON CONFLICT DO NOTHING;
  END IF;

  IF v_cashier IS NOT NULL THEN
    INSERT INTO role_permissions (role_id, permission_id)
    SELECT v_cashier, id FROM permissions
    WHERE code IN ('orders.read','orders.write','payments.write','products.read')
    ON CONFLICT DO NOTHING;
  END IF;

  IF v_waiter IS NOT NULL THEN
    INSERT INTO role_permissions (role_id, permission_id)
    SELECT v_waiter, id FROM permissions
    WHERE code IN ('orders.read','orders.write','products.read')
    ON CONFLICT DO NOTHING;
  END IF;

  IF v_kitchen IS NOT NULL THEN
    INSERT INTO role_permissions (role_id, permission_id)
    SELECT v_kitchen, id FROM permissions
    WHERE code IN ('orders.read','orders.write','products.read')
    ON CONFLICT DO NOTHING;
  END IF;
END $$;

-- Vista de costos y márgenes por producto basada en receta (BOM)
CREATE OR REPLACE VIEW v_product_margins AS
SELECT
  p.id AS product_id,
  p.restaurant_id,
  p.name AS product_name,
  p.category_id,
  p.price,
  p.promo_price,
  COALESCE(p.promo_price, p.price) AS effective_price,
  COALESCE(SUM(ri.quantity * ri.waste_factor * ing.unit_cost), 0)::numeric(12,2) AS recipe_cost,
  (COALESCE(p.promo_price, p.price) - COALESCE(SUM(ri.quantity * ri.waste_factor * ing.unit_cost), 0))::numeric(12,2) AS margin_amount,
  CASE
    WHEN COALESCE(p.promo_price, p.price) > 0 THEN
      ROUND(((COALESCE(p.promo_price, p.price) - COALESCE(SUM(ri.quantity * ri.waste_factor * ing.unit_cost), 0)) / COALESCE(p.promo_price, p.price)) * 100, 2)
    ELSE 0
  END AS margin_percent
FROM products p
LEFT JOIN recipes r ON r.product_id = p.id
LEFT JOIN recipe_items ri ON ri.recipe_id = r.id AND ri.is_optional = false
LEFT JOIN ingredients ing ON ing.id = ri.ingredient_id
WHERE p.deleted_at IS NULL
GROUP BY p.id, p.restaurant_id, p.name, p.category_id, p.price, p.promo_price;
