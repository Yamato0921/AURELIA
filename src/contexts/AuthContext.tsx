import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { Branch, Restaurant, UserProfile } from '@/types/domain';
import { hasPermission, type PermissionCode } from '@/utils/permissions';

interface AuthContextValue {
  session: Session | null;
  profile: UserProfile | null;
  restaurant: Restaurant | null;
  branch: Branch | null;
  branches: Branch[];
  loading: boolean;
  isOnline: boolean;
  isConfigured: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  switchBranch: (branchId: string) => void;
  can: (permission: PermissionCode) => boolean;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [activeBranchId, setActiveBranchId] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isOnline, setIsOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const loadUserWorkspace = useCallback(async (userId: string) => {
    if (!supabase) return;
    const { data: userRow, error: userErr } = await supabase
      .from('users')
      .select('*')
      .eq('id', userId)
      .eq('is_active', true)
      .maybeSingle();

    if (userErr || !userRow) {
      setProfile(null);
      setRestaurant(null);
      setBranches([]);
      return;
    }

    const typedProfile = userRow as UserProfile;
    setProfile(typedProfile);

    const [{ data: restData }, { data: branchRows }] = await Promise.all([
      supabase.from('restaurants').select('*').eq('id', typedProfile.restaurant_id).single(),
      supabase
        .from('branches')
        .select('*')
        .eq('restaurant_id', typedProfile.restaurant_id)
        .eq('is_active', true)
        .order('is_main', { ascending: false }),
    ]);

    if (restData) setRestaurant(restData as Restaurant);
    const list = (branchRows ?? []) as Branch[];
    setBranches(list);
    setActiveBranchId((prev) => prev || typedProfile.branch_id || list[0]?.id || null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    const { data } = await supabase.auth.getSession();
    setSession(data.session);
    if (data.session?.user) {
      await loadUserWorkspace(data.session.user.id);
    } else {
      setProfile(null);
      setRestaurant(null);
      setBranches([]);
    }
    setLoading(false);
  }, [loadUserWorkspace]);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    refreshProfile();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession?.user) {
        void loadUserWorkspace(nextSession.user.id);
      } else {
        setProfile(null);
        setRestaurant(null);
        setBranches([]);
      }
    });

    return () => sub.subscription.unsubscribe();
  }, [loadUserWorkspace, refreshProfile]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      if (!supabase) {
        throw new Error('Configura Supabase en .env antes de iniciar sesión.');
      }
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (data.user) {
        await loadUserWorkspace(data.user.id);
      }
    },
    [loadUserWorkspace]
  );

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setRestaurant(null);
    setBranches([]);
  }, []);

  const switchBranch = useCallback((branchId: string) => {
    setActiveBranchId(branchId);
  }, []);

  const can = useCallback(
    (permission: PermissionCode) => hasPermission(profile?.role_code, permission),
    [profile?.role_code]
  );

  const branch = branches.find((b) => b.id === activeBranchId) ?? branches[0] ?? null;

  return (
    <AuthContext.Provider
      value={{
        session,
        profile,
        restaurant,
        branch,
        branches,
        loading,
        isOnline,
        isConfigured: isSupabaseConfigured,
        signIn,
        signOut,
        switchBranch,
        can,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe usarse dentro de AuthProvider');
  }
  return ctx;
}
