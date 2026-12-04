import React, { useCallback, useEffect, useState } from 'react';
import { Plus, QrCode, Users } from 'lucide-react';
import { AdminLayout } from '@/components/ui/AdminLayout';
import { TableStatusIndicator } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { QRGenerator } from '@/components/ui/QRGenerator';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { catalogService } from '@/services/catalogService';
import { orderService } from '@/services/orderService';
import type { Order, RestaurantTable, TableQRCode } from '@/types/domain';
import { formatCurrency, getFriendlyErrorMessage } from '@/utils/format';

export const TablesQRPage: React.FC = () => {
  const { restaurant, branch, can } = useAuth();
  const { notify } = useToast();

  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [qrCodes, setQrCodes] = useState<TableQRCode[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [selectedTable, setSelectedTable] = useState<RestaurantTable | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const [newNumber, setNewNumber] = useState(21);
  const [newZone, setNewZone] = useState('Salón Principal');
  const [newCapacity, setNewCapacity] = useState(4);

  const loadData = useCallback(async () => {
    if (!branch?.id) return;
    try {
      const [{ tables: tbls, qrCodes: qrs }, ordRows] = await Promise.all([
        catalogService.fetchTablesAndQRs(branch.id),
        orderService.fetchBranchOrders(branch.id, ['PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'SERVED']),
      ]);
      setTables(tbls);
      setQrCodes(qrs);
      setOrders(ordRows);
      const maxNum = tbls.reduce((m, t) => Math.max(m, t.number), 0);
      setNewNumber(maxNum + 1);
    } catch (err) {
      notify('ERROR', 'Error cargando mesas y QR', getFriendlyErrorMessage(err));
    }
  }, [branch?.id, notify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreateTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurant?.id || !branch?.id) return;
    try {
      await catalogService.createTableWithQR(restaurant.id, branch.id, newNumber, newZone, newCapacity);
      notify('SUCCESS', `Mesa ${newNumber} creada con su QR`);
      setCreateOpen(false);
      await loadData();
    } catch (err) {
      notify('ERROR', 'No se pudo crear la mesa', getFriendlyErrorMessage(err));
    }
  };

  const handleRegenerateQR = async (qrId: string) => {
    try {
      await catalogService.regenerateQR(qrId);
      notify('SUCCESS', 'Código QR regenerado');
      await loadData();
    } catch (err) {
      notify('ERROR', 'Error regenerando QR', getFriendlyErrorMessage(err));
    }
  };

  const handleToggleQR = async (qr: TableQRCode) => {
    try {
      await catalogService.toggleQRStatus(qr.id, !qr.is_active);
      notify('INFO', qr.is_active ? 'QR desactivado' : 'QR activado');
      await loadData();
    } catch (err) {
      notify('ERROR', 'Error actualizando QR', getFriendlyErrorMessage(err));
    }
  };

  const tableOrder = selectedTable ? orders.find((o) => o.table_id === selectedTable.id) : null;

  return (
    <AdminLayout
      title="Mesas & Generador de QR"
      subtitle="Mapa operativo de mesas y códigos QR imprimibles por mesa y menú general"
      actions={
        can('products.write') && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950"
          >
            <Plus className="h-4 w-4" /> Nueva mesa
          </button>
        )
      }
    >
      <div className="space-y-8">
        {/* Mapa Visual */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
            Estado actual ({tables.length} mesas)
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
            {tables.map((tbl) => {
              const ord = orders.find((o) => o.table_id === tbl.id);
              return (
                <Card key={tbl.id} onClick={() => setSelectedTable(tbl)} className="p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-stone-100">{tbl.name}</span>
                    <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                      <Users className="h-3.5 w-3.5" /> {tbl.capacity}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">{tbl.zone}</p>
                  <TableStatusIndicator status={tbl.status} />
                  {ord && (
                    <p className="text-xs font-semibold text-amber-200 pt-1">
                      Pedido #{ord.order_number} · {formatCurrency(ord.total, restaurant?.currency)}
                    </p>
                  )}
                </Card>
              );
            })}
          </div>
        </section>

        {/* Códigos QR */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-amber-200 flex items-center gap-2">
            <QrCode className="h-4 w-4" /> Códigos QR Vinculados ({qrCodes.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {qrCodes.map((qr) => (
              <QRGenerator
                key={qr.id}
                label={qr.is_general_menu ? 'Menú General' : qr.table?.name || 'Mesa'}
                sublabel={qr.is_general_menu ? 'Carta digital sin mesa' : qr.table?.zone}
                targetPath={qr.is_general_menu ? '/t/menu' : `/t/${qr.table?.number ?? qr.token}`}
                isActive={qr.is_active}
                onRegenerate={can('products.write') ? () => handleRegenerateQR(qr.id) : undefined}
                onToggleActive={can('products.write') ? () => handleToggleQR(qr) : undefined}
              />
            ))}
          </div>
        </section>
      </div>

      {/* Modal Detalle de Mesa */}
      <Modal
        open={Boolean(selectedTable)}
        onClose={() => setSelectedTable(null)}
        title={selectedTable?.name || ''}
        subtitle={selectedTable ? `${selectedTable.zone} · Capacidad ${selectedTable.capacity} personas` : undefined}
      >
        {selectedTable && (
          <div className="space-y-4">
            <TableStatusIndicator status={selectedTable.status} />
            {tableOrder ? (
              <div className="rounded-2xl bg-white/5 p-4 space-y-2 text-sm">
                <p className="font-semibold text-amber-200">Pedido activo #{tableOrder.order_number}</p>
                {tableOrder.items?.map((i) => (
                  <div key={i.id} className="flex justify-between text-slate-200">
                    <span>
                      {i.quantity}× {i.product_name}
                    </span>
                    <span>{formatCurrency(i.line_total, restaurant?.currency)}</span>
                  </div>
                ))}
                <div className="flex justify-between font-bold text-stone-100 border-t border-white/10 pt-2">
                  <span>Total</span>
                  <span>{formatCurrency(tableOrder.total, restaurant?.currency)}</span>
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-400">Esta mesa no tiene pedido activo en este momento.</p>
            )}
          </div>
        )}
      </Modal>

      {/* Modal Crear Mesa */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Agregar nueva mesa">
        <form onSubmit={handleCreateTable} className="space-y-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Número de mesa</label>
            <input
              type="number"
              min={1}
              required
              value={newNumber}
              onChange={(e) => setNewNumber(Number(e.target.value))}
              className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Zona</label>
            <input
              required
              value={newZone}
              onChange={(e) => setNewZone(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Capacidad (personas)</label>
            <input
              type="number"
              min={1}
              max={24}
              required
              value={newCapacity}
              onChange={(e) => setNewCapacity(Number(e.target.value))}
              className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-xl bg-amber-400 py-2.5 text-sm font-bold text-slate-950"
          >
            Crear mesa y generar QR
          </button>
        </form>
      </Modal>
    </AdminLayout>
  );
};
