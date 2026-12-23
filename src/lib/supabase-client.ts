import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { createSupabaseFetch, getSupabaseConfig } from "@/lib/supabase-config";

function createSupabaseClient() {
  const { url, publishableKey } = getSupabaseConfig();
  const inBrowser = typeof window !== "undefined";
  return createClient<Database>(url, publishableKey, {
    global: { fetch: createSupabaseFetch(publishableKey) },
    auth: {
      persistSession: inBrowser,
      autoRefreshToken: inBrowser,
      detectSessionInUrl: inBrowser,
    },
  });
}

let client: ReturnType<typeof createSupabaseClient> | undefined;

export const supabase = new Proxy({} as ReturnType<typeof createSupabaseClient>, {
  get(_, property, receiver) {
    if (!client) client = createSupabaseClient();
    return Reflect.get(client, property, receiver);
  },
});
