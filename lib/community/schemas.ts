// lib/community/schemas.ts — what the community's routes accept (server only: zod stays out of the page's scripts).
import { z } from "zod";
import { fits, LIMITS, POST_KINDS, REPORT_REASONS } from "@/lib/community";
import { moderate, suspiciousName, type Verdict } from "@/lib/community/moderation";
import { cleanComment } from "@/lib/reviews";

/** Cleaned text whose length is counted like the database does: characters, not UTF-16 units. */
const text = ([min, max]: readonly [number, number], oneLine = false) =>
  z
    .string()
    .max(max * 4)
    .transform((s) => (oneLine ? cleanComment(s).replace(/\s+/g, " ") : cleanComment(s)))
    .refine((s) => fits(s, [min, max]));

export const PostSchema = z.object({ kind: z.enum(POST_KINDS), title: text(LIMITS.title, true), body: text(LIMITS.body), anonymous: z.boolean().default(false) });
const target = { target: z.enum(["post", "comment"]), id: z.uuid() };
export const ActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("comment"), id: z.uuid(), body: text(LIMITS.comment) }),
  z.object({ action: z.literal("pray"), id: z.uuid(), on: z.boolean() }),
  z.object({ action: z.literal("report"), ...target, reason: z.enum(REPORT_REASONS), note: text(LIMITS.note).optional() }),
  z.object({ action: z.literal("delete"), ...target }),
  z.object({ action: z.literal("edit"), id: z.uuid(), title: text(LIMITS.title, true), body: text(LIMITS.body) }),
  z.object({ action: z.literal("mute"), ...target }),
  z.object({ action: z.literal("unmute_all") }),
]);
export const ModerationSchema = z.discriminatedUnion("action", [
  z.object({ action: z.enum(["approved", "rejected"]), ...target, note: text(LIMITS.note).optional() }),
  z.object({ action: z.literal("deleted"), ...target, note: text(LIMITS.note).optional() }),
  z.object({ action: z.literal("ban"), user: z.uuid(), days: z.number().int().min(0).max(3650), note: text(LIMITS.note).optional() }),
]);

/** The filter's verdict on a text and the name it appears under. */
export function judge(name: string | null, ...parts: string[]): Verdict {
  const verdict = moderate(...parts);
  if (!suspiciousName(name)) return verdict;
  return { decision: verdict.decision === "block" ? "block" : "review", flags: [...verdict.flags, "identity"] };
}
