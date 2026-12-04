import type { KitchenLoadState, Order } from '@/types/domain';

export interface KitchenLoadSummary {
  state: KitchenLoadState;
  pendingCount: number;
  preparingCount: number;
  delayedCount: number;
  estimatedWaitRange: string;
  avgMinutes: number;
}

export function calculateKitchenLoad(
  orders: Order[],
  kitchenStations = 4,
  capacityOrders = 10,
  nowMs = Date.now()
): KitchenLoadSummary {
  const pending = orders.filter((o) => o.status === 'PENDING' || o.status === 'CONFIRMED');
  const preparing = orders.filter((o) => o.status === 'PREPARING');
  const activeCount = pending.length + preparing.length;

  const delayedCount = [...pending, ...preparing].filter((o) => {
    const elapsedMin = (nowMs - new Date(o.created_at).getTime()) / 60000;
    return elapsedMin > (o.estimated_prep_minutes || 20);
  }).length;

  const loadRatio = activeCount / Math.max(1, capacityOrders);
  let state: KitchenLoadState = 'NORMAL';
  if (loadRatio >= 1.1 || delayedCount >= 3) state = 'SATURADA';
  else if (loadRatio >= 0.75) state = 'ALTA DEMANDA';
  else if (loadRatio >= 0.4) state = 'MODERADA';

  const baseMin = 12 + Math.round((activeCount / Math.max(1, kitchenStations)) * 4);
  const low = Math.max(8, baseMin);
  const high = low + 6;

  const completedWithTimes = orders.filter((o) => o.ready_at && o.created_at);
  const avgMinutes =
    completedWithTimes.length > 0
      ? Math.round(
          completedWithTimes.reduce(
            (sum, o) => sum + (new Date(o.ready_at!).getTime() - new Date(o.created_at).getTime()) / 60000,
            0
          ) / completedWithTimes.length
        )
      : baseMin;

  return {
    state,
    pendingCount: pending.length,
    preparingCount: preparing.length,
    delayedCount,
    estimatedWaitRange: `${low}–${high} minutos`,
    avgMinutes,
  };
}
