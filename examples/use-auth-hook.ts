/**
 * useAuth() Custom Hook
 *
 * Standalone hook (alternative to AuthProvider context).
 * Use when you don't need a global provider — e.g., single-page apps
 * or when only specific components need auth state.
 *
 * For most apps, prefer AuthProvider (auth-provider.tsx) instead.
 */

import { useEffect, useState, useCallback } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase-client";
import type { User, Session } from "@supabase/supabase-js";

// =============================================================
// Types
// =============================================================

interface AuthState {
  user: User | null;
  session: Session | null;
  isAdmin: boolean;
  loading: boolean;
  error: string | null;
}

interface UseAuthReturn extends AuthState {
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signInWithOAuth: (provider: "google" | "github" | "discord") => Promise<void>;
  signInWithMagicLink: (email: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
}

// =============================================================
// Hook
// =============================================================

export function useAuth(): UseAuthReturn {
  const [state, setState] = useState<AuthState>({
    user: null,
    session: null,
    isAdmin: false,
    loading: true,
    error: null,
  });

  const supabase = createBrowserSupabaseClient();

  // Check admin role
  const checkAdmin = useCallback(async (): Promise<boolean> => {
    try {
      const { data } = await supabase.rpc("is_admin");
      return data === true;
    } catch {
      return false;
    }
  }, [supabase]);

  // Initialize auth state
  useEffect(() => {
    const initAuth = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (session?.user) {
        const isAdmin = await checkAdmin();
        setState({
          user: session.user,
          session,
          isAdmin,
          loading: false,
          error: null,
        });
      } else {
        setState((prev) => ({ ...prev, loading: false }));
      }
    };

    initAuth();

    // Listen for auth changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (session?.user) {
        const isAdmin = await checkAdmin();
        setState({
          user: session.user,
          session,
          isAdmin,
          loading: false,
          error: null,
        });
      } else {
        setState({
          user: null,
          session: null,
          isAdmin: false,
          loading: false,
          error: null,
        });
      }
    });

    return () => subscription.unsubscribe();
  }, [supabase, checkAdmin]);

  // ---------------------------------------------------------
  // Auth methods
  // ---------------------------------------------------------

  const signInWithEmail = async (email: string, password: string) => {
    setState((prev) => ({ ...prev, error: null, loading: true }));
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) {
      setState((prev) => ({ ...prev, error: error.message, loading: false }));
    }
  };

  const signInWithOAuth = async (
    provider: "google" | "github" | "discord"
  ) => {
    setState((prev) => ({ ...prev, error: null }));
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    if (error) {
      setState((prev) => ({ ...prev, error: error.message }));
    }
  };

  const signInWithMagicLink = async (email: string) => {
    setState((prev) => ({ ...prev, error: null }));
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    if (error) {
      setState((prev) => ({ ...prev, error: error.message }));
    }
  };

  const signUp = async (email: string, password: string) => {
    setState((prev) => ({ ...prev, error: null, loading: true }));
    const { error } = await supabase.auth.signUp({ email, password });
    if (error) {
      setState((prev) => ({ ...prev, error: error.message, loading: false }));
    }
  };

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      setState((prev) => ({ ...prev, error: error.message }));
    }
  };

  const resetPassword = async (email: string) => {
    setState((prev) => ({ ...prev, error: null }));
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) {
      setState((prev) => ({ ...prev, error: error.message }));
    }
  };

  return {
    ...state,
    signInWithEmail,
    signInWithOAuth,
    signInWithMagicLink,
    signUp,
    signOut,
    resetPassword,
  };
}

// =============================================================
// Usage
// =============================================================

// function LoginPage() {
//   const { user, loading, error, signInWithEmail, signInWithOAuth } = useAuth()
//
//   if (loading) return <Spinner />
//   if (user) return <Redirect to="/dashboard" />
//
//   return (
//     <div>
//       {error && <p className="error">{error}</p>}
//       <button onClick={() => signInWithOAuth('google')}>
//         Sign in with Google
//       </button>
//       <form onSubmit={(e) => {
//         e.preventDefault()
//         signInWithEmail(email, password)
//       }}>
//         ...
//       </form>
//     </div>
//   )
// }
