import { htmlToPlainText, isPlausibleEmail, stripDangerousProtocols, stripTags } from "@/lib/strip-tags";
import { sanitizeInput } from "@/lib/security-validation";

describe("stripTags (CodeQL js/bad-tag-filter, js/incomplete-multi-character-sanitization)", () => {
  it("never lets a '<' through, whatever the nesting", () => {
    const attacks = [
      "<scr<script>ipt>alert(1)</script>",
      "<<script>script>alert(1)<</script>/script>",
      "<script>alert(1)</script >",
      "<SCRIPT SRC=//x.js></SCRIPT>",
      "<img src=x onerror=alert(1)//",
      "<!--<img src=x onerror=alert(1)>-->",
      "<style>*{}</style><svg/onload=alert(1)>",
      "a <b>bold</b> < c",
    ];
    for (const a of attacks) expect(stripTags(a)).not.toContain("<");
  });
  it("drops script/style contents but keeps text", () => {
    expect(stripTags("hi<script>alert(1)</script>there")).toBe("hithere");
    expect(stripTags("<p>سلام</p><style>p{}</style>")).toBe("سلام");
    expect(stripTags("a < b")).toBe("a  b");
  });
  it("is linear on pathological input", () => {
    const evil = "<a".repeat(50_000) + "x".repeat(50_000);
    const t = Date.now();
    stripTags(evil);
    expect(Date.now() - t).toBeLessThan(500);
  });
});

describe("stripDangerousProtocols", () => {
  it("removes protocols until none can reassemble", () => {
    expect(stripDangerousProtocols("javajavascript:script:alert(1)")).toBe("alert(1)");
    expect(stripDangerousProtocols("dadata:ta:x")).toBe("x");
    expect(sanitizeInput("<a href='javjavascript:ascript:x'>t</a>")).toBe("t");
  });
});

describe("htmlToPlainText", () => {
  it("turns markup into clipboard text", () => {
    expect(htmlToPlainText("<p>سطر</p><p>آخر&nbsp;نص</p>")).toBe("سطر\nآخر نص");
  });
});

describe("isPlausibleEmail (CodeQL js/polynomial-redos)", () => {
  it("accepts normal addresses and rejects junk", () => {
    expect(isPlausibleEmail("servant@church.org")).toBe(true);
    expect(isPlausibleEmail(" a.b@sub.example.com ")).toBe(true);
    for (const bad of ["", "a", "a@b", "@b.c", "a@@b.c", "a@b.", "a@.b", "a b@c.d", 'a"@b.c', "a@b..c", "a,b@c.d"]) {
      expect(isPlausibleEmail(bad)).toBe(false);
    }
  });
  it("stays fast on the ReDoS payload", () => {
    const t = Date.now();
    isPlausibleEmail("a@" + "a.".repeat(100_000));
    expect(Date.now() - t).toBeLessThan(200);
  });
});
