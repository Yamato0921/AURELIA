# AURELIA — Cocina & Experiencias

Sistema integral de gestión y operación para restaurantes con arquitectura **multi-tenant** (`restaurant_id`) y **multi-sucursal** (`branch_id`), diseñado para operar en escritorio, tablet, móvil (cliente QR y mesero) y pantalla grande/TV (Kitchen Display System).

## Stack Tecnológico

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, Recharts, React Router v7, React Hook Form, Zod, TanStack Query, `qrcode`, PWA (`vite-plugin-pwa`).
- **Backend / BaaS:** Supabase (PostgreSQL, Auth, Realtime, Storage-ready, Row Level Security y RPCs transaccionales con `FOR UPDATE`).
- **Testing:** Vitest.

## Estructura del Proyecto

```text
src/
  components/ui/       # BrandLogo, Badge, Card, Modal, Drawer, QRGenerator, AdminLayout
  contexts/            # AuthContext, ToastContext
  features/
    admin/             # Dashboard ejecutivo en tiempo real
    cashier/           # Cobros, cuentas, propinas y métodos de pago
    client/            # Experiencia QR (/t/:tableId), carrito y seguimiento en vivo
    inventory/         # Inventario, kardex, mermas y simulador "¿Cuánto puedo producir?"
    kitchen/           # KDS en tiempo real con sonido y temporizadores
    products/          # Catálogo, recetas (BOM) y márgenes
    promotions/        # Promociones, cupones y fidelización
    purchases/         # Proveedores y órdenes de compra con recepción atómica
    reports/           # Ventas, utilidad bruta/neta, ranking y exportación CSV
    reservations/      # Agenda y estados de reserva
    settings/          # Configuración general, Wi-Fi, sucursales y módulos fase 10
    tables/            # Mapa visual de 20 mesas y generador/descarga/impresión QR
    users/             # Roles, permisos y auditoría inmutable
    waiter/            # Atención de mesas y solicitudes en tiempo real
  lib/                 # Cliente Supabase y configuración de entorno
  pages/               # LoginPage
  services/            # Capa de acceso a Supabase y RPCs
  styles/              # Sistema de diseño y glassmorphism AURELIA
  types/               # Tipos de dominio TypeScript
  utils/               # Formateadores, permisos RBAC, carga de cocina y cálculo BOM
supabase/
  migrations/          # Migraciones SQL versionadas (esquema, RPCs, RLS, vistas)
  seed.sql             # Datos demo realistas (20 mesas, menú, recetas, ingredientes)
tests/                 # Pruebas automatizadas de reglas críticas
```

## Instalación y Configuración

1. **Instalar dependencias:**
   ```bash
   npm install
   ```

2. **Configurar variables de entorno:**
   Copia `.env.example` como `.env` y completa:
   ```env
   VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
   VITE_SUPABASE_ANON_KEY=tu-supabase-anon-key
   ```

3. **Ejecutar migraciones y seed en Supabase:**
   En el SQL Editor de tu proyecto Supabase (o mediante Supabase CLI), ejecuta en orden:
   - `supabase/migrations/202612040001_core_schema.sql`
   - `supabase/migrations/202612040002_rpc_and_business_rules.sql`
   - `supabase/migrations/202612040003_rls_and_realtime.sql`
   - `supabase/migrations/202612040004_role_permissions_seed.sql`
   - `supabase/seed.sql`

4. **Crear usuarios de prueba (Auth + Perfil):**
   Crea los usuarios en **Supabase Auth → Users** y vincula su `id` en la tabla `public.users` con `restaurant_id = '11111111-1111-4111-8111-111111111111'`, `branch_id = '22222222-2222-4222-8222-222222222222'` y el `role_code` deseado (`ADMIN`, `MANAGER`, `CASHIER`, `WAITER`, `KITCHEN`).

5. **Desarrollo, pruebas y compilación:**
   ```bash
   npm run dev
   npm run test
   npm run lint
   npm run build
   ```

## Reglas Críticas de Inventario

- El carrito **no** descuenta inventario.
- El consumo ocurre **únicamente en backend** dentro de una transacción con bloqueo de fila (`SELECT ... FOR UPDATE`) cuando el pedido alcanza el evento configurado (`ON_CONFIRM`, `ON_PREPARING` u `ON_SERVED`).
- Dos pedidos simultáneos sobre el último stock disponible **no pueden sobrevender**.
- Si un pedido que ya consumió inventario se cancela, se genera automáticamente un movimiento `REVERSAL` sin borrar el movimiento original `CONSUMPTION`.
- Los ingredientes con movimientos conservan trazabilidad mediante **soft delete**.
