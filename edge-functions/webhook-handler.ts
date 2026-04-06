/**
 * Generic Webhook Handler — Edge Function
 *
 * Receives webhooks from external services with HMAC signature verification.
 * Stores events in Supabase for processing.
 *
 * Deploy: supabase functions deploy webhook-handler
 * Secret: supabase secrets set WEBHOOK_SECRET=your-secret-here
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const WEBHOOK_SECRET = Deno.env.get("WEBHOOK_SECRET")!;

// =============================================================
// HMAC Signature Verification
// =============================================================

async function verifyHmacSignature(
  body: string,
  signature: string | null,
  secret: string
): Promise<boolean> {
  if (!signature) return false;

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(body));
  const expectedSignature = Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  // Constant-time comparison
  if (signature.length !== expectedSignature.length) return false;

  let mismatch = 0;
  for (let i = 0; i < signature.length; i++) {
    mismatch |= signature.charCodeAt(i) ^ expectedSignature.charCodeAt(i);
  }
  return mismatch === 0;
}

// =============================================================
// CORS Headers
// =============================================================

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type, x-webhook-signature",
};

// =============================================================
// Handler
// =============================================================

Deno.serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  // Only accept POST
  if (req.method !== "POST") {
    return new Response(
      JSON.stringify({ error: "Method not allowed" }),
      { status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  try {
    // Read body
    const body = await req.text();

    // Verify HMAC signature
    const signature = req.headers.get("x-webhook-signature");
    const isValid = await verifyHmacSignature(body, signature, WEBHOOK_SECRET);

    if (!isValid) {
      console.error("Invalid webhook signature");
      return new Response(
        JSON.stringify({ error: "Invalid signature" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Parse payload
    const payload = JSON.parse(body);
    const source = req.headers.get("x-webhook-source") ?? "unknown";

    // Store in Supabase (service role — bypasses RLS)
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { error: insertError } = await supabase
      .from("webhook_events")
      .insert({
        source,
        event_type: payload.type ?? payload.event ?? "unknown",
        payload,
        processed: false,
      });

    if (insertError) {
      console.error("Failed to store webhook event:", insertError);
      return new Response(
        JSON.stringify({ error: "Failed to store event" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    console.log(`Webhook received from ${source}: ${payload.type ?? "unknown"}`);

    return new Response(
      JSON.stringify({ ok: true }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("Webhook handler error:", err);
    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

// =============================================================
// Required table (create via migration):
// =============================================================

// CREATE TABLE public.webhook_events (
//   id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
//   source TEXT NOT NULL,
//   event_type TEXT NOT NULL,
//   payload JSONB NOT NULL,
//   processed BOOLEAN NOT NULL DEFAULT false,
//   processed_at TIMESTAMPTZ,
//   error TEXT,
//   created_at TIMESTAMPTZ NOT NULL DEFAULT now()
// );
//
// CREATE INDEX idx_webhook_events_processed ON public.webhook_events(processed);
// CREATE INDEX idx_webhook_events_source ON public.webhook_events(source);
//
// ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY;
// -- No policies = accessible only via service role (Edge Functions)
