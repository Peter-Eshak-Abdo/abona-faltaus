/**
 * @jest-environment jsdom
 */
import { authCooldownSeconds, clearAuthFailures, cooldownMessage, isAuthRateLimitError, recordAuthFailure } from "@/lib/auth-throttle";

beforeEach(() => localStorage.clear());

describe("auth throttle", () => {
  it("allows 2 free failures, then locks with doubling backoff capped at 15 min", () => {
    const t0 = 1_000_000;
    expect(recordAuthFailure("login", t0)).toBe(0);
    expect(recordAuthFailure("login", t0)).toBe(0);
    expect(recordAuthFailure("login", t0)).toBe(30);
    expect(authCooldownSeconds("login", t0)).toBe(30);
    expect(authCooldownSeconds("login", t0 + 31_000)).toBe(0);
    expect(recordAuthFailure("login", t0)).toBe(60);
    for (let i = 0; i < 10; i++) recordAuthFailure("login", t0);
    expect(authCooldownSeconds("login", t0)).toBe(900);
  });
  it("a success clears the counter and actions are independent", () => {
    for (let i = 0; i < 3; i++) recordAuthFailure("login");
    expect(authCooldownSeconds("signup")).toBe(0);
    clearAuthFailures("login");
    expect(authCooldownSeconds("login")).toBe(0);
  });
  it("survives corrupted storage", () => {
    localStorage.setItem("auth-throttle:login", "{not json");
    expect(authCooldownSeconds("login")).toBe(0);
  });
  it("messages and Supabase rate-limit detection", () => {
    expect(cooldownMessage(30)).toContain("30 ثانية");
    expect(cooldownMessage(120)).toContain("2 دقيقة");
    expect(isAuthRateLimitError({ status: 429 })).toBe(true);
    expect(isAuthRateLimitError({ code: "over_request_rate_limit" })).toBe(true);
    expect(isAuthRateLimitError({ message: "Invalid login credentials" })).toBe(false);
  });
});
