import { ART_SHEET, type ArtColour, artColours, type ArtName, artOf } from "@/lib/studio/art";

/** One of the sacred drawings on the page itself. Decorative: the button or the text around it has the name. */
export default function SacredArt({ name, colour = "original", ink = "#3b2412", className }: { name: ArtName; colour?: ArtColour; ink?: string; className?: string }) {
  const colours = artColours(name, colour, ink);
  const edge = (100 - ART_SHEET) / 2;
  return (
    <svg aria-hidden focusable="false" viewBox={`${edge} ${edge} ${ART_SHEET} ${ART_SHEET}`} className={className} strokeLinecap="round" strokeLinejoin="round">
      {artOf(name).shapes.map((s, i) => (
        <path key={i} d={s.d} fill={s.w ? "none" : colours[s.c]} stroke={s.w ? colours[s.c] : undefined} strokeWidth={s.w} />
      ))}
    </svg>
  );
}
