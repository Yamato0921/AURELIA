import React, { useCallback, useEffect, useState } from 'react';
import { Building2, FileText, Printer, Save, Truck, Wifi } from 'lucide-react';
import { AdminLayout } from '@/components/ui/AdminLayout';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { adminService } from '@/services/adminService';
import type { Branch, InventoryConsumptionTrigger } from '@/types/domain';
import { getFriendlyErrorMessage } from '@/utils/format';

export const SettingsPage: React.FC = () => {
  const { restaurant, branch, refreshProfile } = useAuth();
  const { notify } = useToast();

  const [restName, setRestName] = useState('');
  const [restSubtitle, setRestSubtitle] = useState('');
  const [currency, setCurrency] = useState('COP');
  const [taxRate, setTaxRate] = useState(0.08);
  const [trigger, setTrigger] = useState<InventoryConsumptionTrigger>('ON_CONFIRM');
  const [capacity, setCapacity] = useState(10);
  const [autoAccept, setAutoAccept] = useState(false);

  const [wifiSsid, setWifiSsid] = useState('');
  const [wifiPass, setWifiPass] = useState('');
  const [wifiVisible, setWifiVisible] = useState(true);

  const [branches, setBranches] = useState<Branch[]>([]);
  const [newBranchName, setNewBranchName] = useState('');
  const [newBranchCode, setNewBranchCode] = useState('');

  const loadSettings = useCallback(async () => {
    if (!restaurant?.id || !branch?.id) return;
    try {
      const bundle = await adminService.fetchSettingsBundle(restaurant.id, branch.id);
      setRestName(bundle.restaurant.name);
      setRestSubtitle(bundle.restaurant.subtitle);
      setCurrency(bundle.restaurant.currency);
      setTaxRate(bundle.restaurant.tax_rate);
      setBranches(bundle.branches);
      if (bundle.settings) {
        setTrigger(bundle.settings.inventory_consumption_trigger);
        setCapacity(bundle.settings.kitchen_capacity_orders);
        setAutoAccept(bundle.settings.auto_accept_orders);
      }
      if (bundle.wifi) {
        setWifiSsid(bundle.wifi.network_name);
        setWifiPass(bundle.wifi.password);
        setWifiVisible(bundle.wifi.is_visible_to_clients);
      }
    } catch (err) {
      notify('ERROR', 'Error cargando configuración', getFriendlyErrorMessage(err));
    }
  }, [branch?.id, notify, restaurant?.id]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurant?.id || !branch?.id) return;
    try {
      await adminService.updateSettingsBundle({
        restaurantId: restaurant.id,
        branchId: branch.id,
        restaurantPatch: {
          name: restName,
          subtitle: restSubtitle,
          currency,
          tax_rate: Number(taxRate),
        },
        settingsPatch: {
          inventory_consumption_trigger: trigger,
          kitchen_capacity_orders: Number(capacity),
          auto_accept_orders: autoAccept,
        },
        wifiPatch: {
          network_name: wifiSsid,
          password: wifiPass,
          is_visible_to_clients: wifiVisible,
        },
      });
      await refreshProfile();
      notify('SUCCESS', 'Configuración guardada');
    } catch (err) {
      notify('ERROR', 'No se pudo guardar la configuración', getFriendlyErrorMessage(err));
    }
  };

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurant?.id) return;
    try {
      await adminService.createBranch({
        restaurantId: restaurant.id,
        name: newBranchName,
        code: newBranchCode,
        kitchenStations: 4,
      });
      notify('SUCCESS', 'Nueva sucursal creada');
      setNewBranchName('');
      setNewBranchCode('');
      await refreshProfile();
      await loadSettings();
    } catch (err) {
      notify('ERROR', 'No se pudo crear la sucursal', getFriendlyErrorMessage(err));
    }
  };

  return (
    <AdminLayout
      title="Configuración General, Wi-Fi & Sucursales"
      subtitle="Parámetros del restaurante, momento de descuento de inventario y arquitectura multi-sucursal"
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={handleSave} className="lg:col-span-2 space-y-6">
          <Card className="space-y-4">
            <h2 className="text-base font-semibold text-stone-100">Identidad, Inventario & Cocina</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Nombre del restaurante</label>
                <input
                  value={restName}
                  onChange={(e) => setRestName(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Subtítulo</label>
                <input
                  value={restSubtitle}
                  onChange={(e) => setRestSubtitle(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Moneda</label>
                <input
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Tasa de impuesto (ej: 0.08 = 8%)</label>
                <input
                  type="number"
                  step="0.01"
                  value={taxRate}
                  onChange={(e) => setTaxRate(Number(e.target.value))}
                  className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/10">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Momento de consumo de inventario</label>
                <select
                  value={trigger}
                  onChange={(e) => setTrigger(e.target.value as InventoryConsumptionTrigger)}
                  className="w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-sm text-stone-100"
                >
                  <option value="ON_CONFIRM">Al confirmar pedido (CONFIRMED)</option>
                  <option value="ON_PREPARING">Al comenzar preparación (PREPARING)</option>
                  <option value="ON_SERVED">Al marcar servido (SERVED)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Capacidad de cocina (pedidos simultáneos)</label>
                <input
                  type="number"
                  min={1}
                  value={capacity}
                  onChange={(e) => setCapacity(Number(e.target.value))}
                  className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={autoAccept}
                onChange={(e) => setAutoAccept(e.target.checked)}
                className="rounded border-white/20"
              />
              Auto-confirmar pedidos de mesa al enviar (descuenta stock inmediatamente si aplica)
            </label>
          </Card>

          <Card className="space-y-4">
            <h2 className="text-base font-semibold text-stone-100 flex items-center gap-2">
              <Wifi className="h-4 w-4 text-indigo-300" /> Wi-Fi para Clientes ({branch?.name})
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Nombre de red (SSID)</label>
                <input
                  value={wifiSsid}
                  onChange={(e) => setWifiSsid(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Contraseña</label>
                <input
                  value={wifiPass}
                  onChange={(e) => setWifiPass(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={wifiVisible}
                onChange={(e) => setWifiVisible(e.target.checked)}
                className="rounded border-white/20"
              />
              Visible en la vista QR del cliente
            </label>
          </Card>

          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-5 py-3 text-sm font-bold text-slate-950"
          >
            <Save className="h-4 w-4" /> Guardar configuración
          </button>
        </form>

        <div className="space-y-6">
          <Card className="space-y-3">
            <h2 className="text-base font-semibold text-stone-100 flex items-center gap-2">
              <Building2 className="h-4 w-4 text-amber-300" /> Sucursales ({branches.length})
            </h2>
            {branches.map((b) => (
              <div key={b.id} className="flex items-center justify-between rounded-xl bg-white/5 p-3 text-xs">
                <div>
                  <p className="font-semibold text-stone-100">{b.name}</p>
                  <p className="text-slate-400">Código: {b.code}</p>
                </div>
                {b.is_main && <Badge tone="gold">Principal</Badge>}
              </div>
            ))}
            <form onSubmit={handleCreateBranch} className="space-y-2 pt-2 border-t border-white/10">
              <p className="text-xs font-semibold text-slate-300">Agregar nueva sucursal</p>
              <input
                required
                placeholder="Nombre sucursal (ej: Sede Norte)"
                value={newBranchName}
                onChange={(e) => setNewBranchName(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-stone-100"
              />
              <input
                required
                placeholder="Código único (ej: NORTE)"
                value={newBranchCode}
                onChange={(e) => setNewBranchCode(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-stone-100 uppercase"
              />
              <button type="submit" className="w-full rounded-xl bg-indigo-500 py-2 text-xs font-semibold text-white">
                Crear sucursal
              </button>
            </form>
          </Card>

          <Card className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
              Módulos de Fase Posterior (Arquitectura Lista)
            </h2>
            <div className="space-y-2 text-xs">
              <div className="rounded-xl bg-white/5 p-3 flex items-start gap-2.5">
                <Truck className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-stone-100">Domicilios (Delivery)</p>
                  <p className="text-slate-400">Pendiente de implementación — tabla `deliveries` y estados listos.</p>
                </div>
              </div>
              <div className="rounded-xl bg-white/5 p-3 flex items-start gap-2.5">
                <FileText className="h-4 w-4 text-indigo-300 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-stone-100">Facturación Electrónica</p>
                  <p className="text-slate-400">Pendiente de implementación — tabla `invoices` y adaptador listo.</p>
                </div>
              </div>
              <div className="rounded-xl bg-white/5 p-3 flex items-start gap-2.5">
                <Printer className="h-4 w-4 text-emerald-300 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-stone-100">Impresión Térmica ESC/POS</p>
                  <p className="text-slate-400">Pendiente de implementación — configuración de impresoras preparada.</p>
                </div>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </AdminLayout>
  );
};
