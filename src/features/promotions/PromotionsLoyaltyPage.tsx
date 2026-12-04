import React, { useCallback, useEffect, useState } from 'react';
import { Gift, Plus, Sparkles, Users } from 'lucide-react';
import { AdminLayout } from '@/components/ui/AdminLayout';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { adminService } from '@/services/adminService';
import type { Customer, Promotion } from '@/types/domain';
import { getFriendlyErrorMessage } from '@/utils/format';

export const PromotionsLoyaltyPage: React.FC = () => {
  const { restaurant, branch } = useAuth();
  const { notify } = useToast();

  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [promoModal, setPromoModal] = useState(false);
  const [custModal, setCustModal] = useState(false);

  const [promoName, setPromoName] = useState('');
  const [promoDesc, setPromoDesc] = useState('');
  const [promoType, setPromoType] = useState('PERCENTAGE');
  const [promoVal, setPromoVal] = useState(15);

  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custEmail, setCustEmail] = useState('');

  const loadAll = useCallback(async () => {
    if (!restaurant?.id) return;
    try {
      const data = await adminService.fetchPromotionsAndCustomers(restaurant.id);
      setPromotions(data.promotions);
      setCustomers(data.customers);
    } catch (err) {
      notify('ERROR', 'Error cargando promociones y clientes', getFriendlyErrorMessage(err));
    }
  }, [notify, restaurant?.id]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurant?.id || !branch?.id) return;
    try {
      const now = new Date();
      const end = new Date(now);
      end.setDate(now.getDate() + 30);
      await adminService.createPromotion({
        restaurantId: restaurant.id,
        branchId: branch.id,
        name: promoName,
        description: promoDesc,
        promoType,
        discountValue: Number(promoVal),
        startsAt: now.toISOString(),
        endsAt: end.toISOString(),
      });
      notify('SUCCESS', 'Promoción creada');
      setPromoModal(false);
      setPromoName('');
      await loadAll();
    } catch (err) {
      notify('ERROR', 'No se pudo crear la promoción', getFriendlyErrorMessage(err));
    }
  };

  const handleCreateCust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurant?.id) return;
    try {
      await adminService.createCustomer({
        restaurantId: restaurant.id,
        fullName: custName,
        phone: custPhone,
        email: custEmail,
      });
      notify('SUCCESS', 'Cliente registrado en fidelización');
      setCustModal(false);
      setCustName('');
      await loadAll();
    } catch (err) {
      notify('ERROR', 'No se pudo registrar el cliente', getFriendlyErrorMessage(err));
    }
  };

  return (
    <AdminLayout
      title="Promociones, Cupones & Fidelización"
      subtitle="Campañas comerciales y programa de puntos sin registro obligatorio en mesa"
      actions={
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setCustModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-stone-100"
          >
            <Users className="h-4 w-4" /> Nuevo cliente
          </button>
          <button
            type="button"
            onClick={() => setPromoModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-bold text-slate-950"
          >
            <Plus className="h-4 w-4" /> Nueva promoción
          </button>
        </div>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-amber-200 flex items-center gap-2">
            <Sparkles className="h-4 w-4" /> Promociones activas ({promotions.length})
          </h2>
          {promotions.map((p) => (
            <Card key={p.id} className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-stone-100">{p.name}</h3>
                <Badge tone="gold">
                  {p.promo_type} · {p.discount_value}%
                </Badge>
              </div>
              <p className="text-xs text-slate-300">{p.description || 'Sin descripción'}</p>
            </Card>
          ))}
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-indigo-200 flex items-center gap-2">
            <Gift className="h-4 w-4" /> Clientes & Puntos ({customers.length})
          </h2>
          {customers.map((c) => (
            <Card key={c.id} className="flex items-center justify-between p-4">
              <div>
                <p className="font-semibold text-stone-100">{c.full_name}</p>
                <p className="text-xs text-slate-400">{c.phone || c.email || 'Perfil ligero'}</p>
              </div>
              <div className="text-right">
                <Badge tone="gold">{c.loyalty_account?.tier || 'BRONZE'}</Badge>
                <p className="mt-1 text-xs font-semibold text-amber-200">
                  {c.loyalty_account?.points_balance ?? 0} pts
                </p>
              </div>
            </Card>
          ))}
        </section>
      </div>

      <Modal open={promoModal} onClose={() => setPromoModal(false)} title="Nueva Promoción">
        <form onSubmit={handleCreatePromo} className="space-y-3">
          <input
            required
            placeholder="Nombre de la promoción"
            value={promoName}
            onChange={(e) => setPromoName(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
          />
          <select
            value={promoType}
            onChange={(e) => setPromoType(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-sm text-stone-100"
          >
            <option value="PERCENTAGE">Descuento porcentual</option>
            <option value="HAPPY_HOUR">Happy Hour</option>
            <option value="TWO_FOR_ONE">2x1</option>
            <option value="COMBO">Combo especial</option>
          </select>
          <input
            type="number"
            min={1}
            required
            value={promoVal}
            onChange={(e) => setPromoVal(Number(e.target.value))}
            className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
          />
          <textarea
            rows={2}
            placeholder="Descripción"
            value={promoDesc}
            onChange={(e) => setPromoDesc(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
          />
          <button type="submit" className="w-full rounded-xl bg-amber-400 py-2.5 text-sm font-bold text-slate-950">
            Publicar promoción
          </button>
        </form>
      </Modal>

      <Modal open={custModal} onClose={() => setCustModal(false)} title="Registrar Cliente (Opcional)">
        <form onSubmit={handleCreateCust} className="space-y-3">
          <input
            required
            placeholder="Nombre completo"
            value={custName}
            onChange={(e) => setCustName(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
          />
          <input
            placeholder="Teléfono (opcional)"
            value={custPhone}
            onChange={(e) => setCustPhone(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
          />
          <input
            type="email"
            placeholder="Correo (opcional)"
            value={custEmail}
            onChange={(e) => setCustEmail(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
          />
          <button type="submit" className="w-full rounded-xl bg-amber-400 py-2.5 text-sm font-bold text-slate-950">
            Guardar cliente
          </button>
        </form>
      </Modal>
    </AdminLayout>
  );
};
