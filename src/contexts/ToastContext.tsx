import React, { createContext, useCallback, useContext, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';

export type ToastType = 'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR';

interface ToastMessage {
  id: string;
  type: ToastType;
  title: string;
  description?: string;
}

interface ToastContextValue {
  notify: (type: ToastType, title: string, description?: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (type: ToastType, title: string, description?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-4), { id, type, title, description }]);
      window.setTimeout(() => dismiss(id), 4800);
    },
    [dismiss]
  );

  const styles: Record<ToastType, { border: string; icon: React.ReactNode }> = {
    INFO: {
      border: 'border-indigo-400/35 bg-slate-900/95',
      icon: <Info className="h-5 w-5 text-indigo-300 shrink-0" />,
    },
    SUCCESS: {
      border: 'border-emerald-400/35 bg-slate-900/95',
      icon: <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />,
    },
    WARNING: {
      border: 'border-amber-400/40 bg-slate-900/95',
      icon: <AlertTriangle className="h-5 w-5 text-amber-300 shrink-0" />,
    },
    ERROR: {
      border: 'border-rose-500/45 bg-slate-900/95',
      icon: <AlertCircle className="h-5 w-5 text-rose-400 shrink-0" />,
    },
  };

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-[100] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2.5 no-print"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`flex items-start gap-3 rounded-2xl border p-3.5 shadow-2xl backdrop-blur-md transition-all ${styles[t.type].border}`}
          >
            {styles[t.type].icon}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-stone-100">{t.title}</p>
              {t.description && <p className="mt-0.5 text-xs text-slate-300">{t.description}</p>}
            </div>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label="Cerrar notificación"
              className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast debe usarse dentro de ToastProvider');
  }
  return ctx;
}
