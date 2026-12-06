// lib/feedback-privacy.ts — decides which fields of a `feedback` row a viewer may see.
// Allow-list based so that adding a sensitive column to the table later is private by default.

export type FeedbackRow = Record<string, unknown> & { user_id?: string | null };

/** Fields visible to everybody for rows flagged public. NEVER add `email` or `user_id` here. */
const PUBLIC_FIELDS = [
  "id",
  "name",
  "feedback_text",
  "rating",
  "is_public",
  "admin_reply",
  "replied_at",
  "created_at",
] as const;

export function projectFeedbackForViewer(
  row: FeedbackRow,
  viewer: { isAdmin: boolean; userId: string | null },
): Record<string, unknown> {
  if (viewer.isAdmin) return row;

  const out: Record<string, unknown> = {};
  for (const key of PUBLIC_FIELDS) {
    if (key in row) out[key] = row[key];
  }

  // The author may see their own e-mail / user id back; nobody else may.
  if (viewer.userId && row.user_id === viewer.userId) {
    out.user_id = row.user_id;
    if ("email" in row) out.email = row.email;
  }
  return out;
}
