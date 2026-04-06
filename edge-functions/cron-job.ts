/**
 * Cron Job Pattern — Edge Function
 *
 * Scheduled task with error handling, logging, and retry logic.
 * Configure schedule in config.toml:
 *
 * [functions.cron-job]
 * schedule = "0 3 * * *"   # Daily at 3:00 UTC
 *
 * Deploy: supabase functions deploy cron-job
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// =============================================================
// Configuration
// =============================================================

const JOB_NAME = "daily-cleanup";
const MAX_RETRIES = 3;

// =============================================================
// Supabase client (service role for admin operations)
// =============================================================

function getSupabase() {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );
}

// =============================================================
// Job logic (replace with your actual task)
// =============================================================

async function executeJob(supabase: ReturnType<typeof getSupabase>) {
  const results = {
    cleanedWebhooks: 0,
    archivedProjects: 0,
    errors: [] as string[],
  };

  // Example task 1: Clean old webhook events
  const thirtyDaysAgo = new Date(
    Date.now() - 30 * 24 * 60 * 60 * 1000
  ).toISOString();

  const { count, error: cleanError } = await supabase
    .from("webhook_events")
    .delete()
    .eq("processed", true)
    .lt("created_at", thirtyDaysAgo);

  if (cleanError) {
    results.errors.push(`Webhook cleanup: ${cleanError.message}`);
  } else {
    results.cleanedWebhooks = count ?? 0;
  }

  // Example task 2: Archive old projects
  const ninetyDaysAgo = new Date(
    Date.now() - 90 * 24 * 60 * 60 * 1000
  ).toISOString();

  const { count: archivedCount, error: archiveError } = await supabase
    .from("projects")
    .update({ status: "archived" })
    .eq("status", "active")
    .lt("updated_at", ninetyDaysAgo);

  if (archiveError) {
    results.errors.push(`Project archive: ${archiveError.message}`);
  } else {
    results.archivedProjects = archivedCount ?? 0;
  }

  return results;
}

// =============================================================
// Job runner with retry and logging
// =============================================================

async function runWithRetry(
  fn: () => Promise<Record<string, unknown>>,
  retries: number = MAX_RETRIES
): Promise<{ success: boolean; result?: Record<string, unknown>; error?: string }> {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const result = await fn();
      return { success: true, result };
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      console.error(`[${JOB_NAME}] Attempt ${attempt}/${retries} failed: ${errorMessage}`);

      if (attempt === retries) {
        return { success: false, error: errorMessage };
      }

      // Exponential backoff: 1s, 2s, 4s
      await new Promise((resolve) =>
        setTimeout(resolve, Math.pow(2, attempt - 1) * 1000)
      );
    }
  }

  return { success: false, error: "Exhausted all retries" };
}

// =============================================================
// Handler
// =============================================================

Deno.serve(async (_req: Request) => {
  const startTime = Date.now();
  console.log(`[${JOB_NAME}] Starting at ${new Date().toISOString()}`);

  const supabase = getSupabase();

  // Run job with retry
  const { success, result, error } = await runWithRetry(() =>
    executeJob(supabase)
  );

  const duration = Date.now() - startTime;

  // Log result
  if (success) {
    console.log(
      `[${JOB_NAME}] Completed in ${duration}ms:`,
      JSON.stringify(result)
    );
  } else {
    console.error(
      `[${JOB_NAME}] Failed after ${MAX_RETRIES} retries in ${duration}ms:`,
      error
    );
  }

  // Optionally: store run log in a table
  // await supabase.from('cron_logs').insert({
  //   job_name: JOB_NAME,
  //   success,
  //   result,
  //   error,
  //   duration_ms: duration,
  // })

  return new Response(
    JSON.stringify({
      job: JOB_NAME,
      success,
      duration_ms: duration,
      ...(success ? { result } : { error }),
    }),
    {
      status: success ? 200 : 500,
      headers: { "Content-Type": "application/json" },
    }
  );
});

// =============================================================
// config.toml example:
// =============================================================

// [functions.cron-job]
// schedule = "0 3 * * *"       # Daily at 3:00 UTC
// # schedule = "*/15 * * * *"  # Every 15 minutes
// # schedule = "0 */2 * * *"   # Every 2 hours
// # schedule = "0 6 * * 1"     # Every Monday at 6:00 UTC
