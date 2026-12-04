import { createClient } from '@supabase/supabase-js';

const url = process.env['NEXT_PUBLIC_SUPABASE_URL'];
const key = process.env['SUPABASE_SERVICE_ROLE_KEY'];

if (!url || !key) {
  // Warn at startup — queries will fail gracefully in API routes
  console.warn('[supabase] NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not set');
}

// Service-role client for server-only API routes — never expose to the browser
export const supabase = createClient(url ?? '', key ?? '', {
  auth: { persistSession: false },
});
