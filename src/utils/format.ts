export function formatCurrency(value: number, currency = 'COP'): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency,
    maximumFractionDigits: currency === 'COP' ? 0 : 2,
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatTimeAgo(isoDate: string, nowMs = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(isoDate).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} min`;
  const hours = Math.floor(mins / 60);
  return `${hours}h ${mins % 60}m`;
}

export function formatClockTime(isoDate: string): string {
  return new Date(isoDate).toLocaleTimeString('es-CO', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getFriendlyErrorMessage(error: unknown, fallback = 'Ocurrió un error inesperado.'): string {
  if (!error) return fallback;
  const raw =
    typeof error === 'string'
      ? error
      : error instanceof Error
        ? error.message
        : typeof (error as { message?: string }).message === 'string'
          ? (error as { message: string }).message
          : '';

  if (raw.includes('23505')) {
    return 'Ya existe un registro con ese identificador o código.';
  }
  if (raw.includes('23503')) {
    return 'No se puede completar la acción porque hay registros relacionados.';
  }
  if (raw.includes('Stock insuficiente')) {
    return raw;
  }
  if (raw.includes('permiso') || raw.includes('denegado') || raw.includes('42501')) {
    return 'No tienes permisos para realizar esta acción.';
  }
  if (raw.includes('Failed to fetch') || raw.includes('NetworkError')) {
    return 'Sin conexión con el servidor. Verifica tu red e inténtalo de nuevo.';
  }

  return raw || fallback;
}
