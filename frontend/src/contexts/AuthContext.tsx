import { createContext, useContext, useEffect, useState, useCallback, ReactNode } from 'react';
import type { User, Session, AuthError } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  signInWithMagicLink: (email: string, redirectParams?: Record<string, string>) => Promise<{ error: AuthError | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  // Clear auth state locally without server call
  const clearAuthState = useCallback(() => {
    setUser(null);
    setSession(null);
  }, []);

  // Sign out - try server logout, but always clear local state
  const signOut = useCallback(async () => {
    // Always clear local state first
    clearAuthState();

    // Try to sign out from server (ignore errors - session might already be invalid)
    try {
      await supabase.auth.signOut({ scope: 'local' });
    } catch {
      // Ignore - we've already cleared local state
    }
  }, [clearAuthState]);

  useEffect(() => {
    // Get initial session
    const initAuth = async () => {
      try {
        const { data, error } = await supabase.auth.getSession();

        if (error) {
          console.error('[Auth] Error getting session:', error.message);
          clearAuthState();
          setLoading(false);
          return;
        }

        const currentSession = data.session;

        // Check if session exists and is not expired
        if (currentSession) {
          const expiresAt = currentSession.expires_at;
          const now = Math.floor(Date.now() / 1000);

          if (expiresAt && expiresAt < now) {
            clearAuthState();
            setLoading(false);
            return;
          }

          setSession(currentSession);
          setUser(currentSession.user);
        } else {
          clearAuthState();
        }

        setLoading(false);
      } catch (err) {
        console.error('[Auth] Error during init:', err);
        clearAuthState();
        setLoading(false);
      }
    };

    initAuth();

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, newSession) => {
        if (event === 'SIGNED_OUT' || !newSession) {
          clearAuthState();
        } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
          setSession(newSession);
          setUser(newSession.user);
        }
        setLoading(false);
      }
    );

    return () => subscription.unsubscribe();
  }, [clearAuthState]);

  const signInWithMagicLink = async (email: string, redirectParams?: Record<string, string>) => {
    const redirectUrl = new URL(import.meta.env.VITE_APP_URL || window.location.origin);

    if (redirectParams) {
      Object.entries(redirectParams).forEach(([key, value]) => {
        redirectUrl.searchParams.set(key, value);
      });
    }

    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: redirectUrl.toString() }
    });
    return { error };
  };

  const value: AuthContextType = {
    user,
    session,
    loading,
    signInWithMagicLink,
    signOut,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}
