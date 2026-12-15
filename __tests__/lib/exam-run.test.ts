/** @jest-environment jsdom */
import { clearRun, loadRun, RUN_MAX_AGE_MS, saveRun, settledAnswers } from "@/lib/exam-run";

describe("exam in progress", () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => jest.restoreAllMocks());

  it("is returned for the same exam only", () => {
    saveRun("stage=3", { currentIdx: 4 });
    expect(loadRun("stage=3")).toEqual({ currentIdx: 4 });
    expect(loadRun("stage=4")).toBeNull();
  });

  it("is forgotten once finished", () => {
    saveRun("a", { x: 1 });
    clearRun("a");
    expect(loadRun("a")).toBeNull();
  });

  it("expires, and survives corrupt storage", () => {
    saveRun("a", { x: 1 });
    const now = Date.now();
    jest.spyOn(Date, "now").mockReturnValue(now + RUN_MAX_AGE_MS + 1000);
    expect(loadRun("a")).toBeNull();
    for (const bad of ["{", "null", "7", '{"at":"x"}', `{"at":${now}}`]) {
      sessionStorage.setItem("exam_run:b", bad);
      expect(loadRun("b")).toBeNull();
    }
  });

  it("lets the player answer again when the verdict never arrived", () => {
    expect(settledAnswers({ q1: "a", q2: "b", q3: "__TIMEOUT__" }, { q1: {} })).toEqual({ q1: "a", q3: "__TIMEOUT__" });
  });
});
