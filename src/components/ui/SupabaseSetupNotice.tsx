import React from 'react';
import { Database, KeyRound, Terminal } from 'lucide-react';
import { BrandLogo } from './BrandLogo';

export const SupabaseSetupNotice: React.FC = () => (
  <div className="min-h-dvh flex items-center justify-center p-4">
    <div className="glass-panel max-w-2xl w-full rounded-3xl p-8">
      <BrandLogo />
      <h1 className="mt-6 text-2xl font-bold text-stone-100">Conexión a Supabase requerida</h1>
      <p className="mt-2 text-sm text-slate-300 leading-relaxed">
        AURELIA opera con persistencia real, Row Level Security (RLS) y sincronización Realtime sobre PostgreSQL /
        Supabase. No utiliza datos simulados en frontend.
      </p>

      <div className="mt-6 space-y-4">
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4 flex gap-3">
          <KeyRound className="h-5 w-5 text-amber-300 shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-semibold text-stone-100">1. Configura tus variables de entorno</p>
            <p className="text-slate-400 mt-1">
              Copia <code className="text-amber-200">.env.example</code> como{' '}
              <code className="text-amber-200">.env</code> y completa{' '}
              <code className="text-amber-200">VITE_SUPABASE_URL</code> y{' '}
              <code className="text-amber-200">VITE_SUPABASE_ANON_KEY</code>.
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/5 p-4 flex gap-3">
          <Database className="h-5 w-5 text-indigo-300 shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-semibold text-stone-100">2. Ejecuta las migraciones y el seed inicial</p>
            <p className="text-slate-400 mt-1">
              Aplica los archivos de <code className="text-indigo-200">supabase/migrations/</code> en orden y luego{' '}
              <code className="text-indigo-200">supabase/seed.sql</code> para crear las 20 mesas, recetas, inventario y
              catálogo inicial de AURELIA.
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/5 p-4 flex gap-3">
          <Terminal className="h-5 w-5 text-emerald-300 shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-semibold text-stone-100">3. Reinicia el servidor de desarrollo</p>
            <p className="text-slate-400 mt-1">
              Ejecuta <code className="text-emerald-200">npm run dev</code> después de guardar tu archivo{' '}
              <code className="text-emerald-200">.env</code>.
            </p>
          </div>
        </div>
      </div>
    </div>
  </div>
);
