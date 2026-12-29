import { createBrowserClient } from "@supabase/ssr";
import { createClient as createJsClient, type SupabaseClient } from "@supabase/supabase-js";

// NOTE: Next.js loads .env* itself (server and build). Standalone scripts must call dotenv on their own.
// Without these two settings the client's constructor throws, and as the header uses it that emptied every page.
// An address that never answers keeps the prayers, the readings and the Bible open; only the account features fail.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://unconfigured.invalid";
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "unconfigured";

let _browserClient: SupabaseClient | null = null;

export const getSupabaseClient = (): SupabaseClient => {
  if (typeof window === "undefined") {
    // بيئة الخادم: عميل مستقل عديم الحالة (Stateless) يمنع تسريب الجلسات ومشاكل الكوكيز
    return createJsClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  // بيئة المتصفح: Singleton محكم لمنع تكرار النسخ (Multiple GoTrueClient instances)
  if (!_browserClient) {
    _browserClient = createBrowserClient(url, key);
  }
  return _browserClient;
};

// Proxy شفاف يضمن استدعاء العميل المناسب وفقاً للبيئة الحالية (Client vs Server)
export const supabase = new Proxy({} as ReturnType<typeof getSupabaseClient>, {
  get(_target, prop) {
    const client = getSupabaseClient();
    const value = Reflect.get(client, prop);
    if (typeof value === "function") {
      return value.bind(client);
    }
    return value;
  },
});
