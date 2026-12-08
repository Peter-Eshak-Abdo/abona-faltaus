// Internal Supabase lifecycle test (creates/edits/ends a quiz for the signed-in user).
// Available locally and on preview deployments; hidden in production.
import { notFound } from "next/navigation";
import TestClient from "./TestClient";

export default function QuizSystemTestPage() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return <TestClient />;
}
