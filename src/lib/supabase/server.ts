import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabaseEnv } from "@/lib/supabase/utils";

export const ADMIN_SESSION_COOKIE = "bkkbn_admin_session";
export const ADMIN_SESSION_HEADER = "x-bkkbn-admin-session";

export async function createClient() {
  const { url, publishableKey } = getSupabaseEnv();
  const cookieStore = await cookies();
  const adminSession = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  const headers: Record<string, string> = {};
  if (adminSession && /^[0-9a-f]{64}$/.test(adminSession)) {
    headers[ADMIN_SESSION_HEADER] = adminSession;
  }

  return createServerClient(url, publishableKey, {
    global: { headers },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Server Component tidak dapat menulis cookie.
          // Pembaruan cookie sesi ditangani oleh src/proxy.ts.
        }
      },
    },
  });
}
