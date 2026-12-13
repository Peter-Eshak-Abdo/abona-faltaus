import { lookupSaintIcon } from "@/lib/coptic-saints-database";
import { buildEnhancedOrthodoxPrompt, ICON_STYLES } from "@/lib/orthodox-prompts";

describe("lookupSaintIcon", () => {
  it.each([
    ["القديس مارمينا العجايبي مع الجملين", "saint-mina"],
    ["السيدة العذراء مريم تحمل الطفل يسوع", "theotokos-virgin-mary"],
    ["القديس مارمرقس الرسول", "saint-mark"],
    ["الشهيد مارجرجس يقتل التنين", "saint-george"],
    ["رئيس الملائكة ميخائيل", "archangel-michael"],
    ["الملاك جبرائيل يبشر العذراء", "archangel-gabriel"],
    ["السيد المسيح ضابط الكل", "christ-pantocrator"],
    ["السيد المسيح الراعي الصالح", "christ-good-shepherd"],
    ["يسوع المسيح", "christ-pantocrator"],
    ["الأنبا بولا أول السواح", "saint-paul-hermit"],
    ["أبونا فلتاؤس السرياني", "saint-abona-faltaus"],
  ])("%s → %s", (query, id) => {
    expect(lookupSaintIcon(query)?.id).toBe(id);
  });

  it("does not match on shared titles alone", () => {
    expect(lookupSaintIcon("القديس الشهيد العظيم")).toBeNull();
    expect(lookupSaintIcon("an illuminated manuscript")).toBeNull();
  });
});

describe("icon prompts", () => {
  it("never ask the image model for lettering", () => {
    for (const q of ["القديس مارمينا العجايبي", "السيد المسيح ضابط الكل", "القديسة دميانة"]) {
      const { finalPrompt } = buildEnhancedOrthodoxPrompt(q, "coptic");
      expect(finalPrompt).not.toMatch(/inscri|letter|lettering|monogram|\btext\b/i);
    }
  });

  it("gives a cross in the halo to Christ only", () => {
    expect(buildEnhancedOrthodoxPrompt("السيد المسيح ضابط الكل").finalPrompt).toMatch(/cruciform halo/);
    expect(buildEnhancedOrthodoxPrompt("القديس مارمينا").finalPrompt).not.toMatch(/cruciform/i);
    expect(ICON_STYLES.coptic.negativePrompt).toMatch(/cross in the halo of a saint/);
  });
});
