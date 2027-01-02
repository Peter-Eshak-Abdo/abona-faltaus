"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Church, ImagePlus, LayoutTemplate, Palette, RectangleVertical, RotateCcw, Stamp, Trash2, Type } from "lucide-react";
import PillTabs from "@/components/shell/PillTabs";
import SacredArt from "@/components/studio/SacredArt";
import { SwitchRow } from "@/components/settings/rows";
import { Button } from "@/components/ui/button";
import { ART_COLOURS, ART_GROUPS, ART_NAMES, artOf, type ArtColour } from "@/lib/studio/art";
import {
  ARABIC_FONTS, ART_PLACES, CORNERS, CUSTOM, DEFAULT_DESIGN, DIRECTIONS, FONT_SAMPLE, hardToRead, lookOf, PALETTES, PATTERNS, RANGES, SIZES, TEMPLATE_NAMES, TEMPLATES,
  type ArabicFont, type ArtPlace, type Corner, type Design, type Direction, type Pattern, type SizeName,
} from "@/lib/studio/design";
import { cn } from "@/lib/utils";

const PANELS = [
  ["template", LayoutTemplate],
  ["size", RectangleVertical],
  ["colours", Palette],
  ["art", Church],
  ["text", Type],
  ["logo", Stamp],
] as const;
type Panel = (typeof PANELS)[number][0];

const FONT_FAMILY: Record<ArabicFont, string> = { naskh: "var(--font-naskh)", amiri: "Amiri", cairo: "Cairo", tajawal: "Tajawal", ruqaa: "'Aref Ruqaa'", vazirmatn: "var(--font-vazirmatn)" };
const ground = (from: string, to: string) => ({ backgroundImage: `linear-gradient(160deg, ${from}, ${to})` });

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="space-y-2">
      <p className="text-sm font-bold">{label}</p>
      {children}
    </div>
  );
}

function Slider({ label, value, range: [min, max], onChange }: { label: string; value: number; range: readonly [number, number]; onChange: (v: number) => void }) {
  const id = useId();
  const percent = `${Math.round(value * 100)}%`;
  return (
    <div>
      <label htmlFor={id} className="flex justify-between text-sm font-bold">
        {label}
        <span dir="ltr" className="tabular-nums text-primary-readable">
          {percent}
        </span>
      </label>
      <input id={id} type="range" min={min} max={max} step={0.05} value={value} aria-valuetext={percent} onChange={(e) => onChange(Number(e.target.value))} className="h-11 w-full cursor-pointer accent-primary" />
    </div>
  );
}

function Colour({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-xl border border-border px-3 text-sm font-bold">
      {label}
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="size-8 cursor-pointer rounded-md border-0 bg-transparent p-0" />
    </label>
  );
}

function Side({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  // Free typing; the size changes when the number is a possible one.
  const [text, setText] = useState(String(value));
  const n = Number(text);
  const ok = Number.isInteger(n) && n >= CUSTOM.min && n <= CUSTOM.max;
  return (
    <label className="block text-sm font-bold">
      {label}
      <input
        inputMode="numeric"
        dir="ltr"
        value={text}
        aria-invalid={!ok}
        onChange={(e) => {
          const next = e.target.value.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/\D/g, "").slice(0, 5);
          setText(next);
          if (Number(next) >= CUSTOM.min && Number(next) <= CUSTOM.max) onChange(Number(next));
        }}
        onBlur={() => setText(String(value))}
        className="mt-1 min-h-11 w-full rounded-xl border border-input bg-background px-3 text-center tabular-nums aria-invalid:border-destructive"
      />
    </label>
  );
}

