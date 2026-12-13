import { temperatureFor, thinkingFor } from "@/lib/ai-models";

describe("ai-models", () => {
  it("keeps Gemini 3 on its default temperature and gives older models the route's", () => {
    expect(temperatureFor("gemini-3.6-flash", 0.4)).toBeUndefined();
    expect(temperatureFor("gemini-2.5-flash", 0.4)).toBe(0.4);
  });

  it("asks for light thinking", () => {
    expect(thinkingFor("gemini-3.6-flash")).toEqual({ google: { thinkingConfig: { thinkingLevel: "low" } } });
    expect(thinkingFor("gemini-2.5-flash")).toEqual({ google: { thinkingConfig: { thinkingBudget: 512 } } });
    expect(thinkingFor("gemini-2.5-flash-lite")).toBeUndefined();
  });
});
