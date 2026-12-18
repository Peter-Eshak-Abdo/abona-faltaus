import { redirect } from "@/i18n/navigation";

/** Old address, still in bookmarks and messages: there is one sign-in page now. */
export default async function LoginPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ error?: string | string[] }> }) {
  const [{ locale }, { error }] = await Promise.all([params, searchParams]);
  redirect({ href: typeof error === "string" ? { pathname: "/auth/signin", query: { error } } : "/auth/signin", locale });
}
