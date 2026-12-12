import fs from "node:fs";
import path from "node:path";
import {
  ensureUnicodeCoptic,
  guessLegacyLayout,
  legacyCopticToUnicode,
  legacyLayoutForFont,
  looksLikeLegacyCoptic,
} from "@/lib/coptic-legacy";

describe("legacy Coptic font text → Unicode", () => {
  it("detects the layout from the font name", () => {
    expect(legacyLayoutForFont("CS New Athanasius")).toBe("cs");
    expect(legacyLayoutForFont("CS Avva Shenouda")).toBe("cs");
    expect(legacyLayoutForFont("Athanasius")).toBe("old");
    expect(legacyLayoutForFont("Avva_Marcos")).toBe("old");
    expect(legacyLayoutForFont("Times New Roman")).toBeNull();
  });

  it("converts the CS layout with jinkim and overline as combining marks after the letter", () => {
    expect(legacyCopticToUnicode("Doxa Patri ke Uiw")).toBe("Ⲇⲟⲝⲁ Ⲡⲁⲧⲣⲓ ⲕⲉ Ⲩⲓⲱ");
    expect(legacyCopticToUnicode("Pinis] abba Antwni@")).toBe("Ⲡⲓⲛⲓϣϯ ⲁⲃⲃⲁ Ⲁⲛⲧⲱⲛⲓ:");
    expect(legacyCopticToUnicode("`m`Viwt")).toBe("ⲙ̀Ⲫ̀ⲓⲱⲧ");
    expect(legacyCopticToUnicode("=e=;=u")).toBe("ⲉ̅ⲑ̅ⲩ̅");
  });

  it("converts the old Athanasius layout", () => {
    expect(legacyCopticToUnicode("]oi", "old")).toBe("ϣⲟⲓ");
    expect(legacyCopticToUnicode("~;", "old")).toBe("ϯ̀");
  });

  it("recognises and converts the digits layout", () => {
    const src = "`N0o te 52ovr3 : `nnovb `nka0aroc";
    expect(guessLegacyLayout(src)).toBe("digits");
    expect(ensureUnicodeCoptic(src)).toBe("Ⲛ̀ⲑⲟ ⲧⲉ ϯϣⲟⲩⲣⲏ : ⲛ̀ⲛⲟⲩⲃ ⲛ̀ⲕⲁⲑⲁⲣⲟⲥ");
    expect(ensureUnicodeCoptic("@enov5")).toBe("Ϣⲉⲛⲟⲩϯ");
  });

  it("leaves Unicode Coptic and ordinary text untouched", () => {
    expect(looksLikeLegacyCoptic("Ⲡⲓⲛⲓϣϯ")).toBe(false);
    expect(looksLikeLegacyCoptic("Hello world")).toBe(false);
    expect(ensureUnicodeCoptic("Ⲇⲟⲝⲁ Ⲡⲁⲧⲣⲓ")).toBe("Ⲇⲟⲝⲁ Ⲡⲁⲧⲣⲓ");
  });
});

describe("bundled hymn texts are Unicode Coptic", () => {
  it("public/al7an-all.json has no legacy-encoded Coptic", () => {
    const data: unknown = JSON.parse(fs.readFileSync(path.join(process.cwd(), "public", "al7an-all.json"), "utf8"));
    const bad: string[] = [];
    const walk = (o: unknown) => {
      if (Array.isArray(o)) return o.forEach(walk);
      if (!o || typeof o !== "object") return;
      for (const [k, v] of Object.entries(o)) {
        if ((k === "copt" || k === "lyrics_copt") && typeof v === "string" && /[A-Za-z]{2}/.test(v)) bad.push(v.slice(0, 40));
        else walk(v);
      }
    };
    walk(data);
    expect(bad).toEqual([]);
  });
});
