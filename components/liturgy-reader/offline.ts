import type { LiturgicalDay } from "@/lib/coptic-liturgical-engine";
import { DATA_BASE, deckUrl, resolveLinks, type Book, type Catalog } from "@/lib/liturgies/books";
import { loadDeck, readingsUrl } from "./data";

/** Every file these books need on that day: their parts, the books they link to (Aspasmos, responses…) and the readings. */
export async function bookFiles(books: Book[], day: LiturgicalDay, catalog: Catalog): Promise<string[]> {
  const ids = new Set(books.flatMap((b) => b.parts.map((p) => p.deckId)));
  const parts = [...ids];
  const decks = await Promise.all(parts.map((id) => loadDeck(id)));
  decks.forEach((deck, i) => {
    const book = books.find((b) => b.parts.some((p) => p.deckId === parts[i])) ?? books[0];
    for (const links of resolveLinks(deck, day, book, catalog).values()) for (const l of links) ids.add(l.deckId);
  });
  return [`${DATA_BASE}/catalog.json`, ...[...ids].map(deckUrl), readingsUrl(day)];
}
