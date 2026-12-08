/**
 * @jest-environment jsdom
 */
import { act, createElement, createRef, useImperativeHandle, type Ref } from "react";
import { createRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { useIsClient, useStoredState } from "@/lib/use-stored-state";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const FALLBACK: string[] = [];
type Setter = (v: string[] | ((p: string[]) => string[])) => void;
const setterRef = createRef<Setter>();

function Probe({ ref }: { ref?: Ref<Setter> }) {
  const [list, setList] = useStoredState<string[]>("probe_list", FALLBACK);
  const isClient = useIsClient();
  useImperativeHandle(ref, () => setList, [setList]);
  return createElement("span", null, `${isClient ? "client" : "server"}:${list.join(",")}`);
}

describe("useStoredState / useIsClient", () => {
  beforeEach(() => localStorage.clear());

  it("renders the fallback on the server", () => {
    localStorage.setItem("probe_list", JSON.stringify(["a"]));
    expect(renderToString(createElement(Probe))).toContain("server:");
  });

  it("reads the stored value on the client and writes updates back", () => {
    localStorage.setItem("probe_list", JSON.stringify(["a"]));
    const el = document.createElement("div");
    act(() => createRoot(el).render(createElement(Probe, { ref: setterRef })));
    expect(el.textContent).toBe("client:a");

    act(() => setterRef.current!((prev) => [...prev, "b"]));
    expect(el.textContent).toBe("client:a,b");
    expect(JSON.parse(localStorage.getItem("probe_list")!)).toEqual(["a", "b"]);
  });

  it("falls back on corrupt JSON", () => {
    localStorage.setItem("probe_list", "{not json");
    const el = document.createElement("div");
    act(() => createRoot(el).render(createElement(Probe, { ref: setterRef })));
    expect(el.textContent).toBe("client:");
  });
});
