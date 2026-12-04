import React from 'react';

export const Card: React.FC<{
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}> = ({ children, className = '', onClick }) => (
  <div
    onClick={onClick}
    className={`glass-panel rounded-2xl p-5 transition-all duration-200 ${
      onClick ? 'cursor-pointer hover:border-amber-300/35 hover:translate-y-[-1px]' : ''
    } ${className}`}
  >
    {children}
  </div>
);

export const StatCard: React.FC<{
  label: string;
  value: string | number;
  hint?: string;
  icon?: React.ReactNode;
  accent?: 'gold' | 'emerald' | 'rose' | 'indigo';
}> = ({ label, value, hint, icon, accent = 'indigo' }) => {
  const accentRing = {
    gold: 'from-amber-400/20 to-amber-500/5 border-amber-400/25',
    emerald: 'from-emerald-400/20 to-emerald-500/5 border-emerald-400/25',
    rose: 'from-rose-400/20 to-rose-500/5 border-rose-400/25',
    indigo: 'from-indigo-400/20 to-violet-500/5 border-indigo-400/25',
  }[accent];

  return (
    <div className={`rounded-2xl border bg-gradient-to-br p-5 backdrop-blur-md ${accentRing}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">{label}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-stone-100">{value}</p>
          {hint && <p className="mt-1 text-xs text-slate-300">{hint}</p>}
        </div>
        {icon && (
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/5 text-amber-200">
            {icon}
          </div>
        )}
      </div>
    </div>
  );
};

export const SkeletonBlock: React.FC<{ className?: string }> = ({ className = 'h-24 w-full' }) => (
  <div className={`animate-pulse rounded-2xl bg-white/5 ${className}`} />
);

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="glass-panel flex flex-col items-center justify-center rounded-2xl px-6 py-12 text-center">
    <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/15 text-amber-200">
      {icon}
    </div>
    <h3 className="text-base font-semibold text-stone-100">{title}</h3>
    <p className="mt-1 max-w-md text-sm text-slate-400">{description}</p>
    {action && <div className="mt-5">{action}</div>}
  </div>
);
