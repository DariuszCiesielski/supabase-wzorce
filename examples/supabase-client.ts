/**
 * Supabase Client Setup
 *
 * Two clients for different contexts:
 * - Browser client: used in React components (uses anon key)
 * - Server client: used in API routes, server components (uses cookies for auth)
 *
 * NEVER use service role key in browser client.
 */

import { createBrowserClient } from "@supabase/ssr";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@/types/database";

// =============================================================
// Browser Client (React components, client-side)
// =============================================================

export function createBrowserSupabaseClient() {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}

// =============================================================
// Server Client (API routes, server components, middleware)
// =============================================================

export async function createServerSupabaseClient() {
  const cookieStore = await cookies();

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Ignore errors in server components (read-only)
          }
        },
      },
    }
  );
}

// =============================================================
// Service Client (admin operations, bypasses RLS)
// Use ONLY in server-side code: API routes, webhooks, cron
// =============================================================

import { createClient } from "@supabase/supabase-js";

export function createServiceClient() {
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );
}

// =============================================================
// Usage examples
// =============================================================

// In a React component:
// const supabase = createBrowserSupabaseClient()
// const { data } = await supabase.from('projects').select('*')

// In a server component or API route:
// const supabase = await createServerSupabaseClient()
// const { data: { user } } = await supabase.auth.getUser()

// In a webhook handler (bypassing RLS):
// const supabase = createServiceClient()
// const { data } = await supabase.from('projects').select('*') // sees ALL rows
