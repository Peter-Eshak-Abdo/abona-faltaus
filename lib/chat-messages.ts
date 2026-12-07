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