/** Everything that can be chosen about the picture, in six panels. */
export default function StudioControls({ design, onChange, hasPhoto, onPhoto }: { design: Design; onChange: (change: Partial<Design>) => void; hasPhoto: boolean; onPhoto: (file: File | null) => void }) {
  const t = useTranslations("Studio");
  const [panel, setPanel] = useState<Panel>("template");
  const file = useRef<HTMLInputElement>(null);
  const look = lookOf(design);
  const base = TEMPLATES[design.template];

  return (
    <div className="space-y-4">
      <PillTabs<Panel> size="sm" label={t("panels")} value={panel} onChange={setPanel} options={PANELS.map(([value, Icon]) => ({ value, label: t(`panel.${value}`), icon: <Icon aria-hidden /> }))} />

      {panel === "template" && (
        <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-4" aria-label={t("panel.template")}>
          {TEMPLATE_NAMES.map((name) => {
            const { from, to, ink, accent } = TEMPLATES[name];
            return (
              <li key={name}>
                <button
                  type="button"
                  aria-pressed={design.template === name}
                  // A template brings its own colours and font; the size, the logo and the spacing stay as they were.
                  onClick={() => onChange({ template: name, from: null, to: null, direction: null, ink: null, accent: null, pattern: null, font: null, ornament: null })}
                  className="group w-full rounded-xl p-1 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-primary/15"
                >
                  <span aria-hidden style={{ ...ground(from, to), color: ink, borderColor: accent }} className="font-heading grid aspect-square w-full place-items-center rounded-lg border-2 text-2xl font-bold shadow-sm group-aria-pressed:ring-2 group-aria-pressed:ring-primary">
                    ✢
                  </span>
                  <span className="mt-1 block text-xs font-bold leading-tight">{t(`templates.${name}`)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {panel === "size" && (
        <div className="space-y-4">
          <ul className="grid grid-cols-3 gap-2" aria-label={t("panel.size")}>
            {([...Object.keys(SIZES), "custom"] as SizeName[]).map((name) => {
              const [w, h] = name === "custom" ? [design.width, design.height] : SIZES[name];
              const k = 40 / Math.max(w, h);
              return (
                <li key={name}>
                  <button
                    type="button"
                    aria-pressed={design.size === name}
                    onClick={() => onChange({ size: name })}
                    className="flex h-full min-h-28 w-full flex-col items-center justify-end gap-1 rounded-xl border border-border p-2 text-xs font-bold hover:bg-muted aria-pressed:border-primary aria-pressed:bg-primary/15"
                  >
                    <span aria-hidden className="grid flex-1 place-items-center">
                      <span className="block rounded-sm border-2 border-primary" style={{ width: w * k, height: h * k }} />
                    </span>
                    <span>{t(`sizes.${name}`)}</span>
                    <span dir="ltr" className="font-normal tabular-nums text-muted-foreground">
                      {w}×{h}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {design.size === "custom" && (
            <div className="grid grid-cols-2 gap-3">
              <Side label={t("width")} value={design.width} onChange={(width) => onChange({ width })} />
              <Side label={t("height")} value={design.height} onChange={(height) => onChange({ height })} />
              <p className="col-span-2 text-xs text-muted-foreground">{t("customHint", { min: CUSTOM.min, max: CUSTOM.max })}</p>
            </div>
          )}
        </div>
      )}

      {panel === "colours" && (
        <div className="space-y-4">
          <Field label={t("palettes")}>
            <ul className="flex flex-wrap gap-2">
              {PALETTES.map(([from, to, ink, accent], i) => (
                <li key={from}>
                  <button
                    type="button"
                    aria-label={t("palette", { n: i + 1 })}
                    aria-pressed={look.from === from && look.to === to && look.ink === ink && look.accent === accent}
                    onClick={() => onChange({ from, to, ink, accent })}
                    style={{ ...ground(from, to), color: ink, borderColor: accent }}
                    className="grid size-11 place-items-center rounded-full border-4 text-sm font-bold aria-pressed:ring-2 aria-pressed:ring-primary aria-pressed:ring-offset-2"
                  >
                    ✢
                  </button>
                </li>
              ))}
            </ul>
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Colour label={t("from")} value={look.from} onChange={(from) => onChange({ from })} />
            <Colour label={t("to")} value={look.to} onChange={(to) => onChange({ to, from: design.from ?? look.from })} />
            <Colour label={t("ink")} value={look.ink} onChange={(ink) => onChange({ ink })} />
            <Colour label={t("accent")} value={look.accent} onChange={(accent) => onChange({ accent })} />
          </div>
          {hardToRead(design) && (
            <p role="status" className="text-sm font-bold text-destructive">
              {t("hardToRead")}
            </p>
          )}
          <Field label={t("direction")}>
            <PillTabs<Direction> size="sm" label={t("direction")} value={look.direction} onChange={(direction) => onChange({ direction })} options={(Object.keys(DIRECTIONS) as Direction[]).map((value) => ({ value, label: t(`directions.${value}`) }))} />
          </Field>
          <Field label={t("pattern")}>
            <PillTabs<Pattern> size="sm" label={t("pattern")} value={look.pattern} onChange={(pattern) => onChange({ pattern })} options={PATTERNS.map((value) => ({ value, label: t(`patterns.${value}`) }))} />
          </Field>
          <Field label={t("photo")}>
            <div className="flex flex-wrap gap-2">
              <input ref={file} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { onPhoto(e.target.files?.[0] ?? null); e.target.value = ""; }} />
              <Button type="button" variant="outline" className="min-h-11" onClick={() => file.current?.click()}>
                <ImagePlus aria-hidden /> {t("choosePhoto")}
              </Button>
              {hasPhoto && (
                <Button type="button" variant="ghost" className="min-h-11" onClick={() => onPhoto(null)}>
                  <Trash2 aria-hidden /> {t("removePhoto")}
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">{t("photoHint")}</p>
          </Field>
          {look.ownGround && (
            <Button type="button" variant="ghost" className="min-h-11" onClick={() => onChange({ from: null, to: null, direction: null, ink: null, accent: null, pattern: null })}>
              <RotateCcw aria-hidden /> {t("templateColours")}
            </Button>
          )}
        </div>
      )}

      {panel === "art" && (
        <div className="space-y-4">
          {design.art && (
            <div className="space-y-3 rounded-xl border border-border p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="font-bold">{t(`art.${design.art}`)}</p>
                <Button type="button" variant="ghost" className="min-h-11" onClick={() => onChange({ art: null })}>
                  <Trash2 aria-hidden /> {t("removeArt")}
                </Button>
              </div>
              <PillTabs<ArtPlace>
                size="sm"
                label={t("artPlace")}
                value={design.artPlace}
                // Behind the words it is large and faint, or they could not be read.
                onChange={(artPlace) => onChange({ artPlace, ...(artPlace === "behind" ? { artOpacity: 0.16, artSize: 2.2 } : design.artPlace === "behind" ? { artOpacity: 1, artSize: 1 } : {}) })}
                options={ART_PLACES.map((value) => ({ value, label: t(`artPlaces.${value}`) }))}
              />
              <PillTabs<ArtColour> size="sm" label={t("artColour")} value={design.artColour} onChange={(artColour) => onChange({ artColour })} options={ART_COLOURS.map((value) => ({ value, label: t(`artColours.${value}`) }))} />
              <Slider label={t("artSize")} value={design.artSize} range={RANGES.artSize} onChange={(artSize) => onChange({ artSize })} />
              <Slider label={t("artOpacity")} value={design.artOpacity} range={RANGES.artOpacity} onChange={(artOpacity) => onChange({ artOpacity })} />
              {design.artPlace === "free" && (
                <>
                  <p className="text-sm text-muted-foreground">{t("dragHint")}</p>
                  <Slider label={t("artX")} value={design.artX} range={RANGES.part} onChange={(artX) => onChange({ artX })} />
                  <Slider label={t("artY")} value={design.artY} range={RANGES.part} onChange={(artY) => onChange({ artY })} />
                </>
              )}
            </div>
          )}
          {ART_GROUPS.map((group) => (
            <Field key={group} label={t(`artGroups.${group}`)}>
              <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-5">
                {ART_NAMES.filter((name) => artOf(name).group === group).map((name) => (
                  <li key={name}>
                    <button type="button" aria-pressed={design.art === name} onClick={() => onChange({ art: design.art === name ? null : name })} className="w-full rounded-xl p-1 text-center hover:bg-muted aria-pressed:bg-primary/15 aria-pressed:ring-2 aria-pressed:ring-primary">
                      <span className="block rounded-lg bg-[#efdcb4] p-1">
                        <SacredArt name={name} className="aspect-square w-full" />
                      </span>
                      <span className="mt-1 block text-xs font-bold leading-tight">{t(`art.${name}`)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </Field>
          ))}
        </div>
      )}

      {panel === "text" && (
        <div className="space-y-4">
          <Field label={t("font")}>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {ARABIC_FONTS.map((font) => (
                <li key={font}>
                  <button
                    type="button"
                    aria-pressed={look.font === font}
                    onClick={() => onChange({ font })}
                    className="min-h-14 w-full rounded-xl border border-border px-2 py-1 hover:bg-muted aria-pressed:border-primary aria-pressed:bg-primary/15"
                  >
                    <span lang="ar" className="block text-lg font-bold" style={{ fontFamily: FONT_FAMILY[font] }}>
                      {FONT_SAMPLE}
                    </span>
                    <span className="block text-xs text-muted-foreground">{t(`fonts.${font}`)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Field>
          <Slider label={t("textSize")} value={design.scale} range={RANGES.scale} onChange={(scale) => onChange({ scale })} />
          <Slider label={t("leading")} value={design.leading} range={RANGES.leading} onChange={(leading) => onChange({ leading })} />
          <Slider label={t("margin")} value={design.margin} range={RANGES.margin} onChange={(margin) => onChange({ margin })} />
          <div className="flex flex-wrap gap-4">
            <Field label={t("align")}>
              <PillTabs<Design["align"]> size="sm" label={t("align")} value={design.align} onChange={(align) => onChange({ align })} options={(["center", "start"] as const).map((value) => ({ value, label: t(`aligns.${value}`) }))} />
            </Field>
            <Field label={t("credit")}>
              <PillTabs<Design["credit"]> size="sm" label={t("credit")} value={design.credit} onChange={(credit) => onChange({ credit })} options={(["plain", "line", "pill"] as const).map((value) => ({ value, label: t(`credits.${value}`) }))} />
            </Field>
          </div>
          <SwitchRow label={t("ornament")} checked={design.ornament ?? base.ornament} onChange={(ornament) => onChange({ ornament })} />
        </div>
      )}

      {panel === "logo" && (
        <div className="space-y-4">
          <div className="divide-y divide-border">
            <SwitchRow label={t("logo")} checked={design.logo} onChange={(logo) => onChange({ logo })} />
            <SwitchRow label={t("address")} checked={design.address} onChange={(address) => onChange({ address })} />
          </div>
          {design.logo && (
            <>
              <Field label={t("corner")}>
                <div dir="ltr" className="grid w-44 grid-cols-2 gap-2">
                  {CORNERS.map((corner: Corner) => (
                    <button
                      key={corner}
                      type="button"
                      aria-label={t(`corners.${corner}`)}
                      aria-pressed={design.corner === corner}
                      onClick={() => onChange({ corner })}
                      className={cn("flex h-14 rounded-xl border border-border p-2 hover:bg-muted aria-pressed:border-primary aria-pressed:bg-primary/15", corner.endsWith("right") && "justify-end", corner.startsWith("bottom") && "items-end")}
                    >
                      <span aria-hidden className="size-5 rounded-full bg-primary" />
                    </button>
                  ))}
                </div>
              </Field>
              <Slider label={t("opacity")} value={design.logoOpacity} range={RANGES.logoOpacity} onChange={(logoOpacity) => onChange({ logoOpacity })} />
            </>
          )}
        </div>
      )}

      <Button type="button" variant="ghost" className="min-h-11" onClick={() => { onPhoto(null); onChange(DEFAULT_DESIGN); }}>
        <RotateCcw aria-hidden /> {t("reset")}
      </Button>
    </div>
  );
}
