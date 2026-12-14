import { NextResponse } from "next/server";
import { guardRateLimit } from "@/lib/api-guard";
import { countFromLinkHeader, type LatestCommit } from "@/lib/github-commit";

/**
 * Latest commit + commit count for the home page's "last update" widget.
 *
 * The browser used to call api.github.com directly: unauthenticated, that API allows 60 requests per hour
 * per IP, and many visitors share one IP (carrier NAT), so the widget failed with 403s in the console.
 * One cached server request every 10 minutes serves everyone. GITHUB_TOKEN (optional, server-only) raises
 * GitHub's limit; failures degrade to `{ available: false }`.
 */
const REPO = "Peter-Eshak-Abdo/abona-faltaus";
const API = `https://api.github.com/repos/${REPO}/commits?sha=main`;
const REVALIDATE_SECONDS = 600;

type GitHubCommit = { commit: { author: { name: string }; committer: { date: string }; message: string } };

async function github(url: string): Promise<Response> {
  const headers: Record<string, string> = { Accept: "application/vnd.github+json", "User-Agent": "abona-faltaus-site" };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return fetch(url, { headers, signal: AbortSignal.timeout(5000), next: { revalidate: REVALIDATE_SECONDS } });
}

export async function GET(request: Request) {
  const limited = guardRateLimit(request, "github-commit", 30);
  if (limited) return limited;

  let body: LatestCommit = { available: false };
  try {
    const [listRes, countRes] = await Promise.all([github(`${API}&per_page=5`), github(`${API}&per_page=1`)]);
    if (listRes.ok) {
      const commits = (await listRes.json()) as GitHubCommit[];
      const latest = commits.find((c) => !c.commit.author.name.includes("dependabot")) ?? commits[0];
      if (latest) {
        const count = (countRes.ok && countFromLinkHeader(countRes.headers.get("link"))) || commits.length;
        body = {
          available: true,
          date: latest.commit.committer.date,
          message: latest.commit.message.split("\n")[0].slice(0, 200),
          count,
        };
      }
    } else {
      console.warn("github latest-commit: HTTP", listRes.status);
    }
  } catch (err) {
    console.warn("github latest-commit failed", err);
  }

  return NextResponse.json(body, {
    headers: {
      "Cache-Control": body.available
        ? `public, s-maxage=${REVALIDATE_SECONDS}, stale-while-revalidate=3600`
        : "public, s-maxage=60",
    },
  });
}
