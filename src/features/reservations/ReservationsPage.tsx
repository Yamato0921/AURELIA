import React, { useCallback, useEffect, useState } from 'react';
import { CalendarClock, Plus } from 'lucide-react';
import { AdminLayout } from '@/components/ui/AdminLayout';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { adminService } from '@/services/adminService';
import { catalogService } from '@/services/catalogService';
import type { Reservation, ReservationStatus, RestaurantTable } from '@/types/domain';
import { getFriendlyErrorMessage } from '@/utils/format';

export const ReservationsPage: React.FC = () => {
  const { restaurant, branch } = useAuth();
  const { notify } = useToast();

  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [modalOpen, setModalOpen] = useState(false);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState('19:30');
  const [partySize, setPartySize] = useState(4);
  const [tableId, setTableId] = useState('');
  const [notes, setNotes] = useState('');

  const loadAll = useCallback(async () => {
    if (!branch?.id) return;
    try {
      const [resList, { tables: tbls }] = await Promise.all([
        adminService.fetchReservations(branch.id),
        catalogService.fetchTablesAndQRs(branch.id),
      ]);
      setReservations(resList);
      setTables(tbls);
    } catch (err) {
      notify('ERROR', 'Error cargando reservas', getFriendlyErrorMessage(err));
    }
  }, [branch?.id, notify]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurant?.id || !branch?.id) return;
    try {
      await adminService.createReservation({
        restaurantId: restaurant.id,
        branchId: branch.id,
        tableId: tableId || null,
        customerName,
        customerPhone,
        reservationDate: date,
        reservationTime: time,
        partySize,
        notes,
      });
      notify('SUCCESS', 'Reserva creada');
      setModalOpen(false);
      setCustomerName('');
      setCustomerPhone('');
      setNotes('');
      await loadAll();
    } catch (err) {
      notify('ERROR', 'No se pudo crear la reserva', getFriendlyErrorMessage(err));
    }
  };

  const handleStatus = async (id: string, status: ReservationStatus) => {
    try {
      await adminService.updateReservationStatus(id, status);
      notify('SUCCESS', `Reserva actualizada a ${status}`);
      await loadAll();
    } catch (err) {
      notify('ERROR', 'No se pudo actualizar reserva', getFriendlyErrorMessage(err));
    }
  };

  return (
    <AdminLayout
      title="Reservas & Agenda"
      subtitle="Control de reservas por fecha, mesa y tamaño de grupo"
      actions={
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-bold text-slate-950"
        >
          <Plus className="h-4 w-4" /> Nueva reserva
        </button>
      }
    >
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {reservations.map((r) => (
          <Card key={r.id} className="space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-bold text-stone-100">{r.customer_name}</p>
                <p className="text-xs text-slate-400">{r.customer_phone}</p>
              </div>
              <Badge tone={r.status === 'CONFIRMED' || r.status === 'SEATED' ? 'emerald' : r.status === 'CANCELLED' ? 'rose' : 'amber'}>
                {r.status}
              </Badge>
            </div>
            <div className="flex items-center gap-2 text-xs text-amber-200">
              <CalendarClock className="h-4 w-4" />
              <span>
                {r.reservation_date} · {r.reservation_time.slice(0, 5)} · {r.party_size} personas
              </span>
            </div>
            {r.table && <p className="text-xs text-indigo-300">Asignada a {r.table.name}</p>}
            {r.notes && <p className="text-xs text-slate-300">{r.notes}</p>}

            <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/10">
              {(['CONFIRMED', 'SEATED', 'COMPLETED', 'NO_SHOW', 'CANCELLED'] as ReservationStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => handleStatus(r.id, st)}
                  className="rounded-lg bg-white/10 px-2 py-1 text-[11px] font-medium text-slate-200 hover:bg-white/20"
                >
                  {st}
                </button>
              ))}
            </div>
          </Card>
        ))}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Nueva Reserva">
        <form onSubmit={handleCreate} className="space-y-3">
          <input
            required
            placeholder="Nombre del cliente"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
          />
          <input
            required
            placeholder="Teléfono"
            value={customerPhone}
            onChange={(e) => setCustomerPhone(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
          />
          <div className="grid grid-cols-3 gap-2">
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-xl border border-white/10 bg-white/5 px-2.5 py-2 text-xs text-stone-100"
            />
            <input
              type="time"
              required
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="rounded-xl border border-white/10 bg-white/5 px-2.5 py-2 text-xs text-stone-100"
            />
            <input
              type="number"
              min={1}
              required
              value={partySize}
              onChange={(e) => setPartySize(Number(e.target.value))}
              className="rounded-xl border border-white/10 bg-white/5 px-2.5 py-2 text-xs text-stone-100"
            />
          </div>
          <select
            value={tableId}
            onChange={(e) => setTableId(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-sm text-stone-100"
          >
            <option value="">Asignar mesa al llegar</option>
            {tables.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.capacity}p - {t.zone})
              </option>
            ))}
          </select>
          <input
            placeholder="Observaciones (aniversario, alergias...)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
          />
          <button type="submit" className="w-full rounded-xl bg-amber-400 py-2.5 text-sm font-bold text-slate-950">
            Guardar reserva
          </button>
        </form>
      </Modal>
    </AdminLayout>
  );
};
