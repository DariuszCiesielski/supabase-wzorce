/**
 * React AuthProvider with Supabase
 *
 * Provides authentication context to the entire app:
 * - Current user state
 * - Admin role detection
 * - Loading state
 * - Auth event handling (sign in, sign out, token refresh)
 *
 * Usage: Wrap your app layout with <AuthProvider>
 */

"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase-client";
import type { User, Session } from "@supabase/supabase-js";

// =============================================================
// Types
// =============================================================

interface AuthUser extends User {
  isAdmin: boolean;
}

interface AuthContextType {
  user: AuthUser | null;
  session: Session | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

// =============================================================
// Context
// =============================================================

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  loading: true,
  signOut: async () => {},
});

// =============================================================
// Provider
// =============================================================

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  const supabase = createBrowserSupabaseClient();

  // Check admin role
  const checkAdminRole = async (authUser: User): Promise<boolean> => {
    try {
      const { data } = await supabase.rpc("is_admin");
      return data === true;
    } catch {
      return false;
    }
  };

  // Handle auth state
  const handleAuthChange = async (
    newSession: Session | null
  ): Promise<void> => {
    if (newSession?.user) {
      const isAdmin = await checkAdminRole(newSession.user);
      setUser({ ...newSession.user, isAdmin });
      setSession(newSession);
    } else {
      setUser(null);
      setSession(null);
    }
    setLoading(false);
  };

  useEffect(() => {
    // Get initial session
    supabase.auth.getSession().then(({ data: { session: initialSession } }) => {
      handleAuthChange(initialSession);
    });

    // Listen for auth changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      handleAuthChange(newSession);
    });

    return () => {
      subscription.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sign out
  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
  };

  return (
    <AuthContext.Provider value={{ user, session, loading, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

// =============================================================
// Hook
// =============================================================

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

// =============================================================
// Usage in components
// =============================================================

// function Dashboard() {
//   const { user, loading, signOut } = useAuth()
//
//   if (loading) return <Spinner />
//   if (!user) return <Redirect to="/login" />
//
//   return (
//     <div>
//       <p>Welcome, {user.email}</p>
//       {user.isAdmin && <AdminPanel />}
//       <button onClick={signOut}>Sign Out</button>
//     </div>
//   )
// }
