import { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import { getSupabaseClient } from '../services/supabaseClient';

const DEMO_MODE_KEY = 'billvault_demo_mode';

function readDemoFlag() {
  try {
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(DEMO_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeDemoFlag(enabled) {
  try {
    if (typeof sessionStorage === 'undefined') return;
    if (enabled) {
      sessionStorage.setItem(DEMO_MODE_KEY, '1');
    } else {
      sessionStorage.removeItem(DEMO_MODE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const client = getSupabaseClient();
  const isConfigured = Boolean(client);

  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(() => Boolean(client));
  const [isDemoMode, setIsDemoMode] = useState(() => (client ? readDemoFlag() : true));

  useEffect(() => {
    if (!client) {
      return undefined;
    }

    let isMounted = true;

    client.auth
      .getSession()
      .then(({ data }) => {
        if (!isMounted) return;
        const nextSession = data?.session ?? null;
        setSession(nextSession);
        if (nextSession?.user) {
          writeDemoFlag(false);
          setIsDemoMode(false);
        }
        setAuthLoading(false);
      })
      .catch(() => {
        if (!isMounted) return;
        setAuthLoading(false);
      });

    const { data: authListener } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (!isMounted) return;
      setSession(nextSession ?? null);
      if (nextSession?.user) {
        writeDemoFlag(false);
        setIsDemoMode(false);
      }
      setAuthLoading(false);
    });

    return () => {
      isMounted = false;
      authListener?.subscription?.unsubscribe();
    };
  }, [client]);

  const enterDemoMode = useCallback(() => {
    writeDemoFlag(true);
    setIsDemoMode(true);
  }, []);

  const exitDemoMode = useCallback(() => {
    writeDemoFlag(false);
    setIsDemoMode(false);
  }, []);

  const signIn = useCallback(
    async ({ email, password }) => {
      if (!client) {
        enterDemoMode();
        return { user: null, session: null, localFallback: true };
      }
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) {
        throw new Error(error.message || 'Unable to sign in. Please check your credentials.');
      }
      writeDemoFlag(false);
      setIsDemoMode(false);
      setSession(data?.session ?? null);
      return { user: data?.user ?? null, session: data?.session ?? null, localFallback: false };
    },
    [client, enterDemoMode]
  );

  const signUp = useCallback(
    async ({ email, password, businessName }) => {
      if (!client) {
        enterDemoMode();
        return {
          user: null,
          session: null,
          requiresEmailConfirmation: false,
          localFallback: true,
        };
      }
      const redirectTo =
        typeof window !== 'undefined' && window.location?.origin
          ? `${window.location.origin}/auth`
          : undefined;

      const { data, error } = await client.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: redirectTo,
          data: {
            business_name: businessName || '',
          },
        },
      });
      if (error) {
        throw new Error(error.message || 'Unable to create account.');
      }

      const nextSession = data?.session ?? null;
      if (nextSession) {
        writeDemoFlag(false);
        setIsDemoMode(false);
        setSession(nextSession);
      }

      return {
        user: data?.user ?? null,
        session: nextSession,
        requiresEmailConfirmation: Boolean(data?.user && !nextSession),
        localFallback: false,
      };
    },
    [client, enterDemoMode]
  );

  const signOut = useCallback(async () => {
    writeDemoFlag(false);
    setIsDemoMode(false);
    if (client) {
      const { error } = await client.auth.signOut();
      if (error) {
        throw new Error(error.message || 'Failed to sign out.');
      }
      setSession(null);
    }
  }, [client]);

  const user = session?.user ?? null;
  const isCloudMode = Boolean(client && user);
  const isAuthenticated = isCloudMode || isDemoMode || !isConfigured;

  const value = useMemo(
    () => ({
      user,
      session,
      authLoading,
      isConfigured,
      isDemoMode,
      isCloudMode,
      isAuthenticated,
      enterDemoMode,
      exitDemoMode,
      signIn,
      signUp,
      signOut,
    }),
    [
      user,
      session,
      authLoading,
      isConfigured,
      isDemoMode,
      isCloudMode,
      isAuthenticated,
      enterDemoMode,
      exitDemoMode,
      signIn,
      signUp,
      signOut,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

const FALLBACK_AUTH = {
  user: null,
  session: null,
  authLoading: false,
  isConfigured: false,
  isDemoMode: true,
  isCloudMode: false,
  isAuthenticated: true,
  enterDemoMode: () => {},
  exitDemoMode: () => {},
  signIn: async () => ({ user: null, session: null, localFallback: true }),
  signUp: async () => ({
    user: null,
    session: null,
    requiresEmailConfirmation: false,
    localFallback: true,
  }),
  signOut: async () => {},
};

// eslint-disable-next-line react-refresh/only-export-components -- hook is exported next to its provider on purpose
export function useAuth() {
  return useContext(AuthContext) ?? FALLBACK_AUTH;
}
