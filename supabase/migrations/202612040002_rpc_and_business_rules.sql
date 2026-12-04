-- ==============================================================================
-- AURELIA — Cocina & Experiencias
-- Migration 0002: Reglas de Negocio Atómicas, Concurrencia e Inventario
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- HELPERS DE SEGURIDAD Y CONTEXTO
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION get_auth_user_profile()
RETURNS TABLE (
  user_id uuid,
  restaurant_id uuid,
  branch_id uuid,
  role_code app_role,
  full_name text,
  email text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u.id, u.restaurant_id, u.branch_id, u.role_code, u.full_name, u.email
  FROM users u
  WHERE u.id = auth.uid() AND u.is_active = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION user_has_permission(p_permission text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM users u
    JOIN role_permissions rp ON rp.role_id = u.role_id
    JOIN permissions p ON p.id = rp.permission_id
    WHERE u.id = auth.uid()
      AND u.is_active = true
      AND (u.role_code = 'ADMIN' OR p.code = p_permission)
  );
$$;

-- ------------------------------------------------------------------------------
-- AUDITORÍA CENTRALIZADA
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION log_audit_event(
  p_restaurant_id uuid,
  p_branch_id uuid,
  p_action text,
  p_entity_type text,
  p_entity_id uuid,
  p_old_data jsonb DEFAULT NULL,
  p_new_data jsonb DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text;
BEGIN
  SELECT email INTO v_email FROM users WHERE id = auth.uid();
  INSERT INTO audit_logs (
    restaurant_id, branch_id, user_id, user_email, action, entity_type, entity_id, old_data, new_data
  ) VALUES (
    p_restaurant_id, p_branch_id, auth.uid(), v_email, p_action, p_entity_type, p_entity_id, p_old_data, p_new_data
  );
END;
$$;

-- ------------------------------------------------------------------------------
-- CÁLCULO DE STOCK DISPONIBLE DE PRODUCTOS SEGÚN RECETA (BOM)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION sync_product_availability_for_branch(p_branch_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prod record;
  v_can_make integer;
BEGIN
  FOR v_prod IN
    SELECT p.id, p.restaurant_id, p.name, p.auto_disable_on_zero_stock, p.is_available, r.id AS recipe_id
    FROM products p
    JOIN recipes r ON r.product_id = p.id
    WHERE p.deleted_at IS NULL
      AND p.is_active = true
      AND p.auto_disable_on_zero_stock = true
      AND (p.branch_id IS NULL OR p.branch_id = p_branch_id)
  LOOP
    SELECT COALESCE(
      MIN(FLOOR(GREATEST(inv.current_stock - inv.committed_stock, 0) / NULLIF(ri.quantity * ri.waste_factor, 0)))::integer,
      0
    )
    INTO v_can_make
    FROM recipe_items ri
    JOIN inventory inv ON inv.ingredient_id = ri.ingredient_id AND inv.branch_id = p_branch_id
    WHERE ri.recipe_id = v_prod.recipe_id AND ri.is_optional = false;

    IF v_can_make <= 0 AND v_prod.is_available = true THEN
      UPDATE products SET is_available = false, updated_at = now() WHERE id = v_prod.id;
      INSERT INTO notifications (restaurant_id, branch_id, target_role, type, severity, title, message, entity_type, entity_id)
      VALUES (
        v_prod.restaurant_id, p_branch_id, 'ADMIN', 'OUT_OF_STOCK', 'ERROR',
        'Producto agotado: ' || v_prod.name,
        v_prod.name || ' fue desactivado automáticamente por falta de ingredientes.',
        'product', v_prod.id
      );
    ELSIF v_can_make > 0 AND v_prod.is_available = false THEN
      UPDATE products SET is_available = true, updated_at = now() WHERE id = v_prod.id;
    END IF;
  END LOOP;
END;
$$;

-- ------------------------------------------------------------------------------
-- CONSUMO ATÓMICO DE INVENTARIO POR PEDIDO (CON BLOQUEO FOR UPDATE)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION consume_order_inventory(p_order_id uuid, p_actor_id uuid DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order orders%ROWTYPE;
  v_req record;
  v_inv inventory%ROWTYPE;
  v_ing ingredients%ROWTYPE;
  v_new_stock numeric(12,3);
BEGIN
  SELECT * INTO v_order FROM orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pedido no encontrado';
  END IF;

  IF v_order.inventory_consumed THEN
    RETURN;
  END IF;

  -- Agregar requerimientos por ingrediente (recetas base + modificadores con ingrediente)
  -- Ordenados por ingredient_id para evitar deadlocks en transacciones concurrentes
  FOR v_req IN
    WITH recipe_req AS (
      SELECT
        ri.ingredient_id,
        SUM(oi.quantity * ri.quantity * ri.waste_factor) AS total_qty
      FROM order_items oi
      JOIN recipes r ON r.product_id = oi.product_id
      JOIN recipe_items ri ON ri.recipe_id = r.id
      WHERE oi.order_id = p_order_id
        AND ri.is_optional = false
      GROUP BY ri.ingredient_id
    ),
    mod_req AS (
      SELECT
        mo.ingredient_id,
        SUM(oi.quantity * mo.ingredient_quantity) AS total_qty
      FROM order_items oi
      JOIN order_item_modifiers oim ON oim.order_item_id = oi.id
      JOIN modifier_options mo ON mo.id = oim.modifier_option_id
      WHERE oi.order_id = p_order_id
        AND mo.ingredient_id IS NOT NULL
        AND mo.ingredient_quantity > 0
      GROUP BY mo.ingredient_id
    ),
    combined AS (
      SELECT ingredient_id, SUM(total_qty) AS qty
      FROM (
        SELECT * FROM recipe_req
        UNION ALL
        SELECT * FROM mod_req
      ) t
      GROUP BY ingredient_id
    )
    SELECT c.ingredient_id, c.qty
    FROM combined c
    ORDER BY c.ingredient_id
  LOOP
    SELECT * INTO v_ing FROM ingredients WHERE id = v_req.ingredient_id;
    SELECT * INTO v_inv
    FROM inventory
    WHERE branch_id = v_order.branch_id AND ingredient_id = v_req.ingredient_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'No existe registro de inventario para el ingrediente %', v_ing.name;
    END IF;

    IF v_inv.current_stock < v_req.qty THEN
      RAISE EXCEPTION 'Stock insuficiente para % (disponible: %, requerido: %)', v_ing.name, v_inv.current_stock, v_req.qty;
    END IF;

    v_new_stock := v_inv.current_stock - v_req.qty;

    UPDATE inventory
    SET current_stock = v_new_stock, last_movement_at = now(), updated_at = now()
    WHERE id = v_inv.id;

    INSERT INTO inventory_movements (
      restaurant_id, branch_id, ingredient_id, movement_type,
      quantity, unit, stock_before, stock_after,
      unit_cost, total_cost, reason, reference_type, reference_id, order_id, user_id
    ) VALUES (
      v_order.restaurant_id, v_order.branch_id, v_req.ingredient_id, 'CONSUMPTION',
      -v_req.qty, v_ing.unit, v_inv.current_stock, v_new_stock,
      v_ing.unit_cost, ROUND(v_req.qty * v_ing.unit_cost, 2),
      'Consumo automático pedido #' || v_order.order_number,
      'order', v_order.id, v_order.id, p_actor_id
    );

    -- Alertas de stock bajo o agotado
    IF v_new_stock <= 0 THEN
      INSERT INTO notifications (restaurant_id, branch_id, target_role, type, severity, title, message, entity_type, entity_id)
      VALUES (
        v_order.restaurant_id, v_order.branch_id, 'ADMIN', 'OUT_OF_STOCK', 'ERROR',
        'Ingrediente agotado: ' || v_ing.name,
        v_ing.name || ' llegó a stock 0 tras el pedido #' || v_order.order_number,
        'ingredient', v_ing.id
      );
    ELSIF v_new_stock <= v_ing.min_stock THEN
      INSERT INTO notifications (restaurant_id, branch_id, target_role, type, severity, title, message, entity_type, entity_id)
      VALUES (
        v_order.restaurant_id, v_order.branch_id, 'ADMIN', 'LOW_STOCK', 'WARNING',
        'Stock bajo: ' || v_ing.name,
        v_ing.name || ' tiene ' || v_new_stock || ' ' || v_ing.unit || ' (mínimo: ' || v_ing.min_stock || ')',
        'ingredient', v_ing.id
      );
    END IF;
  END LOOP;

  UPDATE orders
  SET inventory_consumed = true, inventory_consumed_at = now(), updated_at = now()
  WHERE id = p_order_id;

  PERFORM sync_product_availability_for_branch(v_order.branch_id);
END;
$$;

-- ------------------------------------------------------------------------------
-- REVERSIÓN AUTOMÁTICA DE INVENTARIO AL CANCELAR PEDIDO
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION reverse_order_inventory(p_order_id uuid, p_actor_id uuid DEFAULT NULL, p_reason text DEFAULT 'Cancelación de pedido')
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order orders%ROWTYPE;
  v_mov record;
  v_inv inventory%ROWTYPE;
  v_new_stock numeric(12,3);
BEGIN
  SELECT * INTO v_order FROM orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND OR NOT v_order.inventory_consumed THEN
    RETURN;
  END IF;

  -- Evitar doble reversión
  IF EXISTS (
    SELECT 1 FROM inventory_movements
    WHERE order_id = p_order_id AND movement_type = 'REVERSAL'
  ) THEN
    RETURN;
  END IF;

  FOR v_mov IN
    SELECT * FROM inventory_movements
    WHERE order_id = p_order_id AND movement_type = 'CONSUMPTION'
    ORDER BY ingredient_id
  LOOP
    SELECT * INTO v_inv
    FROM inventory
    WHERE branch_id = v_order.branch_id AND ingredient_id = v_mov.ingredient_id
    FOR UPDATE;

    v_new_stock := v_inv.current_stock + ABS(v_mov.quantity);

    UPDATE inventory
    SET current_stock = v_new_stock, last_movement_at = now(), updated_at = now()
    WHERE id = v_inv.id;

    INSERT INTO inventory_movements (
      restaurant_id, branch_id, ingredient_id, movement_type,
      quantity, unit, stock_before, stock_after,
      unit_cost, total_cost, reason, reference_type, reference_id, order_id, user_id
    ) VALUES (
      v_order.restaurant_id, v_order.branch_id, v_mov.ingredient_id, 'REVERSAL',
      ABS(v_mov.quantity), v_mov.unit, v_inv.current_stock, v_new_stock,
      v_mov.unit_cost, v_mov.total_cost,
      'Reversión por cancelación pedido #' || v_order.order_number || ': ' || COALESCE(p_reason, ''),
      'order', v_order.id, v_order.id, p_actor_id
    );
  END LOOP;

  PERFORM sync_product_availability_for_branch(v_order.branch_id);
END;
$$;

-- ------------------------------------------------------------------------------
-- CREACIÓN ATÓMICA DE PEDIDO (EL BACKEND CALCULA PRECIOS, TOTALES Y TIEMPOS)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION create_order_atomic(
  p_restaurant_id uuid,
  p_branch_id uuid,
  p_table_id uuid,
  p_items jsonb,
  p_order_type order_type DEFAULT 'DINE_IN',
  p_notes text DEFAULT NULL,
  p_promo_code text DEFAULT NULL,
  p_customer_id uuid DEFAULT NULL
)
RETURNS orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rest restaurants%ROWTYPE;
  v_settings settings%ROWTYPE;
  v_order orders%ROWTYPE;
  v_item jsonb;
  v_prod products%ROWTYPE;
  v_variant product_variants%ROWTYPE;
  v_mod_opt record;
  v_mod_id uuid;
  v_qty integer;
  v_unit_price numeric(12,2);
  v_mods_total numeric(12,2);
  v_line_total numeric(12,2);
  v_unit_cost numeric(12,4);
  v_subtotal numeric(12,2) := 0;
  v_discount_total numeric(12,2) := 0;
  v_tax_total numeric(12,2) := 0;
  v_total numeric(12,2) := 0;
  v_coupon coupons%ROWTYPE;
  v_active_orders integer := 0;
  v_max_prod_prep integer := 10;
  v_est_minutes integer := 15;
  v_order_item_id uuid;
  v_initial_status order_status := 'PENDING';
BEGIN
  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'El pedido debe contener al menos un producto';
  END IF;

  SELECT * INTO v_rest FROM restaurants WHERE id = p_restaurant_id AND is_active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Restaurante no válido o inactivo';
  END IF;

  SELECT * INTO v_settings FROM settings WHERE branch_id = p_branch_id;

  IF p_table_id IS NOT NULL THEN
    PERFORM 1 FROM tables WHERE id = p_table_id AND branch_id = p_branch_id AND is_active = true;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Mesa no válida para esta sucursal';
    END IF;
  END IF;

  -- Calcular carga actual de cocina para tiempo estimado dinámico
  SELECT COUNT(*) INTO v_active_orders
  FROM orders
  WHERE branch_id = p_branch_id AND status IN ('PENDING', 'CONFIRMED', 'PREPARING');

  INSERT INTO orders (
    restaurant_id, branch_id, table_id, customer_id, order_type, status, notes, promo_code, created_by
  ) VALUES (
    p_restaurant_id, p_branch_id, p_table_id, p_customer_id, p_order_type, 'PENDING', p_notes, p_promo_code, auth.uid()
  )
  RETURNING * INTO v_order;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := COALESCE((v_item->>'quantity')::integer, 1);
    IF v_qty <= 0 THEN
      RAISE EXCEPTION 'La cantidad debe ser mayor a cero';
    END IF;

    SELECT * INTO v_prod
    FROM products
    WHERE id = (v_item->>'product_id')::uuid
      AND restaurant_id = p_restaurant_id
      AND deleted_at IS NULL
      AND is_active = true;

    IF NOT FOUND OR NOT v_prod.is_available THEN
      RAISE EXCEPTION 'Producto no disponible: %', COALESCE(v_prod.name, v_item->>'product_id');
    END IF;

    v_max_prod_prep := GREATEST(v_max_prod_prep, v_prod.prep_time_minutes);
    v_unit_price := COALESCE(v_prod.promo_price, v_prod.price);

    v_variant := NULL;
    IF v_item->>'variant_id' IS NOT NULL AND v_item->>'variant_id' <> '' THEN
      SELECT * INTO v_variant
      FROM product_variants
      WHERE id = (v_item->>'variant_id')::uuid AND product_id = v_prod.id AND is_active = true;
      IF FOUND THEN
        v_unit_price := v_unit_price + v_variant.price_delta;
      END IF;
    END IF;

    -- Calcular costo unitario real desde la receta (BOM)
    SELECT COALESCE(SUM(ri.quantity * ri.waste_factor * ing.unit_cost), 0)
    INTO v_unit_cost
    FROM recipes r
    JOIN recipe_items ri ON ri.recipe_id = r.id
    JOIN ingredients ing ON ing.id = ri.ingredient_id
    WHERE r.product_id = v_prod.id;

    -- Modificadores
    v_mods_total := 0;
    IF v_item ? 'modifier_option_ids' AND jsonb_typeof(v_item->'modifier_option_ids') = 'array' THEN
      SELECT COALESCE(SUM(mo.price_delta), 0)
      INTO v_mods_total
      FROM modifier_options mo
      WHERE mo.id IN (
        SELECT (elem::text)::uuid FROM jsonb_array_elements_text(v_item->'modifier_option_ids') elem
      ) AND mo.is_active = true;
    END IF;

    v_line_total := ROUND((v_unit_price + v_mods_total) * v_qty, 2);
    v_subtotal := v_subtotal + v_line_total;

    INSERT INTO order_items (
      order_id, product_id, product_name, variant_id, variant_name,
      quantity, unit_price, modifiers_total, line_total, unit_cost, notes
    ) VALUES (
      v_order.id, v_prod.id, v_prod.name, v_variant.id, v_variant.name,
      v_qty, v_unit_price, v_mods_total, v_line_total, v_unit_cost, v_item->>'notes'
    )
    RETURNING id INTO v_order_item_id;

    IF v_item ? 'modifier_option_ids' AND jsonb_typeof(v_item->'modifier_option_ids') = 'array' THEN
      FOR v_mod_id IN
        SELECT (elem::text)::uuid FROM jsonb_array_elements_text(v_item->'modifier_option_ids') elem
      LOOP
        SELECT mo.*, m.name AS modifier_name, m.id AS parent_modifier_id
        INTO v_mod_opt
        FROM modifier_options mo
        JOIN modifiers m ON m.id = mo.modifier_id
        WHERE mo.id = v_mod_id AND mo.is_active = true;

        IF FOUND THEN
          INSERT INTO order_item_modifiers (
            order_item_id, modifier_id, modifier_option_id, modifier_name, option_name, price_delta
          ) VALUES (
            v_order_item_id, v_mod_opt.parent_modifier_id, v_mod_opt.id, v_mod_opt.modifier_name, v_mod_opt.name, v_mod_opt.price_delta
          );
        END IF;
      END LOOP;
    END IF;
  END LOOP;

  -- Validar cupón promocional en backend si se envió
  IF p_promo_code IS NOT NULL AND trim(p_promo_code) <> '' THEN
    SELECT * INTO v_coupon
    FROM coupons
    WHERE restaurant_id = p_restaurant_id
      AND UPPER(code) = UPPER(trim(p_promo_code))
      AND is_active = true
      AND (expires_at IS NULL OR expires_at > now())
      AND (max_uses IS NULL OR uses_count < max_uses)
      AND v_subtotal >= min_order_amount
    FOR UPDATE;

    IF FOUND THEN
      IF v_coupon.discount_type = 'PERCENTAGE' THEN
        v_discount_total := ROUND(v_subtotal * (v_coupon.discount_value / 100.0), 2);
      ELSE
        v_discount_total := LEAST(v_subtotal, v_coupon.discount_value);
      END IF;
      UPDATE coupons SET uses_count = uses_count + 1 WHERE id = v_coupon.id;
    END IF;
  END IF;

  IF COALESCE(v_settings.tax_included_in_prices, true) THEN
    v_tax_total := ROUND((v_subtotal - v_discount_total) * (v_rest.tax_rate / (1 + v_rest.tax_rate)), 2);
    v_total := GREATEST(v_subtotal - v_discount_total, 0);
  ELSE
    v_tax_total := ROUND((v_subtotal - v_discount_total) * v_rest.tax_rate, 2);
    v_total := GREATEST(v_subtotal - v_discount_total + v_tax_total, 0);
  END IF;

  -- Tiempo estimado dinámico basado en carga de cocina
  v_est_minutes := v_max_prod_prep + LEAST(25, FLOOR(v_active_orders * 2.5)::integer);

  IF COALESCE(v_settings.auto_accept_orders, false) THEN
    v_initial_status := 'CONFIRMED';
  END IF;

  UPDATE orders
  SET
    status = v_initial_status,
    subtotal = v_subtotal,
    discount_total = v_discount_total,
    tax_total = v_tax_total,
    total = v_total,
    estimated_prep_minutes = v_est_minutes,
    estimated_ready_at = now() + make_interval(mins => v_est_minutes),
    confirmed_at = CASE WHEN v_initial_status = 'CONFIRMED' THEN now() ELSE NULL END,
    updated_at = now()
  WHERE id = v_order.id
  RETURNING * INTO v_order;

  IF p_table_id IS NOT NULL THEN
    UPDATE tables SET status = 'ORDERING', updated_at = now() WHERE id = p_table_id;
  END IF;

  -- Si auto_accept_orders y trigger = ON_CONFIRM, descontar atómicamente aquí
  IF v_initial_status = 'CONFIRMED' AND COALESCE(v_settings.inventory_consumption_trigger, 'ON_CONFIRM') = 'ON_CONFIRM' THEN
    PERFORM consume_order_inventory(v_order.id, auth.uid());
    SELECT * INTO v_order FROM orders WHERE id = v_order.id;
  END IF;

  RETURN v_order;
END;
$$;

-- ------------------------------------------------------------------------------
-- TRANSICIÓN DE ESTADO DE PEDIDO CON REGLAS Y CONSUMO / REVERSIÓN
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION transition_order_status(
  p_order_id uuid,
  p_next_status order_status,
  p_cancel_reason text DEFAULT NULL
)
RETURNS orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order orders%ROWTYPE;
  v_settings settings%ROWTYPE;
  v_trigger inventory_consumption_trigger;
  v_profile record;
BEGIN
  SELECT * INTO v_profile FROM get_auth_user_profile();
  IF v_profile.user_id IS NULL THEN
    RAISE EXCEPTION 'Usuario no autenticado o sin perfil activo';
  END IF;

  SELECT * INTO v_order FROM orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pedido no encontrado';
  END IF;

  IF v_order.restaurant_id <> v_profile.restaurant_id THEN
    RAISE EXCEPTION 'Acceso denegado a pedido de otro restaurante';
  END IF;

  -- Validar permisos por rol
  IF p_next_status = 'CANCELLED' AND v_profile.role_code NOT IN ('ADMIN', 'MANAGER', 'CASHIER', 'WAITER') THEN
    RAISE EXCEPTION 'Tu rol no tiene permiso para cancelar pedidos';
  END IF;

  -- Validar máquina de estados
  IF v_order.status = 'CANCELLED' OR v_order.status = 'COMPLETED' THEN
    RAISE EXCEPTION 'El pedido ya se encuentra en estado terminal (%)', v_order.status;
  END IF;

  SELECT * INTO v_settings FROM settings WHERE branch_id = v_order.branch_id;
  v_trigger := COALESCE(v_settings.inventory_consumption_trigger, 'ON_CONFIRM');

  IF p_next_status = 'CONFIRMED' THEN
    IF v_trigger = 'ON_CONFIRM' THEN
      PERFORM consume_order_inventory(p_order_id, v_profile.user_id);
    END IF;
    UPDATE orders SET status = 'CONFIRMED', confirmed_at = COALESCE(confirmed_at, now()), updated_at = now() WHERE id = p_order_id;
    IF v_order.table_id IS NOT NULL THEN
      UPDATE tables SET status = 'OCCUPIED', updated_at = now() WHERE id = v_order.table_id;
    END IF;

  ELSIF p_next_status = 'PREPARING' THEN
    IF v_trigger IN ('ON_CONFIRM', 'ON_PREPARING') THEN
      PERFORM consume_order_inventory(p_order_id, v_profile.user_id);
    END IF;
    UPDATE orders SET status = 'PREPARING', confirmed_at = COALESCE(confirmed_at, now()), preparing_at = COALESCE(preparing_at, now()), updated_at = now() WHERE id = p_order_id;
    IF v_order.table_id IS NOT NULL THEN
      UPDATE tables SET status = 'PREPARING', updated_at = now() WHERE id = v_order.table_id;
    END IF;

  ELSIF p_next_status = 'READY' THEN
    UPDATE orders SET status = 'READY', ready_at = COALESCE(ready_at, now()), updated_at = now() WHERE id = p_order_id;

  ELSIF p_next_status = 'SERVED' THEN
    IF v_trigger = 'ON_SERVED' THEN
      PERFORM consume_order_inventory(p_order_id, v_profile.user_id);
    END IF;
    UPDATE orders SET status = 'SERVED', served_at = COALESCE(served_at, now()), updated_at = now() WHERE id = p_order_id;

  ELSIF p_next_status = 'COMPLETED' THEN
    UPDATE orders SET status = 'COMPLETED', completed_at = COALESCE(completed_at, now()), updated_at = now() WHERE id = p_order_id;
    IF v_order.table_id IS NOT NULL THEN
      UPDATE tables SET status = 'AVAILABLE', updated_at = now() WHERE id = v_order.table_id;
    END IF;

  ELSIF p_next_status = 'CANCELLED' THEN
    PERFORM reverse_order_inventory(p_order_id, v_profile.user_id, p_cancel_reason);
    UPDATE orders
    SET status = 'CANCELLED', cancelled_at = now(), cancel_reason = p_cancel_reason, updated_at = now()
    WHERE id = p_order_id;

    PERFORM log_audit_event(
      v_order.restaurant_id, v_order.branch_id, 'CANCEL_ORDER', 'order', v_order.id,
      jsonb_build_object('status', v_order.status),
      jsonb_build_object('status', 'CANCELLED', 'reason', p_cancel_reason)
    );
  END IF;

  SELECT * INTO v_order FROM orders WHERE id = p_order_id;
  RETURN v_order;
END;
$$;

-- ------------------------------------------------------------------------------
-- RECEPCIÓN ATÓMICA DE ORDEN DE COMPRA
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION receive_purchase_order(p_purchase_order_id uuid)
RETURNS purchase_orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_po purchase_orders%ROWTYPE;
  v_item record;
  v_inv inventory%ROWTYPE;
  v_ing ingredients%ROWTYPE;
  v_profile record;
  v_new_stock numeric(12,3);
BEGIN
  SELECT * INTO v_profile FROM get_auth_user_profile();
  IF v_profile.user_id IS NULL OR v_profile.role_code NOT IN ('ADMIN', 'MANAGER') THEN
    RAISE EXCEPTION 'No tienes permiso para recibir órdenes de compra';
  END IF;

  SELECT * INTO v_po FROM purchase_orders WHERE id = p_purchase_order_id FOR UPDATE;
  IF NOT FOUND OR v_po.restaurant_id <> v_profile.restaurant_id THEN
    RAISE EXCEPTION 'Orden de compra no encontrada';
  END IF;

  IF v_po.status IN ('RECEIVED', 'CANCELLED') THEN
    RAISE EXCEPTION 'La orden de compra ya está en estado %', v_po.status;
  END IF;

  FOR v_item IN
    SELECT * FROM purchase_order_items WHERE purchase_order_id = p_purchase_order_id ORDER BY ingredient_id
  LOOP
    SELECT * INTO v_ing FROM ingredients WHERE id = v_item.ingredient_id FOR UPDATE;
    SELECT * INTO v_inv FROM inventory WHERE branch_id = v_po.branch_id AND ingredient_id = v_item.ingredient_id FOR UPDATE;

    IF NOT FOUND THEN
      INSERT INTO inventory (restaurant_id, branch_id, ingredient_id, current_stock, committed_stock)
      VALUES (v_po.restaurant_id, v_po.branch_id, v_item.ingredient_id, 0, 0)
      RETURNING * INTO v_inv;
    END IF;

    v_new_stock := v_inv.current_stock + v_item.quantity_ordered;

    UPDATE inventory
    SET current_stock = v_new_stock, last_movement_at = now(), updated_at = now()
    WHERE id = v_inv.id;

    UPDATE ingredients
    SET unit_cost = v_item.unit_cost, updated_at = now()
    WHERE id = v_item.ingredient_id;

    UPDATE purchase_order_items
    SET quantity_received = v_item.quantity_ordered
    WHERE id = v_item.id;

    INSERT INTO inventory_movements (
      restaurant_id, branch_id, ingredient_id, movement_type,
      quantity, unit, stock_before, stock_after,
      unit_cost, total_cost, reason, reference_type, reference_id, user_id
    ) VALUES (
      v_po.restaurant_id, v_po.branch_id, v_item.ingredient_id, 'PURCHASE',
      v_item.quantity_ordered, v_item.unit, v_inv.current_stock, v_new_stock,
      v_item.unit_cost, v_item.total_cost,
      'Recepción orden de compra ' || v_po.order_number,
      'purchase_order', v_po.id, v_profile.user_id
    );
  END LOOP;

  UPDATE purchase_orders
  SET status = 'RECEIVED', received_at = now(), received_by = v_profile.user_id
  WHERE id = p_purchase_order_id
  RETURNING * INTO v_po;

  PERFORM sync_product_availability_for_branch(v_po.branch_id);
  PERFORM log_audit_event(v_po.restaurant_id, v_po.branch_id, 'RECEIVE_PURCHASE', 'purchase_order', v_po.id, NULL, jsonb_build_object('order_number', v_po.order_number, 'total', v_po.total));

  RETURN v_po;
END;
$$;

-- ------------------------------------------------------------------------------
-- REGISTRO ATÓMICO DE MERMA / DESPERDICIO
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION record_waste_atomic(
  p_branch_id uuid,
  p_ingredient_id uuid,
  p_quantity numeric,
  p_reason waste_reason,
  p_notes text DEFAULT NULL
)
RETURNS waste_records
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile record;
  v_ing ingredients%ROWTYPE;
  v_inv inventory%ROWTYPE;
  v_waste waste_records%ROWTYPE;
  v_impact numeric(12,2);
  v_new_stock numeric(12,3);
BEGIN
  SELECT * INTO v_profile FROM get_auth_user_profile();
  IF v_profile.user_id IS NULL OR v_profile.role_code NOT IN ('ADMIN', 'MANAGER', 'KITCHEN') THEN
    RAISE EXCEPTION 'No tienes permiso para registrar mermas';
  END IF;

  IF p_quantity <= 0 THEN
    RAISE EXCEPTION 'La cantidad de merma debe ser mayor a cero';
  END IF;

  SELECT * INTO v_ing FROM ingredients WHERE id = p_ingredient_id AND restaurant_id = v_profile.restaurant_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ingrediente no encontrado';
  END IF;

  SELECT * INTO v_inv FROM inventory WHERE branch_id = p_branch_id AND ingredient_id = p_ingredient_id FOR UPDATE;
  IF NOT FOUND OR v_inv.current_stock < p_quantity THEN
    RAISE EXCEPTION 'Stock insuficiente para registrar merma de %', v_ing.name;
  END IF;

  v_new_stock := v_inv.current_stock - p_quantity;
  v_impact := ROUND(p_quantity * v_ing.unit_cost, 2);

  UPDATE inventory SET current_stock = v_new_stock, last_movement_at = now(), updated_at = now() WHERE id = v_inv.id;

  INSERT INTO waste_records (
    restaurant_id, branch_id, ingredient_id, quantity, unit, reason, economic_impact, notes, user_id
  ) VALUES (
    v_profile.restaurant_id, p_branch_id, p_ingredient_id, p_quantity, v_ing.unit, p_reason, v_impact, p_notes, v_profile.user_id
  )
  RETURNING * INTO v_waste;

  INSERT INTO inventory_movements (
    restaurant_id, branch_id, ingredient_id, movement_type,
    quantity, unit, stock_before, stock_after,
    unit_cost, total_cost, reason, reference_type, reference_id, user_id
  ) VALUES (
    v_profile.restaurant_id, p_branch_id, p_ingredient_id, 'WASTE',
    -p_quantity, v_ing.unit, v_inv.current_stock, v_new_stock,
    v_ing.unit_cost, v_impact,
    'Merma (' || p_reason::text || '): ' || COALESCE(p_notes, ''),
    'waste_record', v_waste.id, v_profile.user_id
  );

  PERFORM sync_product_availability_for_branch(p_branch_id);
  RETURN v_waste;
END;
$$;

-- ------------------------------------------------------------------------------
-- AJUSTE ATÓMICO DE INVENTARIO
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION adjust_inventory_atomic(
  p_branch_id uuid,
  p_ingredient_id uuid,
  p_new_stock numeric,
  p_reason text
)
RETURNS inventory
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile record;
  v_ing ingredients%ROWTYPE;
  v_inv inventory%ROWTYPE;
  v_delta numeric(12,3);
BEGIN
  SELECT * INTO v_profile FROM get_auth_user_profile();
  IF v_profile.user_id IS NULL OR v_profile.role_code NOT IN ('ADMIN', 'MANAGER') THEN
    RAISE EXCEPTION 'No tienes permiso para ajustar inventario';
  END IF;

  IF p_new_stock < 0 THEN
    RAISE EXCEPTION 'El stock no puede ser negativo';
  END IF;

  SELECT * INTO v_ing FROM ingredients WHERE id = p_ingredient_id AND restaurant_id = v_profile.restaurant_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ingrediente no encontrado';
  END IF;

  SELECT * INTO v_inv FROM inventory WHERE branch_id = p_branch_id AND ingredient_id = p_ingredient_id FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO inventory (restaurant_id, branch_id, ingredient_id, current_stock, committed_stock)
    VALUES (v_profile.restaurant_id, p_branch_id, p_ingredient_id, 0, 0)
    RETURNING * INTO v_inv;
  END IF;

  v_delta := p_new_stock - v_inv.current_stock;

  UPDATE inventory
  SET current_stock = p_new_stock, last_movement_at = now(), updated_at = now()
  WHERE id = v_inv.id
  RETURNING * INTO v_inv;

  INSERT INTO inventory_movements (
    restaurant_id, branch_id, ingredient_id, movement_type,
    quantity, unit, stock_before, stock_after,
    unit_cost, total_cost, reason, reference_type, reference_id, user_id
  ) VALUES (
    v_profile.restaurant_id, p_branch_id, p_ingredient_id, 'ADJUSTMENT',
    v_delta, v_ing.unit, v_inv.current_stock - v_delta, p_new_stock,
    v_ing.unit_cost, ROUND(ABS(v_delta) * v_ing.unit_cost, 2),
    COALESCE(p_reason, 'Ajuste manual de inventario'),
    'inventory', v_inv.id, v_profile.user_id
  );

  PERFORM sync_product_availability_for_branch(p_branch_id);
  PERFORM log_audit_event(v_profile.restaurant_id, p_branch_id, 'ADJUST_INVENTORY', 'ingredient', p_ingredient_id, jsonb_build_object('stock', v_inv.current_stock - v_delta), jsonb_build_object('stock', p_new_stock, 'reason', p_reason));

  RETURN v_inv;
END;
$$;

-- ------------------------------------------------------------------------------
-- SOFT DELETE SEGURO PARA INGREDIENTES
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION soft_delete_ingredient(p_ingredient_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile record;
  v_ing ingredients%ROWTYPE;
BEGIN
  SELECT * INTO v_profile FROM get_auth_user_profile();
  IF v_profile.user_id IS NULL OR v_profile.role_code NOT IN ('ADMIN', 'MANAGER') THEN
    RAISE EXCEPTION 'Sin permisos para eliminar ingredientes';
  END IF;

  SELECT * INTO v_ing FROM ingredients WHERE id = p_ingredient_id AND restaurant_id = v_profile.restaurant_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ingrediente no encontrado';
  END IF;

  UPDATE ingredients SET is_active = false, deleted_at = now(), updated_at = now() WHERE id = p_ingredient_id;
  PERFORM log_audit_event(v_profile.restaurant_id, v_ing.branch_id, 'SOFT_DELETE_INGREDIENT', 'ingredient', p_ingredient_id, jsonb_build_object('name', v_ing.name), NULL);
END;
$$;

-- ------------------------------------------------------------------------------
-- SOLICITUDES DE MESERO Y REGISTRO DE PAGOS
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION create_staff_request_public(
  p_restaurant_id uuid,
  p_branch_id uuid,
  p_table_id uuid,
  p_request_type staff_request_type,
  p_message text DEFAULT NULL,
  p_order_id uuid DEFAULT NULL
)
RETURNS staff_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_table tables%ROWTYPE;
  v_req staff_requests%ROWTYPE;
  v_title text;
BEGIN
  SELECT * INTO v_table FROM tables WHERE id = p_table_id AND branch_id = p_branch_id AND restaurant_id = p_restaurant_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Mesa no encontrada';
  END IF;

  INSERT INTO staff_requests (
    restaurant_id, branch_id, table_id, order_id, request_type, message, status
  ) VALUES (
    p_restaurant_id, p_branch_id, p_table_id, p_order_id, p_request_type, p_message, 'PENDING'
  )
  RETURNING * INTO v_req;

  IF p_request_type = 'BILL' THEN
    UPDATE tables SET status = 'WAITING_PAYMENT', updated_at = now() WHERE id = p_table_id;
    v_title := v_table.name || ' solicita la cuenta';
  ELSE
    v_title := v_table.name || ' solicita atención (' || p_request_type::text || ')';
  END IF;

  INSERT INTO notifications (restaurant_id, branch_id, target_role, type, severity, title, message, entity_type, entity_id)
  VALUES (
    p_restaurant_id, p_branch_id, 'WAITER',
    CASE WHEN p_request_type = 'BILL' THEN 'BILL_REQUESTED' ELSE 'WAITER_CALLED' END,
    CASE WHEN p_request_type = 'BILL' THEN 'WARNING' ELSE 'INFO' END,
    v_title, COALESCE(p_message, v_title), 'staff_request', v_req.id
  );

  RETURN v_req;
END;
$$;

CREATE OR REPLACE FUNCTION register_payment_atomic(
  p_order_id uuid,
  p_amount numeric,
  p_tip_amount numeric,
  p_method payment_method,
  p_reference text DEFAULT NULL
)
RETURNS payments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile record;
  v_order orders%ROWTYPE;
  v_pay payments%ROWTYPE;
  v_loyalty loyalty_accounts%ROWTYPE;
  v_points integer;
BEGIN
  SELECT * INTO v_profile FROM get_auth_user_profile();
  IF v_profile.user_id IS NULL OR v_profile.role_code NOT IN ('ADMIN', 'MANAGER', 'CASHIER') THEN
    RAISE EXCEPTION 'No tienes permiso para procesar cobros';
  END IF;

  SELECT * INTO v_order FROM orders WHERE id = p_order_id AND restaurant_id = v_profile.restaurant_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pedido no encontrado';
  END IF;

  INSERT INTO payments (
    restaurant_id, branch_id, order_id, amount, tip_amount, method, status, reference, processed_by, paid_at
  ) VALUES (
    v_order.restaurant_id, v_order.branch_id, v_order.id, p_amount, COALESCE(p_tip_amount, 0), p_method, 'PAID', p_reference, v_profile.user_id, now()
  )
  RETURNING * INTO v_pay;

  UPDATE orders
  SET tip_total = COALESCE(tip_total, 0) + COALESCE(p_tip_amount, 0),
      status = 'COMPLETED',
      completed_at = COALESCE(completed_at, now()),
      updated_at = now()
  WHERE id = v_order.id;

  IF v_order.table_id IS NOT NULL THEN
    UPDATE tables SET status = 'AVAILABLE', updated_at = now() WHERE id = v_order.table_id;
  END IF;

  UPDATE staff_requests
  SET status = 'RESOLVED', resolved_by = v_profile.user_id, resolved_at = now()
  WHERE table_id = v_order.table_id AND request_type = 'BILL' AND status <> 'RESOLVED';

  -- Puntos de fidelización si hay cliente vinculado (1 punto cada 1000 unidades monetarias)
  IF v_order.customer_id IS NOT NULL THEN
    v_points := GREATEST(1, FLOOR(p_amount / 1000)::integer);
    SELECT * INTO v_loyalty FROM loyalty_accounts WHERE customer_id = v_order.customer_id FOR UPDATE;
    IF FOUND THEN
      UPDATE loyalty_accounts
      SET points_balance = points_balance + v_points,
          lifetime_points = lifetime_points + v_points,
          tier = CASE
            WHEN lifetime_points + v_points >= 2000 THEN 'AURELIA_BLACK'
            WHEN lifetime_points + v_points >= 800 THEN 'GOLD'
            WHEN lifetime_points + v_points >= 300 THEN 'SILVER'
            ELSE 'BRONZE'
          END,
          updated_at = now()
      WHERE id = v_loyalty.id;

      INSERT INTO loyalty_transactions (loyalty_account_id, order_id, points_delta, reason)
      VALUES (v_loyalty.id, v_order.id, v_points, 'Compra pedido #' || v_order.order_number);
    END IF;
  END IF;

  PERFORM log_audit_event(v_order.restaurant_id, v_order.branch_id, 'REGISTER_PAYMENT', 'payment', v_pay.id, NULL, jsonb_build_object('order_id', v_order.id, 'amount', p_amount, 'method', p_method));
  RETURN v_pay;
END;
$$;
