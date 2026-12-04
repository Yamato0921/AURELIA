-- ==============================================================================
-- AURELIA — Cocina & Experiencias
-- Seed Inicial Realista (Demo Comercial Completa)
-- ==============================================================================

DO $$
DECLARE
  v_rest_id uuid := '11111111-1111-4111-8111-111111111111';
  v_branch_id uuid := '22222222-2222-4222-8222-222222222222';
  v_sup_carnes uuid := '33333333-3333-4333-8333-333333333301';
  v_sup_lacteos uuid := '33333333-3333-4333-8333-333333333302';
  v_sup_fruver uuid := '33333333-3333-4333-8333-333333333303';
  v_sup_bebidas uuid := '33333333-3333-4333-8333-333333333304';

  v_cat_burgers uuid := '44444444-4444-4444-8444-444444444401';
  v_cat_pizzas uuid := '44444444-4444-4444-8444-444444444402';
  v_cat_entradas uuid := '44444444-4444-4444-8444-444444444403';
  v_cat_acomp uuid := '44444444-4444-4444-8444-444444444404';
  v_cat_bebidas uuid := '44444444-4444-4444-8444-444444444405';
  v_cat_postres uuid := '44444444-4444-4444-8444-444444444406';
  v_cat_combos uuid := '44444444-4444-4444-8444-444444444407';

  v_ing_carne uuid := '55555555-5555-4555-8555-555555555501';
  v_ing_pan uuid := '55555555-5555-4555-8555-555555555502';
  v_ing_queso uuid := '55555555-5555-4555-8555-555555555503';
  v_ing_tocineta uuid := '55555555-5555-4555-8555-555555555504';
  v_ing_lechuga uuid := '55555555-5555-4555-8555-555555555505';
  v_ing_tomate uuid := '55555555-5555-4555-8555-555555555506';
  v_ing_salsa_aur uuid := '55555555-5555-4555-8555-555555555507';
  v_ing_masa_pizza uuid := '55555555-5555-4555-8555-555555555508';
  v_ing_mozzarella uuid := '55555555-5555-4555-8555-555555555509';
  v_ing_pomodoro uuid := '55555555-5555-4555-8555-555555555510';
  v_ing_papa uuid := '55555555-5555-4555-8555-555555555511';
  v_ing_aceite uuid := '55555555-5555-4555-8555-555555555512';
  v_ing_limon uuid := '55555555-5555-4555-8555-555555555513';
  v_ing_hierbabuena uuid := '55555555-5555-4555-8555-555555555514';
  v_ing_chocolate uuid := '55555555-5555-4555-8555-555555555515';
  v_ing_crema uuid := '55555555-5555-4555-8555-555555555516';

  v_prod_burger uuid := '66666666-6666-4666-8666-666666666601';
  v_prod_trufa uuid := '66666666-6666-4666-8666-666666666602';
  v_prod_pizza uuid := '66666666-6666-4666-8666-666666666603';
  v_prod_burrata uuid := '66666666-6666-4666-8666-666666666604';
  v_prod_papas uuid := '66666666-6666-4666-8666-666666666605';
  v_prod_limonada uuid := '66666666-6666-4666-8666-666666666606';
  v_prod_volcan uuid := '66666666-6666-4666-8666-666666666607';
  v_prod_combo uuid := '66666666-6666-4666-8666-666666666608';

  v_mod_extras uuid := '77777777-7777-4777-8777-777777777701';
  v_mod_coccion uuid := '77777777-7777-4777-8777-777777777702';
  v_mod_sin uuid := '77777777-7777-4777-8777-777777777703';
  v_mod_salsa uuid := '77777777-7777-4777-8777-777777777704';

  v_rec_id uuid;
  v_table_id uuid;
  v_i integer;
