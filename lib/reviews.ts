// lib/reviews.ts — community reviews: what may be stored and what others may see.
import { sanitizeInput } from "@/lib/security-validation";

export const REVIEW_STARS = 5;
export const REVIEW_MIN = 3;
export const REVIEW_MAX = 1000;
export const REVIEWS_PAGE_SIZE = 10;

export interface Review {
  id: string;
  rating: number;
  comment: string;
  name: string | null;
  avatar: string | null;
  at: string;
  edited: boolean;
  reply: string | null;
  mine: boolean;
}
export interface ReviewSummary {
  total: number;
  /** 0 when there are none. */
  average: number;
  /** How many reviews gave 1, 2, 3, 4, 5 stars. */
  stars: number[];
  recent: Pick<Review, "id" | "rating" | "comment" | "name" | "avatar" | "at">[];
}
export interface ReviewPage {
  reviews: Review[];
  mine: Review | null;
  page: number;
  pages: number;
  total: number;
}
export const EMPTY_SUMMARY: ReviewSummary = { total: 0, average: 0, stars: [0, 0, 0, 0, 0], recent: [] };

const INVISIBLE = /[\u0000-\u0008\u000b-\u001f\u007f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g;

/** Plain text only: no markup, no control or direction-changing characters, no walls of empty lines. */
export function cleanComment(input: unknown): string {
  if (typeof input !== "string") return "";
  return sanitizeInput(input.slice(0, REVIEW_MAX * 4).replace(/\r\n?/g, "\n").replace(INVISIBLE, ""))
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function parseReview(body: unknown): { rating: number; comment: string } | null {
  if (!body || typeof body !== "object") return null;
  const { rating, comment } = body as { rating?: unknown; comment?: unknown };
  if (typeof rating !== "number" || !Number.isInteger(rating) || rating < 1 || rating > REVIEW_STARS) return null;
  const text = cleanComment(comment);
  // Counted like the database does (characters, not UTF-16 units).
  const length = [...text].length;
  return length >= REVIEW_MIN && length <= REVIEW_MAX ? { rating, comment: text } : null;
}

type Meta = Record<string, unknown> | null | undefined;

/** The public face of the author: the account's own name and picture. Never the e-mail address, not even its first part. */
export function reviewAuthor(meta: Meta): { display_name: string | null; avatar_url: string | null } {
  const first = (...keys: string[]) => keys.map((k) => meta?.[k]).find((v): v is string => typeof v === "string" && v.trim() !== "");
  const name = cleanComment(first("full_name", "name")).replace(/\n/g, " ");
  const avatar = first("avatar_url", "picture");
  return {
    display_name: name && !name.includes("@") ? [...name].slice(0, 80).join("") : null,
    avatar_url: avatar && avatar.length <= 500 && /^https:\/\/[^\s"'<>\\]+$/.test(avatar) ? avatar : null,
  };
}

export const REVIEW_COLUMNS = "id,user_id,rating,comment,display_name,avatar_url,admin_reply,created_at,updated_at";
export interface ReviewRow {
  id: string;
  user_id: string;
  rating: number;
  comment: string;
  display_name: string | null;
  avatar_url: string | null;
  admin_reply: string | null;
  created_at: string;
  updated_at: string;
}

/** What members see of a row: no user id. */
export const toReview = (row: ReviewRow, viewerId: string): Review => ({
  id: row.id,
  rating: row.rating,
  comment: row.comment,
  name: row.display_name,
  avatar: row.avatar_url,
  at: row.updated_at,
  edited: Date.parse(row.updated_at) - Date.parse(row.created_at) > 60_000,
  reply: row.admin_reply,
  mine: row.user_id === viewerId,
});

/** review_summary() as the page needs it; anything unexpected counts as "no reviews yet". */
export function toSummary(data: unknown): ReviewSummary {
  if (!data || typeof data !== "object") return EMPTY_SUMMARY;
  const d = data as { total?: unknown; average?: unknown; stars?: unknown; recent?: unknown };
  const recent = Array.isArray(d.recent) ? (d.recent as Partial<ReviewRow>[]) : [];
  return {
    total: Number(d.total) || 0,
    average: Number(d.average) || 0,
    stars: Array.isArray(d.stars) && d.stars.length === REVIEW_STARS ? d.stars.map((n) => Number(n) || 0) : EMPTY_SUMMARY.stars,
    recent: recent
      .filter((r) => r.id && r.comment && r.rating)
      .map((r) => ({ id: String(r.id), rating: Number(r.rating), comment: String(r.comment), name: r.display_name ?? null, avatar: r.avatar_url ?? null, at: String(r.updated_at ?? "") })),
  };
}

/** The table or the function is not there yet (the migration is applied by hand). */
export const notMigrated = (error: { code?: string } | null | undefined): boolean => ["42P01", "42883", "PGRST202", "PGRST205"].includes(error?.code ?? "");
