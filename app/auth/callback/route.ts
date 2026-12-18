// The address most Supabase guides and the dashboard's allow-list use. Same handler as /api/callback.
import { handleAuthCallback } from "@/lib/auth/callback";

export const GET = (request: Request) => handleAuthCallback(request);
