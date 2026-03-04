import { createSupabaseClient } from "@/lib/supabaseClient";

let browserClient: ReturnType<typeof createSupabaseClient> | null = null;

export function createClient() {
  if (browserClient) return browserClient;
  browserClient = createSupabaseClient();
  return browserClient;
}
