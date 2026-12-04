import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Lock, Mail, QrCode, ArrowRight, Shield } from 'lucide-react';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { SupabaseSetupNotice } from '@/components/ui/SupabaseSetupNotice';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { getDefaultRouteForRole } from '@/utils/permissions';
import { getFriendlyErrorMessage } from '@/utils/format';

const loginSchema = z.object({
  email: z.string().email('Ingresa un correo electrónico válido'),
  password: z.string().min(6, 'La contraseña debe tener al menos 6 caracteres'),
});

type LoginForm = z.infer<typeof loginSchema>;

export const LoginPage: React.FC = () => {
  const { isConfigured, session, profile, signIn } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  });

  if (!isConfigured) {
    return <SupabaseSetupNotice />;
  }

  if (session && profile) {
    return <Navigate to={getDefaultRouteForRole(profile.role_code)} replace />;
  }

  const onSubmit = async (values: LoginForm) => {
    setSubmitting(true);
    try {
      await signIn(values.email, values.password);
      notify('SUCCESS', 'Bienvenido a AURELIA', 'Sesión verificada correctamente.');
      navigate('/admin');
    } catch (error) {
      notify('ERROR', 'No fue posible iniciar sesión', getFriendlyErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <BrandLogo />
          <h1 className="mt-6 text-2xl font-semibold text-stone-100">Acceso Operativo &amp; Gerencial</h1>
          <p className="mt-1 text-sm text-slate-400">
            Ingresa con tu cuenta de Administrador, Gerente, Caja, Mesero o Cocina
          </p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="glass-panel rounded-3xl p-6 sm:p-8 space-y-4">
          <div>
            <label htmlFor="email" className="block text-xs font-medium text-slate-300 mb-1.5">
              Correo electrónico
            </label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="admin@aurelia.co"
                {...register('email')}
                className="w-full rounded-xl border border-white/10 bg-white/5 pl-10 pr-4 py-2.5 text-sm text-stone-100 placeholder:text-slate-500 focus:border-amber-400/50 focus:outline-none"
              />
            </div>
            {errors.email && <p className="mt-1 text-xs text-rose-400">{errors.email.message}</p>}
          </div>

          <div>
            <label htmlFor="password" className="block text-xs font-medium text-slate-300 mb-1.5">
              Contraseña
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                placeholder="••••••••"
                {...register('password')}
                className="w-full rounded-xl border border-white/10 bg-white/5 pl-10 pr-4 py-2.5 text-sm text-stone-100 placeholder:text-slate-500 focus:border-amber-400/50 focus:outline-none"
              />
            </div>
            {errors.password && <p className="mt-1 text-xs text-rose-400">{errors.password.message}</p>}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 via-amber-300 to-amber-500 px-4 py-3 text-sm font-semibold text-slate-950 shadow-lg shadow-amber-500/20 hover:brightness-105 disabled:opacity-60 transition"
          >
            {submitting ? 'Verificando...' : 'Ingresar al sistema'}
            <ArrowRight className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-2 rounded-xl bg-indigo-500/10 border border-indigo-400/20 p-3 text-xs text-indigo-200">
            <Shield className="h-4 w-4 shrink-0 text-amber-300" />
            <span>Permisos validados por Supabase Auth + Row Level Security (RLS).</span>
          </div>
        </form>

        <div className="glass-panel rounded-2xl p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-medium text-stone-100">¿Eres comensal en mesa?</p>
              <p className="text-xs text-slate-400">Accede sin registro al menú digital</p>
            </div>
          </div>
          <Link
            to="/t/12"
            className="rounded-xl border border-amber-300/35 bg-amber-400/15 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-400/25"
          >
            Abrir Mesa 12
          </Link>
        </div>
      </div>
    </div>
  );
};
