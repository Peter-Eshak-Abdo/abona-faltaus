// Normalizes untrusted chat messages from the client before they reach the model.

/** Client message (AI SDK UI shape: text in parts[] or legacy `content`). Untrusted input. */
export type IncomingMessage = { role?: unknown; content?: unknown; parts?: unknown };

export type CoreChatMessage = { role: "user" | "assistant"; content: string };

/** Text of a message: joined `parts[].text`, else `content`; anything else is "". */
export function messageText(m: IncomingMessage | undefined | null): string {
  if (!m) return "";
  if (Array.isArray(m.parts)) {
    return m.parts
      .map((p) => (p && typeof p === "object" && typeof (p as { text?: unknown }).text === "string" ? (p as { text: string }).text : ""))
      .join("");
  }
  return typeof m.content === "string" ? m.content : "";
}

/**
 * Only user/assistant turns are accepted from the client: a client-supplied "system" (or any other)
 * role would let a caller override the bot's instructions, so it is downgraded to "user".
 */
export function toCoreMessages(messages: IncomingMessage[]): CoreChatMessage[] {
  return messages.map((m) => ({
    role: m?.role === "assistant" ? "assistant" : "user",
    content: messageText(m),
  }));
}

/**
 * Keeps the conversation inside a token budget: the most recent `maxMessages` turns, each capped at
 * `maxCharsPerMessage`, and at most `maxTotalChars` overall (oldest dropped first). The latest
 * message is always kept. The history must start with a user turn (Gemini rejects a leading
 * assistant turn), so a leading assistant message left by the cut is dropped too.
 */
export function trimHistory(
  messages: CoreChatMessage[],
  { maxMessages = 12, maxCharsPerMessage = 4000, maxTotalChars = 16000 } = {},
): CoreChatMessage[] {
  const capped = messages
    .slice(-maxMessages)
    .map((m) => (m.content.length > maxCharsPerMessage ? { ...m, content: `${m.content.slice(0, maxCharsPerMessage)}…` } : m));
  const out: CoreChatMessage[] = [];
  let total = 0;
  for (let i = capped.length - 1; i >= 0; i--) {
    total += capped[i].content.length;
    if (out.length > 0 && total > maxTotalChars) break;
    out.unshift(capped[i]);
  }
  while (out.length > 1 && out[0].role !== "user") out.shift();
  return out.filter((m) => m.content.trim().length > 0 || m === out[out.length - 1]);
}