BEGIN
  -- 1. Restaurante y Sucursal Principal
  INSERT INTO restaurants (id, name, subtitle, slug, currency, tax_rate, default_tip_rate, phone, email, address, schedule_json)
  VALUES (
    v_rest_id, 'AURELIA', 'Cocina & Experiencias', 'aurelia', 'COP', 0.08, 0.10,
    '+57 310 555 0192', 'reservas@aurelia.co', 'Calle 85 # 12-40, Zona T',
    '{"lun-jue": "12:00 - 23:00", "vie-sab": "12:00 - 01:00", "dom": "12:00 - 22:00"}'::jsonb
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO branches (id, restaurant_id, name, code, address, phone, email, kitchen_stations, is_main)
  VALUES (
    v_branch_id, v_rest_id, 'AURELIA Sede Principal', 'PRINCIPAL',
    'Calle 85 # 12-40, Zona T', '+57 310 555 0192', 'zonat@aurelia.co', 4, true
  )
  ON CONFLICT (id) DO NOTHING;

  -- 2. Roles y Permisos Base
  INSERT INTO roles (code, name, description) VALUES
    ('ADMIN', 'Administrador', 'Control total del restaurante, sucursales, finanzas y seguridad'),
    ('MANAGER', 'Gerente', 'Gestión operativa de ventas, inventario, compras, productos y reportes'),
    ('CASHIER', 'Caja', 'Cobros, cuentas, cierre y facturación'),
    ('WAITER', 'Mesero', 'Atención de mesas, pedidos, entregas y solicitudes'),
    ('KITCHEN', 'Cocina (KDS)', 'Visualización y preparación de comandas en tiempo real')
  ON CONFLICT (code) DO NOTHING;

  INSERT INTO permissions (code, module, description) VALUES
    ('orders.read', 'orders', 'Ver pedidos'),
    ('orders.write', 'orders', 'Crear y actualizar estado de pedidos'),
    ('orders.cancel', 'orders', 'Cancelar pedidos'),
    ('products.read', 'products', 'Ver productos'),
    ('products.write', 'products', 'Editar productos y precios'),
    ('inventory.read', 'inventory', 'Ver inventario y movimientos'),
    ('inventory.write', 'inventory', 'Ajustar inventario y registrar mermas'),
    ('purchases.write', 'purchases', 'Crear y recibir compras'),
    ('payments.write', 'payments', 'Registrar cobros'),
    ('reports.read', 'reports', 'Ver analítica, utilidades y reportes'),
    ('users.manage', 'users', 'Administrar usuarios y permisos'),
    ('settings.manage', 'settings', 'Configuración general del restaurante')
  ON CONFLICT (code) DO NOTHING;

  INSERT INTO settings (restaurant_id, branch_id, inventory_consumption_trigger, kitchen_capacity_orders, base_prep_minutes)
  VALUES (v_rest_id, v_branch_id, 'ON_CONFIRM', 10, 12)
  ON CONFLICT (branch_id) DO NOTHING;

  INSERT INTO wifi_settings (restaurant_id, branch_id, network_name, password, security_type, is_visible_to_clients)
  VALUES (v_rest_id, v_branch_id, 'AURELIA_Invitados_5G', 'Aurelia2026*', 'WPA2', true)
  ON CONFLICT (branch_id) DO NOTHING;

  -- 3. 20 Mesas y sus QR únicos
  FOR v_i IN 1..20 LOOP
    INSERT INTO tables (restaurant_id, branch_id, number, name, zone, capacity, status)
    VALUES (
      v_rest_id, v_branch_id, v_i,
      'Mesa ' || v_i,
      CASE
        WHEN v_i <= 8 THEN 'Salón Principal'
        WHEN v_i <= 14 THEN 'Terraza Jardín'
        ELSE 'Barra & Lounge'
      END,
      CASE WHEN v_i IN (4, 8, 12, 16) THEN 6 ELSE 4 END,
      'AVAILABLE'
    )
    ON CONFLICT (branch_id, number) DO NOTHING
    RETURNING id INTO v_table_id;

    IF v_table_id IS NOT NULL THEN
      INSERT INTO table_qr_codes (restaurant_id, branch_id, table_id, token, is_general_menu)
      VALUES (v_rest_id, v_branch_id, v_table_id, 'aurelia-t' || v_i, false)
      ON CONFLICT (token) DO NOTHING;
    END IF;
  END LOOP;

  -- QR General del Menú
  INSERT INTO table_qr_codes (restaurant_id, branch_id, table_id, token, is_general_menu)
  VALUES (v_rest_id, v_branch_id, NULL, 'aurelia-menu-general', true)
  ON CONFLICT (token) DO NOTHING;

  -- 4. Proveedores
  INSERT INTO suppliers (id, restaurant_id, name, tax_id, phone, email, address, supplied_categories) VALUES
    (v_sup_carnes, v_rest_id, 'Frigorífico Selecto Angus', '900.412.881-2', '+57 315 200 1100', 'pedidos@frigoangus.co', 'Zona Industrial Montevideo', ARRAY['Proteínas']),
    (v_sup_lacteos, v_rest_id, 'Quesería Artesanal del Valle', '900.819.332-1', '+57 312 440 8877', 'ventas@queseriavalle.co', 'Km 8 Vía La Calera', ARRAY['Lácteos', 'Panadería']),
    (v_sup_fruver, v_rest_id, 'Huerta Orgánica Sabana', '901.102.554-9', '+57 318 775 2390', 'contacto@huertasabana.co', 'Chía, Cundinamarca', ARRAY['Vegetales', 'Hierbas']),
    (v_sup_bebidas, v_rest_id, 'Distribuidora Gourmet & Bar', '900.665.120-5', '+57 300 912 4500', 'comercial@gourmetbar.co', 'Calle 63 # 24-15', ARRAY['Salsas', 'Repostería', 'Abarrotes'])
  ON CONFLICT (id) DO NOTHING;

  -- 5. Ingredientes + Stock Inicial
  INSERT INTO ingredients (id, restaurant_id, branch_id, name, sku, category, unit, unit_cost, min_stock, max_stock, default_supplier_id) VALUES
    (v_ing_carne, v_rest_id, v_branch_id, 'Carne Angus Prime Molida', 'ING-CAR-01', 'Proteínas', 'g', 28.00, 4000, 25000, v_sup_carnes),
    (v_ing_pan, v_rest_id, v_branch_id, 'Pan Brioche Artesanal', 'ING-PAN-01', 'Panadería', 'unidades', 1800.00, 20, 120, v_sup_lacteos),
    (v_ing_queso, v_rest_id, v_branch_id, 'Queso Cheddar Madurado', 'ING-QUE-01', 'Lácteos', 'g', 40.00, 1000, 6000, v_sup_lacteos),
    (v_ing_tocineta, v_rest_id, v_branch_id, 'Tocineta Ahumada en Roble', 'ING-TOC-01', 'Proteínas', 'g', 48.00, 800, 5000, v_sup_carnes),
    (v_ing_lechuga, v_rest_id, v_branch_id, 'Lechuga Romana Hidropónica', 'ING-VEG-01', 'Vegetales', 'g', 12.00, 600, 4000, v_sup_fruver),
    (v_ing_tomate, v_rest_id, v_branch_id, 'Tomate Chonto Orgánico', 'ING-VEG-02', 'Vegetales', 'g', 10.00, 800, 5000, v_sup_fruver),
    (v_ing_salsa_aur, v_rest_id, v_branch_id, 'Salsa Secreta Aurelia', 'ING-SAL-01', 'Salsas', 'g', 20.00, 600, 4000, v_sup_bebidas),
    (v_ing_masa_pizza, v_rest_id, v_branch_id, 'Masa Madre Napolitana 48h', 'ING-MAS-01', 'Panadería', 'unidades', 2600.00, 15, 80, v_sup_lacteos),
    (v_ing_mozzarella, v_rest_id, v_branch_id, 'Mozzarella Fior di Latte', 'ING-QUE-02', 'Lácteos', 'g', 36.00, 1500, 8000, v_sup_lacteos),
    (v_ing_pomodoro, v_rest_id, v_branch_id, 'Pomodoro San Marzano', 'ING-SAL-02', 'Salsas', 'g', 18.00, 1200, 7000, v_sup_bebidas),
    (v_ing_papa, v_rest_id, v_branch_id, 'Papa Nativa Corte Rústico', 'ING-ACO-01', 'Vegetales', 'g', 8.50, 3000, 20000, v_sup_fruver),
    (v_ing_aceite, v_rest_id, v_branch_id, 'Aceite de Oliva & Trufa', 'ING-ACE-01', 'Abarrotes', 'ml', 65.00, 500, 3000, v_sup_bebidas),
    (v_ing_limon, v_rest_id, v_branch_id, 'Limón Tahití Fresco', 'ING-FRU-01', 'Vegetales', 'ml', 11.00, 1000, 6000, v_sup_fruver),
    (v_ing_hierbabuena, v_rest_id, v_branch_id, 'Hierbabuena Fresca', 'ING-HIE-01', 'Hierbas', 'g', 35.00, 150, 1000, v_sup_fruver),
    (v_ing_chocolate, v_rest_id, v_branch_id, 'Chocolate Belga 70%', 'ING-REP-01', 'Repostería', 'g', 55.00, 800, 4000, v_sup_bebidas),
    (v_ing_crema, v_rest_id, v_branch_id, 'Crema de Leche & Vainilla', 'ING-LAC-01', 'Lácteos', 'ml', 22.00, 1000, 5000, v_sup_lacteos)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO inventory (restaurant_id, branch_id, ingredient_id, current_stock, committed_stock) VALUES
    (v_rest_id, v_branch_id, v_ing_carne, 18500, 0),
    (v_rest_id, v_branch_id, v_ing_pan, 74, 0),
    (v_rest_id, v_branch_id, v_ing_queso, 2800, 0),
    (v_rest_id, v_branch_id, v_ing_tocineta, 2400, 0),
    (v_rest_id, v_branch_id, v_ing_lechuga, 2200, 0),
    (v_rest_id, v_branch_id, v_ing_tomate, 3000, 0),
    (v_rest_id, v_branch_id, v_ing_salsa_aur, 2500, 0),
    (v_rest_id, v_branch_id, v_ing_masa_pizza, 45, 0),
    (v_rest_id, v_branch_id, v_ing_mozzarella, 4500, 0),
    (v_rest_id, v_branch_id, v_ing_pomodoro, 4000, 0),
    (v_rest_id, v_branch_id, v_ing_papa, 12000, 0),
    (v_rest_id, v_branch_id, v_ing_aceite, 1800, 0),
    (v_rest_id, v_branch_id, v_ing_limon, 3500, 0),
    (v_rest_id, v_branch_id, v_ing_hierbabuena, 420, 0),
    (v_rest_id, v_branch_id, v_ing_chocolate, 2200, 0),
    (v_rest_id, v_branch_id, v_ing_crema, 3000, 0)
  ON CONFLICT (branch_id, ingredient_id) DO NOTHING;

  -- 6. Categorías
  INSERT INTO categories (id, restaurant_id, name, slug, description, icon, sort_order) VALUES
    (v_cat_burgers, v_rest_id, 'Hamburguesas', 'hamburguesas', 'Cortes madurados en brioche artesanal', 'Flame', 1),
    (v_cat_pizzas, v_rest_id, 'Pizzas', 'pizzas', 'Masa madre 48 horas al horno de piedra', 'Pizza', 2),
    (v_cat_entradas, v_rest_id, 'Entradas', 'entradas', 'Para abrir el apetito y compartir', 'Sparkles', 3),
    (v_cat_acomp, v_rest_id, 'Acompañamientos', 'acompanamientos', 'Guarniciones de autor', 'Utensils', 4),
    (v_cat_bebidas, v_rest_id, 'Bebidas', 'bebidas', 'Coctelería de autor y refrescos naturales', 'Wine', 5),
    (v_cat_postres, v_rest_id, 'Postres', 'postres', 'Dulce cierre artesanal', 'CakeSlice', 6),
    (v_cat_combos, v_rest_id, 'Combos', 'combos', 'Experiencias completas Aurelia', 'Layers', 7)
  ON CONFLICT (id) DO NOTHING;

  -- 7. Productos
  INSERT INTO products (id, restaurant_id, category_id, name, slug, description, image_url, price, promo_price, prep_time_minutes, tags, sort_order) VALUES
    (v_prod_burger, v_rest_id, v_cat_burgers, 'Hamburguesa Aurelia', 'hamburguesa-aurelia',
     '180g de carne Angus Prime a la brasa, queso cheddar madurado, vegetales orgánicos y nuestra salsa secreta en pan brioche dorado.',
     'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=900&q=80',
     29900, NULL, 14, ARRAY['Firma', 'Favorita'], 1),

    (v_prod_trufa, v_rest_id, v_cat_burgers, 'Brioche Negra & Trufa', 'brioche-negra-trufa',
     'Doble corte Angus sellado en mantequilla, emulsión de trufa negra, queso fundido y crujiente tocineta ahumada.',
     'https://images.unsplash.com/photo-1550547660-d9450f859349?auto=format&fit=crop&w=900&q=80',
     36900, 32900, 16, ARRAY['Chef', 'Edición Limitada'], 2),

    (v_prod_pizza, v_rest_id, v_cat_pizzas, 'Pizza Margherita Verace', 'pizza-margherita-verace',
     'Masa madre fermentada 48 horas, pomodoro San Marzano, mozzarella Fior di Latte y aceite de oliva virgen extra.',
     'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?auto=format&fit=crop&w=900&q=80',
     34500, NULL, 15, ARRAY['Horno de Piedra', 'Vegetariana'], 1),

    (v_prod_burrata, v_rest_id, v_cat_entradas, 'Bruschetta Pomodoro & Fior', 'bruschetta-pomodoro',
     'Pan brioche tostado con tomate confitado, mozzarella fresca y reducción balsámica.',
     'https://images.unsplash.com/photo-1572695157366-5e585ab2b69f?auto=format&fit=crop&w=900&q=80',
     22500, NULL, 9, ARRAY['Para Compartir'], 1),

    (v_prod_papas, v_rest_id, v_cat_acomp, 'Papas Trufadas & Queso', 'papas-trufadas',
     'Papas nativas crocantes bañadas en aceite trufado y lascas de queso madurado.',
     'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?auto=format&fit=crop&w=900&q=80',
     14900, NULL, 8, ARRAY['Crujiente'], 1),

    (v_prod_limonada, v_rest_id, v_cat_bebidas, 'Limonada de Hierbabuena Imperial', 'limonada-hierbabuena',
     'Zumo fresco de limón Tahití macerado con hojas de hierbabuena orgánica y hielo cristalino.',
     'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=900&q=80',
     11500, NULL, 4, ARRAY['Refrescante', 'Natural'], 1),

    (v_prod_volcan, v_rest_id, v_cat_postres, 'Volcán de Chocolate Belga 70%', 'volcan-chocolate',
     'Bizcocho tibio de cacao belga con centro fundido y crema inglesa de vainilla.',
     'https://images.unsplash.com/photo-1624353365286-3f8d62daad51?auto=format&fit=crop&w=900&q=80',
     18900, NULL, 12, ARRAY['Dulce Firma'], 1),

    (v_prod_combo, v_rest_id, v_cat_combos, 'Experiencia Aurelia Clásica', 'combo-experiencia-aurelia',
     'Hamburguesa Aurelia + Papas Trufadas + Limonada de Hierbabuena Imperial.',
     'https://images.unsplash.com/photo-1594212699903-ec8a3eca50f5?auto=format&fit=crop&w=900&q=80',
     49900, 44900, 16, ARRAY['Combo', 'Ahorro'], 1)
  ON CONFLICT (id) DO NOTHING;

  -- 8. Variantes & Modificadores (ej: Hamburguesa Aurelia)
  INSERT INTO product_variants (product_id, name, price_delta, is_default) VALUES
    (v_prod_burger, 'Clásica (180g)', 0, true),
    (v_prod_burger, 'Doble Corte (360g)', 9500, false);

  INSERT INTO modifiers (id, restaurant_id, name, selection_type, min_selections, max_selections, is_required) VALUES
    (v_mod_coccion, v_rest_id, 'Término de cocción', 'SINGLE', 1, 1, true),
    (v_mod_extras, v_rest_id, 'Agregar extras', 'MULTIPLE', 0, 4, false),
    (v_mod_salsa, v_rest_id, 'Cambiar salsa', 'SINGLE', 0, 1, false),
    (v_mod_sin, v_rest_id, 'Quitar ingredientes', 'MULTIPLE', 0, 4, false)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO modifier_options (modifier_id, name, price_delta, ingredient_id, ingredient_quantity, is_default) VALUES
    (v_mod_coccion, 'Término Medio (Recomendado)', 0, NULL, 0, true),
    (v_mod_coccion, 'Tres Cuartos', 0, NULL, 0, false),
    (v_mod_coccion, 'Bien Asada', 0, NULL, 0, false),
    (v_mod_extras, 'Extra Queso Cheddar', 3500, v_ing_queso, 30, false),
    (v_mod_extras, 'Tocineta Ahumada', 4500, v_ing_tocineta, 35, false),
    (v_mod_salsa, 'Salsa Secreta Aurelia (Original)', 0, NULL, 0, true),
    (v_mod_salsa, 'Emulsión de Trufa', 2500, v_ing_aceite, 10, false),
    (v_mod_sin, 'Sin Lechuga', 0, NULL, 0, false),
    (v_mod_sin, 'Sin Tomate', 0, NULL, 0, false),
    (v_mod_sin, 'Sin Salsa', 0, NULL, 0, false);

  INSERT INTO product_modifiers (product_id, modifier_id, sort_order) VALUES
    (v_prod_burger, v_mod_coccion, 1),
    (v_prod_burger, v_mod_extras, 2),
    (v_prod_burger, v_mod_salsa, 3),
    (v_prod_burger, v_mod_sin, 4),
    (v_prod_trufa, v_mod_coccion, 1),
    (v_prod_trufa, v_mod_extras, 2),
    (v_prod_combo, v_mod_coccion, 1),
    (v_prod_combo, v_mod_extras, 2)
  ON CONFLICT DO NOTHING;

  -- 9. Recetas (BOM) exactas
  -- Hamburguesa Aurelia: 180g carne, 1 pan, 30g queso, 20g lechuga, 25g tomate, 20g salsa
  INSERT INTO recipes (restaurant_id, product_id, yield_quantity, yield_unit, notes)
  VALUES (v_rest_id, v_prod_burger, 1, 'unidad', 'Receta estándar Hamburguesa Aurelia')
  ON CONFLICT (product_id) DO UPDATE SET notes = EXCLUDED.notes
  RETURNING id INTO v_rec_id;
  INSERT INTO recipe_items (recipe_id, ingredient_id, quantity, unit, waste_factor) VALUES
    (v_rec_id, v_ing_carne, 180, 'g', 1.00),
    (v_rec_id, v_ing_pan, 1, 'unidades', 1.00),
    (v_rec_id, v_ing_queso, 30, 'g', 1.00),
    (v_rec_id, v_ing_lechuga, 20, 'g', 1.00),
    (v_rec_id, v_ing_tomate, 25, 'g', 1.00),
    (v_rec_id, v_ing_salsa_aur, 20, 'g', 1.00)
  ON CONFLICT DO NOTHING;

  -- Brioche Negra & Trufa
  INSERT INTO recipes (restaurant_id, product_id, yield_quantity, yield_unit) VALUES (v_rest_id, v_prod_trufa, 1, 'unidad')
  ON CONFLICT (product_id) DO UPDATE SET yield_quantity = 1 RETURNING id INTO v_rec_id;
  INSERT INTO recipe_items (recipe_id, ingredient_id, quantity, unit, waste_factor) VALUES
    (v_rec_id, v_ing_carne, 240, 'g', 1.00),
    (v_rec_id, v_ing_pan, 1, 'unidades', 1.00),
    (v_rec_id, v_ing_queso, 40, 'g', 1.00),
    (v_rec_id, v_ing_tocineta, 40, 'g', 1.00),
    (v_rec_id, v_ing_aceite, 12, 'ml', 1.00)
  ON CONFLICT DO NOTHING;

  -- Pizza Margherita
  INSERT INTO recipes (restaurant_id, product_id, yield_quantity, yield_unit) VALUES (v_rest_id, v_prod_pizza, 1, 'unidad')
  ON CONFLICT (product_id) DO UPDATE SET yield_quantity = 1 RETURNING id INTO v_rec_id;
  INSERT INTO recipe_items (recipe_id, ingredient_id, quantity, unit, waste_factor) VALUES
    (v_rec_id, v_ing_masa_pizza, 1, 'unidades', 1.00),
    (v_rec_id, v_ing_pomodoro, 90, 'g', 1.00),
    (v_rec_id, v_ing_mozzarella, 140, 'g', 1.00),
    (v_rec_id, v_ing_aceite, 10, 'ml', 1.00)
  ON CONFLICT DO NOTHING;

  -- Bruschetta
  INSERT INTO recipes (restaurant_id, product_id, yield_quantity, yield_unit) VALUES (v_rest_id, v_prod_burrata, 1, 'porcion')
  ON CONFLICT (product_id) DO UPDATE SET yield_quantity = 1 RETURNING id INTO v_rec_id;
  INSERT INTO recipe_items (recipe_id, ingredient_id, quantity, unit, waste_factor) VALUES
    (v_rec_id, v_ing_pan, 1, 'unidades', 1.00),
    (v_rec_id, v_ing_tomate, 60, 'g', 1.00),
    (v_rec_id, v_ing_mozzarella, 80, 'g', 1.00),
    (v_rec_id, v_ing_aceite, 8, 'ml', 1.00)
  ON CONFLICT DO NOTHING;

  -- Papas Trufadas
  INSERT INTO recipes (restaurant_id, product_id, yield_quantity, yield_unit) VALUES (v_rest_id, v_prod_papas, 1, 'porcion')
  ON CONFLICT (product_id) DO UPDATE SET yield_quantity = 1 RETURNING id INTO v_rec_id;
  INSERT INTO recipe_items (recipe_id, ingredient_id, quantity, unit, waste_factor) VALUES
    (v_rec_id, v_ing_papa, 250, 'g', 1.05),
    (v_rec_id, v_ing_aceite, 15, 'ml', 1.00),
    (v_rec_id, v_ing_queso, 20, 'g', 1.00)
  ON CONFLICT DO NOTHING;

  -- Limonada
  INSERT INTO recipes (restaurant_id, product_id, yield_quantity, yield_unit) VALUES (v_rest_id, v_prod_limonada, 1, 'vaso')
  ON CONFLICT (product_id) DO UPDATE SET yield_quantity = 1 RETURNING id INTO v_rec_id;
  INSERT INTO recipe_items (recipe_id, ingredient_id, quantity, unit, waste_factor) VALUES
    (v_rec_id, v_ing_limon, 60, 'ml', 1.00),
    (v_rec_id, v_ing_hierbabuena, 8, 'g', 1.00)
  ON CONFLICT DO NOTHING;

  -- Volcán
  INSERT INTO recipes (restaurant_id, product_id, yield_quantity, yield_unit) VALUES (v_rest_id, v_prod_volcan, 1, 'porcion')
  ON CONFLICT (product_id) DO UPDATE SET yield_quantity = 1 RETURNING id INTO v_rec_id;
  INSERT INTO recipe_items (recipe_id, ingredient_id, quantity, unit, waste_factor) VALUES
    (v_rec_id, v_ing_chocolate, 90, 'g', 1.00),
    (v_rec_id, v_ing_crema, 70, 'ml', 1.00)
  ON CONFLICT DO NOTHING;

  -- Combo Experiencia
  INSERT INTO recipes (restaurant_id, product_id, yield_quantity, yield_unit) VALUES (v_rest_id, v_prod_combo, 1, 'combo')
  ON CONFLICT (product_id) DO UPDATE SET yield_quantity = 1 RETURNING id INTO v_rec_id;
  INSERT INTO recipe_items (recipe_id, ingredient_id, quantity, unit, waste_factor) VALUES
    (v_rec_id, v_ing_carne, 180, 'g', 1.00),
    (v_rec_id, v_ing_pan, 1, 'unidades', 1.00),
    (v_rec_id, v_ing_queso, 50, 'g', 1.00),
    (v_rec_id, v_ing_lechuga, 20, 'g', 1.00),
    (v_rec_id, v_ing_tomate, 25, 'g', 1.00),
    (v_rec_id, v_ing_salsa_aur, 20, 'g', 1.00),
    (v_rec_id, v_ing_papa, 250, 'g', 1.05),
    (v_rec_id, v_ing_aceite, 15, 'ml', 1.00),
    (v_rec_id, v_ing_limon, 60, 'ml', 1.00),
    (v_rec_id, v_ing_hierbabuena, 8, 'g', 1.00)
  ON CONFLICT DO NOTHING;

  -- 10. Promociones y Cupones
  INSERT INTO promotions (restaurant_id, branch_id, name, description, promo_type, discount_value, starts_at, ends_at, start_time, end_time)
  VALUES (
    v_rest_id, v_branch_id,
    'Golden Hour Aurelia',
    '15% de descuento en tu mesa de lunes a jueves entre 16:00 y 19:00',
    'HAPPY_HOUR', 15, now() - interval '1 day', now() + interval '180 days', '16:00', '19:00'
  );

  INSERT INTO coupons (restaurant_id, code, discount_type, discount_value, min_order_amount, max_uses)
  VALUES (v_rest_id, 'AURELIA10', 'PERCENTAGE', 10, 30000, 500)
  ON CONFLICT (restaurant_id, code) DO NOTHING;

  -- 11. Gastos fijos demo para proyección de utilidad neta
  INSERT INTO expenses (restaurant_id, branch_id, category, description, amount, expense_date, is_recurring) VALUES
    (v_rest_id, v_branch_id, 'RENT', 'Arriendo local Zona T (mensual)', 8500000, date_trunc('month', CURRENT_DATE)::date, true),
    (v_rest_id, v_branch_id, 'PAYROLL', 'Nómina quincenal cocina y servicio', 6200000, date_trunc('month', CURRENT_DATE)::date, true),
    (v_rest_id, v_branch_id, 'UTILITIES', 'Energía, gas y agua', 1450000, date_trunc('month', CURRENT_DATE)::date, true);
END $$;
