import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Boxes,
  CalendarClock,
  ChefHat,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  Receipt,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Tag,
  Users,
  UtensilsCrossed,
  WifiOff,
  X,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useAuth } from '@/contexts/AuthContext';
import type { PermissionCode } from '@/utils/permissions';

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  permission: PermissionCode;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/admin', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" />, permission: 'dashboard.view' },
  { to: '/kitchen', label: 'Cocina (KDS)', icon: <ChefHat className="h-4 w-4" />, permission: 'kitchen.view' },
  { to: '/waiter', label: 'Meseros', icon: <Bell className="h-4 w-4" />, permission: 'waiter.view' },
  { to: '/cashier', label: 'Caja & Cobros', icon: <CreditCard className="h-4 w-4" />, permission: 'cashier.view' },
  { to: '/admin/tables', label: 'Mesas & QR', icon: <QrCode className="h-4 w-4" />, permission: 'orders.read' },
  { to: '/admin/products', label: 'Menú & Recetas', icon: <UtensilsCrossed className="h-4 w-4" />, permission: 'products.read' },
  { to: '/admin/inventory', label: 'Inventario', icon: <Boxes className="h-4 w-4" />, permission: 'inventory.read' },
  { to: '/admin/purchases', label: 'Compras & Prov.', icon: <ShoppingBag className="h-4 w-4" />, permission: 'purchases.write' },
  { to: '/admin/reports', label: 'Ventas & Reportes', icon: <BarChart3 className="h-4 w-4" />, permission: 'reports.read' },
  { to: '/admin/reservations', label: 'Reservas', icon: <CalendarClock className="h-4 w-4" />, permission: 'orders.read' },
  { to: '/admin/promotions', label: 'Promos & Fidelidad', icon: <Tag className="h-4 w-4" />, permission: 'reports.read' },
  { to: '/admin/users', label: 'Usuarios & Auditoría', icon: <ShieldCheck className="h-4 w-4" />, permission: 'users.manage' },
  { to: '/admin/settings', label: 'Configuración', icon: <Settings className="h-4 w-4" />, permission: 'settings.manage' },
];

export const AdminLayout: React.FC<{
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, subtitle, actions, children }) => {
  const { profile, restaurant, branch, branches, switchBranch, signOut, can, isOnline } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();

  const visibleNav = NAV_ITEMS.filter((item) => can(item.permission));

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  return (
    <div className="min-h-dvh flex flex-col lg:flex-row">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:w-68 lg:flex-col lg:fixed lg:inset-y-0 border-r border-white/10 bg-[#0B1021]/95 backdrop-blur-xl no-print">
        <div className="flex h-20 items-center justify-between px-5 border-b border-white/10">
          <BrandLogo subtitle={restaurant?.subtitle || 'Cocina & Experiencias'} />
        </div>

        {branches.length > 0 && (
          <div className="px-4 pt-4">
            <label htmlFor="branch-select" className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Sucursal activa
            </label>
            <select
              id="branch-select"
              value={branch?.id || ''}
              onChange={(e) => switchBranch(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-stone-100 focus:border-amber-400/50 focus:outline-none"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id} className="bg-slate-900">
                  {b.name} ({b.code})
                </option>
              ))}
            </select>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Navegación principal">
          {visibleNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/admin'}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-gradient-to-r from-amber-400/20 to-indigo-500/20 text-amber-200 border border-amber-400/30 shadow-sm'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`
              }
            >
              {item.icon}
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-white/10 p-4">
          <div className="mb-3 flex items-center gap-3 rounded-xl bg-white/5 p-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500/25 text-xs font-bold text-amber-200">
              {profile?.full_name?.slice(0, 2).toUpperCase() || 'AU'}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-stone-100">{profile?.full_name}</p>
              <p className="truncate text-[11px] text-amber-300/90">{profile?.role_code}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-rose-500/15 hover:text-rose-200 hover:border-rose-400/30 transition"
          >
            <LogOut className="h-3.5 w-3.5" /> Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 lg:pl-68 flex flex-col min-w-0 pb-20 lg:pb-8">
        {!isOnline && (
          <div className="bg-rose-600/90 px-4 py-2 text-center text-xs font-semibold text-white flex items-center justify-center gap-2">
            <WifiOff className="h-4 w-4" />
            Sin conexión. Las operaciones críticas requieren confirmación del servidor.
          </div>
        )}

        {/* Topbar */}
        <header className="sticky top-0 z-30 border-b border-white/10 bg-[#070A16]/85 backdrop-blur-xl px-4 sm:px-6 py-4 no-print">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Abrir menú"
                className="lg:hidden rounded-xl border border-white/10 bg-white/5 p-2 text-stone-100"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-stone-100 flex items-center gap-2">
                  {title}
                </h1>
                {subtitle && <p className="text-xs text-slate-400">{subtitle}</p>}
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <NavLink
                to="/t/12"
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs font-medium text-amber-200 hover:bg-amber-400/20"
              >
                <Sparkles className="h-3.5 w-3.5" /> Vista QR Mesa 12
              </NavLink>
              {actions}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">{children}</main>
      </div>

      {/* Mobile Drawer Nav */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm lg:hidden" onClick={() => setMobileMenuOpen(false)}>
          <div
            className="h-full w-72 bg-[#0B1021] border-r border-white/10 p-5 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
              <BrandLogo />
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="p-2 text-slate-300">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto py-4 space-y-1">
              {visibleNav.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/admin'}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                      isActive ? 'bg-amber-400/20 text-amber-200' : 'text-slate-300 hover:bg-white/5'
                    }`
                  }
                >
                  {item.icon}
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </nav>
            <button
              type="button"
              onClick={handleSignOut}
              className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-xs font-medium text-rose-200"
            >
              <LogOut className="h-4 w-4" /> Cerrar sesión
            </button>
          </div>
        </div>
      )}

      {/* Mobile Bottom Nav */}
      <nav
        aria-label="Acceso rápido móvil"
        className="fixed bottom-0 inset-x-0 z-40 flex items-center justify-around border-t border-white/10 bg-[#0B1021]/95 backdrop-blur-xl py-2 lg:hidden no-print"
      >
        {visibleNav.slice(0, 4).map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/admin'}
            className={({ isActive }) =>
              `flex flex-col items-center gap-1 px-2 py-1 text-[11px] font-medium ${
                isActive ? 'text-amber-300' : 'text-slate-400'
              }`
            }
          >
            {item.icon}
            <span className="truncate max-w-[72px]">{item.label.split(' ')[0]}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
};

export { ClipboardList, Receipt, Users };
