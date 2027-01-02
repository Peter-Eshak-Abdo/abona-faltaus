// lib/community/index.ts — what the community stores and shows. Shared by the pages and the routes (no secrets here).
import type { Flag } from "@/lib/community/moderation";
import { cleanComment } from "@/lib/reviews";

export const POST_KINDS = ["discussion", "reflection", "prayer"] as const;
export type PostKind = (typeof POST_KINDS)[number];
export const REPORT_REASONS = ["abuse", "sectarian", "spam", "privacy", "doctrine", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export type Status = "pending" | "approved" | "rejected";
export const LIMITS = { title: [3, 120], body: [10, 3000], comment: [2, 1000], note: [0, 300] } as const;
export const FEED_PAGE_SIZE = 10;

export interface CommunityPost {
  id: string;
  kind: PostKind;
  title: string;
  body: string;
  anonymous: boolean;
  /** null: anonymous, or an account without a name. */
  name: string | null;
  status: Status;
  at: string;
  mine: boolean;
  /** Why it was not published; only the author gets it. */
  note: string | null;
  comments: number;
  prayers: number;
  prayed: boolean;
}
export interface CommunityComment {
  id: string;
  body: string;
  at: string;
  status: Status;
  mine: boolean;
  /** Written by the author of the post. */
  author: boolean;
  name: string | null;
  note: string | null;
}
/** One line of the admin's log. */
export interface AuditEntry {
  id: number;
  action: "approved" | "rejected" | "deleted" | "banned" | "unbanned";
  target: "post" | "comment" | "member" | null;
  excerpt: string | null;
  note: string | null;
  created_at: string;
}
export interface FeedPage {
  posts: CommunityPost[];
  /** How many members the reader has hidden. */
  muted: number;
  page: number;
  pages: number;
}
export interface QueueItem {
  target: "post" | "comment";
  id: string;
  post_id: string;
  kind: PostKind;
  title: string;
  body: string;
  anonymous: boolean;
  display_name: string | null;
  user_id: string;
  status: Status;
  flags: Flag[];
  review_note: string | null;
  created_at: string;
  reports: { reason: ReportReason; note: string | null; at: string }[];
  /** How many posts of the author were published, and how many texts refused. */
  approved: number;
  rejected: number;
  banned_until: string | null;
}

/** Cleaned like the server does, and of an accepted length: counted in characters, as the database does. */
export function fits(input: string, [min, max]: readonly [number, number]): boolean {
  const length = [...cleanComment(input)].length;
  return length >= min && length <= max;
}
