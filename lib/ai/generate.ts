// Non-streaming text generation through the model router (server only). Every caller gets the same
// model settings (thinking level, temperature), the shared prompt guardrail, no SDK-level retries
// (failover is faster than backoff) and output validation that fails over on empty/invalid text.
import { google } from "@ai-sdk/google";
import { generateText } from "ai";
import { temperatureFor, thinkingFor } from "@/lib/ai-models";
import { PROMPT_GUARDRAIL } from "@/lib/prompt-safety";
import { AiOutputError, runWithFallback, type AiTask, type RouteOptions, type RouteResult } from "./model-router";

export interface RoutedTextRequest<T> {
  system: string;
  prompt: string;
  temperature: number;
  maxOutputTokens?: number;
  /** Turn the text into the caller's value; return null for unusable output (next model is tried). */
  parse?: (text: string) => T | null;
}

export async function generateTextRouted<T = string>(
  task: AiTask,
  req: RoutedTextRequest<T>,
  opts: RouteOptions,
): Promise<RouteResult<T>> {
  return runWithFallback<T>(
    task,
    async (model, signal) => {
      const res = await generateText({
        model: google(model),
        system: req.system + PROMPT_GUARDRAIL,
        prompt: req.prompt,
        temperature: temperatureFor(model, req.temperature),
        providerOptions: thinkingFor(model),
        maxOutputTokens: req.maxOutputTokens,
        maxRetries: 0,
        abortSignal: signal,
      });
      const text = res.text?.trim() ?? "";
      if (!text) throw new AiOutputError("empty");
      if (!req.parse) return text as T;
      const value = req.parse(text);
      if (value === null) throw new AiOutputError("invalid");
      return value;
    },
    opts,
  );
}

/** The first {...} object in a model answer (models wrap JSON in prose or ``` fences), or null. */
export function extractJsonObject<T>(text: string): T | null {
  const fenced = /```(?:json)?\s*([\s\S]*?)\s*```/.exec(text)?.[1];
  const candidate = fenced ?? /\{[\s\S]*\}/.exec(text)?.[0];
  if (!candidate) return null;
  try {
    const value = JSON.parse(candidate) as unknown;
    return value && typeof value === "object" ? (value as T) : null;
  } catch {
    return null;
  }
}
