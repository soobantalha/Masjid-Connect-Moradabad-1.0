import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

const mocks = vi.hoisted(() => ({
  callable: vi.fn(),
  httpsCallable: vi.fn(() => mocks.callable),
}));

vi.mock("firebase/functions", () => ({ httpsCallable: mocks.httpsCallable }));
vi.mock("@/lib/firebase", () => ({ functions: { name: "functions" }, isFirebaseConfigured: true }));

import { VisitorAnalytics } from "@/components/visitor-analytics";

describe("visitor analytics release gate", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
    sessionStorage.clear();
    localStorage.clear();
  });

  it("does not call an undeployed callable by default", async () => {
    vi.stubEnv("NEXT_PUBLIC_ENABLE_VISITOR_ANALYTICS", "false");
    await act(async () => root.render(<VisitorAnalytics />));
    expect(mocks.httpsCallable).not.toHaveBeenCalled();
  });

  it("records a page view only when explicitly enabled", async () => {
    vi.stubEnv("NEXT_PUBLIC_ENABLE_VISITOR_ANALYTICS", "true");
    mocks.callable.mockResolvedValue({ data: { ok: true } });
    await act(async () => root.render(<VisitorAnalytics />));
    expect(mocks.httpsCallable).toHaveBeenCalledWith({ name: "functions" }, "recordVisitorEvent");
    expect(mocks.callable).toHaveBeenCalledOnce();
  });
});
