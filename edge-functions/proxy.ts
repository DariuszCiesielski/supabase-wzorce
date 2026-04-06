/**
 * API Proxy — Edge Function
 *
 * Proxies requests to external APIs, hiding API keys from the client.
 * Verifies Supabase auth before forwarding.
 *
 * Deploy: supabase functions deploy proxy
 * Secrets: supabase secrets set EXTERNAL_API_KEY=your-key-here
 *
 * Client usage:
 *   const { data } = await supabase.functions.invoke('proxy', {
 *     body: { action: 'generate', prompt: 'Hello' }
 *   })
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// =============================================================
// CORS Headers
// =============================================================

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
};

// =============================================================
// Auth verification
// =============================================================

async function verifyUser(req: Request) {
  const authHeader = req.headers.get("authorization");
  if (!authHeader) return null;

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { authorization: authHeader } } }
  );

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) return null;
  return user;
}

// =============================================================
// Rate limiting (simple in-memory, per-user)
// Resets when function cold-starts
// =============================================================

const rateLimits = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT = 60; // requests per window
const RATE_WINDOW = 60_000; // 1 minute in ms

function checkRateLimit(userId: string): boolean {
  const now = Date.now();
  const entry = rateLimits.get(userId);

  if (!entry || now > entry.resetAt) {
    rateLimits.set(userId, { count: 1, resetAt: now + RATE_WINDOW });
    return true;
  }

  if (entry.count >= RATE_LIMIT) {
    return false;
  }

  entry.count++;
  return true;
}

// =============================================================
// Handler
// =============================================================

Deno.serve(async (req: Request) => {
  // CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  // Only POST
  if (req.method !== "POST") {
    return new Response(
      JSON.stringify({ error: "Method not allowed" }),
      { status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  try {
    // Verify auth
    const user = await verifyUser(req);
    if (!user) {
      return new Response(
        JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Rate limit
    if (!checkRateLimit(user.id)) {
      return new Response(
        JSON.stringify({ error: "Rate limit exceeded. Try again later." }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Parse request
    const { action, ...params } = await req.json();

    // Route to handler
    let result: unknown;

    switch (action) {
      case "generate": {
        // Example: proxy to OpenAI
        const response = await fetch(
          "https://api.openai.com/v1/chat/completions",
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${Deno.env.get("OPENAI_API_KEY")}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model: params.model ?? "gpt-4o-mini",
              messages: [{ role: "user", content: params.prompt }],
              max_tokens: params.maxTokens ?? 1000,
            }),
          }
        );

        if (!response.ok) {
          const err = await response.text();
          console.error("OpenAI error:", err);
          throw new Error(`External API error: ${response.status}`);
        }

        result = await response.json();
        break;
      }

      case "search": {
        // Example: proxy to another API
        const response = await fetch(
          `https://api.example.com/search?q=${encodeURIComponent(params.query)}`,
          {
            headers: {
              Authorization: `Bearer ${Deno.env.get("EXTERNAL_API_KEY")}`,
            },
          }
        );

        if (!response.ok) {
          throw new Error(`Search API error: ${response.status}`);
        }

        result = await response.json();
        break;
      }

      default:
        return new Response(
          JSON.stringify({ error: `Unknown action: ${action}` }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
    }

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("Proxy error:", err);
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : "Internal error",
      }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

// =============================================================
// Client-side usage:
// =============================================================

// // Using supabase.functions.invoke (recommended)
// const { data, error } = await supabase.functions.invoke('proxy', {
//   body: {
//     action: 'generate',
//     prompt: 'Write a haiku about databases',
//     model: 'gpt-4o-mini',
//   },
// })
//
// // Using fetch directly
// const response = await fetch(
//   `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/proxy`,
//   {
//     method: 'POST',
//     headers: {
//       'Authorization': `Bearer ${session.access_token}`,
//       'Content-Type': 'application/json',
//     },
//     body: JSON.stringify({ action: 'generate', prompt: 'Hello' }),
//   }
// )
