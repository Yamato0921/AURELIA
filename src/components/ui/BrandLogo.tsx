import React from 'react';
import { Sparkles } from 'lucide-react';

interface BrandLogoProps {
  compact?: boolean;
  subtitle?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ compact = false, subtitle = 'Cocina & Experiencias' }) => {
  return (
    <div className="flex items-center gap-3 select-none">
      <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#1E1B4B] via-[#312E81] to-[#4C1D95] border border-amber-300/35 shadow-lg shadow-indigo-950/60">
        <span className="font-display text-xl font-bold tracking-wider text-amber-200">A</span>
        <Sparkles className="absolute -right-1 -top-1 h-3.5 w-3.5 text-amber-300" />
      </div>
      {!compact && (
        <div className="leading-tight">
          <div className="font-display text-xl font-semibold tracking-[0.18em] aurelia-gradient-text">
            AURELIA
          </div>
          <div className="text-[11px] font-medium tracking-wider text-slate-400 uppercase">{subtitle}</div>
        </div>
      )}
    </div>
  );
};
