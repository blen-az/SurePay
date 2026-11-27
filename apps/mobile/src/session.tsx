import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, processLock, type Session } from '@supabase/supabase-js';
import { hostedSupabase, requestApi } from '@nps/shared';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const config = url || key ? { url, key } : hostedSupabase;
export const client = config.url && config.key ? createClient(config.url, config.key, {
  auth: { storage: AsyncStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, lock: processLock },
}) : null;

export const api = client ? requestApi(client) : null;
const SessionContext = createContext<Session | null | undefined>(undefined);
export const useSession = () => useContext(SessionContext);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(client ? undefined : null);
  useEffect(() => {
    if (!client) return;
    const activeClient = client;
    const { data } = activeClient.auth.onAuthStateChange((_event, next) => setSession(next));
    const updateRefresh = (state: string) => {
      if (state === 'active') void activeClient.auth.startAutoRefresh();
      else void activeClient.auth.stopAutoRefresh();
    };
    updateRefresh(AppState.currentState);
    const subscription = AppState.addEventListener('change', updateRefresh);
    return () => {
      data.subscription.unsubscribe();
      subscription.remove();
      void activeClient.auth.stopAutoRefresh();
    };
  }, []);
  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}
