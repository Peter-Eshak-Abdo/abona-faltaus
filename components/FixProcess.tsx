"use client";
import { useEffect } from "react";

export default function FixProcess() {
  useEffect(() => {
    const g = globalThis as { process?: unknown };
    if (typeof window !== "undefined" && typeof g.process === "undefined") {
      g.process = { env: {} };
    }
  }, []);

  return null;
}
