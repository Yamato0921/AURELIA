import React from 'react';
import type { OrderStatus, TableStatus, KitchenLoadState } from '@/types/domain';

type BadgeTone = 'gold' | 'indigo' | 'emerald' | 'amber' | 'rose' | 'slate' | 'violet';

const TONE_CLASSES: Record<BadgeTone, string> = {
  gold: 'bg-amber-400/15 text-amber-200 border-amber-400/35',
  indigo: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/35',
  emerald: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/35',
  amber: 'bg-amber-500/20 text-amber-200 border-amber-400/35',
  rose: 'bg-rose-500/20 text-rose-200 border-rose-400/35',
  slate: 'bg-slate-700/40 text-slate-200 border-slate-500/35',
  violet: 'bg-violet-500/20 text-violet-200 border-violet-400/35',
};

export const Badge: React.FC<{
  children: React.ReactNode;
  tone?: BadgeTone;
  className?: string;
}> = ({ children, tone = 'slate', className = '' }) => (
  <span
    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${TONE_CLASSES[tone]} ${className}`}
  >
    {children}
  </span>
);

const ORDER_STATUS_META: Record<OrderStatus, { label: string; tone: BadgeTone }> = {
  PENDING: { label: 'Pendiente', tone: 'amber' },
  CONFIRMED: { label: 'Confirmado', tone: 'indigo' },
  PREPARING: { label: 'Preparando', tone: 'violet' },
  READY: { label: 'Listo', tone: 'emerald' },
  SERVED: { label: 'Entregado', tone: 'gold' },
  COMPLETED: { label: 'Completado', tone: 'slate' },
  CANCELLED: { label: 'Cancelado', tone: 'rose' },
};

export const OrderStatusBadge: React.FC<{ status: OrderStatus }> = ({ status }) => {
  const meta = ORDER_STATUS_META[status];
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
};

const TABLE_STATUS_META: Record<TableStatus, { label: string; tone: BadgeTone; dot: string }> = {
  AVAILABLE: { label: 'Libre', tone: 'emerald', dot: 'bg-emerald-400' },
  OCCUPIED: { label: 'Ocupada', tone: 'indigo', dot: 'bg-indigo-400' },
  ORDERING: { label: 'Ordenando', tone: 'amber', dot: 'bg-amber-400' },
  PREPARING: { label: 'En cocina', tone: 'violet', dot: 'bg-violet-400' },
  WAITING_PAYMENT: { label: 'Pide cuenta', tone: 'rose', dot: 'bg-rose-400' },
  COMPLETED: { label: 'Cerrada', tone: 'slate', dot: 'bg-slate-400' },
};

export const TableStatusIndicator: React.FC<{ status: TableStatus }> = ({ status }) => {
  const meta = TABLE_STATUS_META[status];
  return (
    <Badge tone={meta.tone}>
      <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
      {meta.label}
    </Badge>
  );
};

export const KitchenLoadBadge: React.FC<{ state: KitchenLoadState }> = ({ state }) => {
  const toneMap: Record<KitchenLoadState, BadgeTone> = {
    NORMAL: 'emerald',
    MODERADA: 'indigo',
    'ALTA DEMANDA': 'amber',
    SATURADA: 'rose',
  };
  return <Badge tone={toneMap[state]}>Cocina: {state}</Badge>;
};
