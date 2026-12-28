import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL = 'https://zxeyvkchhixzcdaobbqq.supabase.co';
// Safe public publishable key: all private tables enforce strict owner-only RLS
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_7ph4iWL6iE0IF7y14AOzig_-4rSPu3g';

export const WITHINGS_CALLBACK_URL = `${SUPABASE_URL}/functions/v1/withings-callback`;

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
