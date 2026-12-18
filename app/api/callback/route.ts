import { handleAuthCallback } from "@/lib/auth/callback";

export const GET = (request: Request) => handleAuthCallback(request);
