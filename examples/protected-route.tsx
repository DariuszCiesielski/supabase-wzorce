/**
 * ProtectedRoute Component
 *
 * Wraps pages/components that require authentication.
 * Redirects to login if user is not authenticated.
 * Optionally requires admin role.
 *
 * Usage:
 *   <ProtectedRoute>
 *     <Dashboard />
 *   </ProtectedRoute>
 *
 *   <ProtectedRoute requireAdmin>
 *     <AdminPanel />
 *   </ProtectedRoute>
 */

"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "./auth-provider";

// =============================================================
// Types
// =============================================================

interface ProtectedRouteProps {
  children: ReactNode;
  /** Require admin role */
  requireAdmin?: boolean;
  /** Custom redirect path (default: /login) */
  redirectTo?: string;
  /** Custom loading component */
  fallback?: ReactNode;
}

// =============================================================
// Component
// =============================================================

export function ProtectedRoute({
  children,
  requireAdmin = false,
  redirectTo = "/login",
  fallback,
}: ProtectedRouteProps) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;

    // Not authenticated — redirect to login
    if (!user) {
      router.replace(redirectTo);
      return;
    }

    // Requires admin but user is not admin
    if (requireAdmin && !user.isAdmin) {
      router.replace("/");
      return;
    }
  }, [user, loading, requireAdmin, redirectTo, router]);

  // Loading state
  if (loading) {
    return fallback ?? <DefaultLoadingSpinner />;
  }

  // Not authenticated
  if (!user) {
    return null;
  }

  // Requires admin but user is not admin
  if (requireAdmin && !user.isAdmin) {
    return null;
  }

  // Authorized — render children
  return <>{children}</>;
}

// =============================================================
// Default loading spinner
// =============================================================

function DefaultLoadingSpinner() {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        minHeight: "100vh",
      }}
    >
      <div
        style={{
          width: 32,
          height: 32,
          border: "3px solid #e5e7eb",
          borderTopColor: "#3b82f6",
          borderRadius: "50%",
          animation: "spin 0.6s linear infinite",
        }}
      />
      <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
    </div>
  );
}

// =============================================================
// Alternative: Server-side protection (middleware.ts)
// =============================================================

// For Next.js App Router, you can also protect routes in middleware:
//
// // middleware.ts
// import { createServerClient } from '@supabase/ssr'
// import { NextResponse, type NextRequest } from 'next/server'
//
// export async function middleware(request: NextRequest) {
//   const response = NextResponse.next()
//   const supabase = createServerClient(
//     process.env.NEXT_PUBLIC_SUPABASE_URL!,
//     process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
//     {
//       cookies: {
//         getAll() { return request.cookies.getAll() },
//         setAll(cookiesToSet) {
//           cookiesToSet.forEach(({ name, value, options }) => {
//             response.cookies.set(name, value, options)
//           })
//         },
//       },
//     }
//   )
//
//   const { data: { user } } = await supabase.auth.getUser()
//
//   if (!user && request.nextUrl.pathname.startsWith('/dashboard')) {
//     return NextResponse.redirect(new URL('/login', request.url))
//   }
//
//   return response
// }
//
// export const config = {
//   matcher: ['/dashboard/:path*', '/admin/:path*'],
// }
