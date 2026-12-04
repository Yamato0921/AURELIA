import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Printer, RefreshCw, Power } from 'lucide-react';
import { APP_CONFIG } from '@/lib/supabase';

interface QRGeneratorProps {
  label: string;
  sublabel?: string;
  targetPath: string;
  isActive: boolean;
  onRegenerate?: () => void;
  onToggleActive?: () => void;
}

export const QRGenerator: React.FC<QRGeneratorProps> = ({
  label,
  sublabel,
  targetPath,
  isActive,
  onRegenerate,
  onToggleActive,
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');
  const fullUrl = `${APP_CONFIG.publicAppUrl}${targetPath}`;

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(fullUrl, {
      width: 320,
      margin: 2,
      color: {
        dark: '#0B1021',
        light: '#F8F6F2',
      },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [fullUrl]);

  const handleDownload = () => {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `QR-${label.replace(/\s+/g, '-')}.png`;
    link.click();
  };

  return (
    <div
      className={`glass-panel rounded-2xl p-4 flex flex-col items-center text-center transition-all ${
        !isActive ? 'opacity-55' : ''
      }`}
    >
      <div className="mb-2 flex w-full items-center justify-between text-left">
        <div>
          <p className="font-semibold text-stone-100">{label}</p>
          {sublabel && <p className="text-xs text-slate-400">{sublabel}</p>}
        </div>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
            isActive ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
          }`}
        >
          {isActive ? 'Activo' : 'Inactivo'}
        </span>
      </div>

      <div className="my-3 rounded-2xl bg-[#F8F6F2] p-2.5 shadow-inner">
        {dataUrl ? (
          <img src={dataUrl} alt={`Código QR ${label}`} className="h-36 w-36 rounded-lg" />
        ) : (
          <div className="h-36 w-36 animate-pulse rounded-lg bg-slate-300" />
        )}
      </div>

      <p className="w-full truncate rounded-lg bg-white/5 px-2 py-1 text-[11px] text-slate-300">{targetPath}</p>

      <div className="mt-3 grid w-full grid-cols-2 gap-2 no-print">
        <button
          type="button"
          onClick={handleDownload}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/10 px-2.5 py-2 text-xs font-medium text-stone-100 hover:bg-white/15"
        >
          <Download className="h-3.5 w-3.5" /> Descargar
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/10 px-2.5 py-2 text-xs font-medium text-stone-100 hover:bg-white/15"
        >
          <Printer className="h-3.5 w-3.5" /> Imprimir
        </button>
        {onRegenerate && (
          <button
            type="button"
            onClick={onRegenerate}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-500/20 px-2.5 py-2 text-xs font-medium text-indigo-200 hover:bg-indigo-500/30"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Regenerar
          </button>
        )}
        {onToggleActive && (
          <button
            type="button"
            onClick={onToggleActive}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500/15 px-2.5 py-2 text-xs font-medium text-amber-200 hover:bg-amber-500/25"
          >
            <Power className="h-3.5 w-3.5" /> {isActive ? 'Desactivar' : 'Activar'}
          </button>
        )}
      </div>
    </div>
  );
};
