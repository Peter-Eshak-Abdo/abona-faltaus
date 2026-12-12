// Shared settings for the Gemini text models used by the AI routes (server only).

/**
 * Light reasoning. With Gemini 3's default ("high") thinking the chat's first word took ~11 s on its system
 * prompt; "low" answered in ~1.6 s with answers of the same length and grounding (gemini-3.6-flash, Dec 2026).
 * Gemini 2.5 Flash gets a small thinking budget; Flash-Lite does not think by default.
 */
export function thinkingFor(modelName: string) {
  if (modelName.startsWith("gemini-3")) return { google: { thinkingConfig: { thinkingLevel: "low" as const } } };
  if (modelName.startsWith("gemini-2.5") && !modelName.includes("lite")) return { google: { thinkingConfig: { thinkingBudget: 512 } } };
  return undefined;
}

/**
 * Sampling temperature for a model. Gemini 3 is tuned for its default of 1.0 (Google advises against lowering it:
 * it can loop), so it keeps the default; older models get the route's value. Without one, Gemini 2.5 Flash ran
 * at 1.0 in the chat and misspelt Arabic words and even switched digit scripts.
 */
export function temperatureFor(modelName: string, temperature: number): number | undefined {
  return modelName.startsWith("gemini-3") ? undefined : temperature;
}
