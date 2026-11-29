import { afterEach, describe, expect, it, vi } from "vitest";
import { rendererCommentaryError, requestRendererCommentary } from "./commentary";

describe("renderer commentary bridge", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("passes generation through the preload bridge", async () => {
    const generate = vi.fn().mockResolvedValue({ commentary: [], error: null });
    vi.stubGlobal("window", { chaturanga: { commentary: { generate } } });

    await expect(requestRendererCommentary({ payloads: [] })).resolves.toStrictEqual({
      commentary: [],
      error: null
    });
    expect(generate).toHaveBeenCalledWith({ payloads: [] });
  });

  it("cancels the request in main by its id when the signal aborts", async () => {
    let finish: (value: unknown) => void = () => undefined;
    const generate = vi.fn(
      (_input: { requestId?: string }) => new Promise((resolve) => (finish = resolve))
    );
    const cancelGenerate = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("window", { chaturanga: { commentary: { generate, cancelGenerate } } });
    const controller = new AbortController();

    const pending = requestRendererCommentary({ payloads: [] }, controller.signal);
    const requestId = generate.mock.calls[0]?.[0].requestId;
    expect(requestId).toStrictEqual(expect.any(String));
    controller.abort();
    expect(cancelGenerate).toHaveBeenCalledWith(requestId);
    finish({ commentary: [], error: null, cancelled: true });
    await expect(pending).resolves.toStrictEqual({ commentary: [], error: null, cancelled: true });

    // Already cancelled: nothing is asked.
    await expect(
      requestRendererCommentary({ payloads: [] }, controller.signal)
    ).resolves.toStrictEqual({ commentary: [], error: null, cancelled: true });
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("turns a renderer/IPC failure into a safe message", () => {
    const message = rendererCommentaryError(new Error("request failed with unit-test-secret"));
    expect(message).toBe("Commentary couldn't be requested. Try again in a moment.");
    expect(message).not.toContain("unit-test-secret");
  });

  it("fails clearly when the desktop commentary bridge is absent", async () => {
    vi.stubGlobal("window", {});
    await expect(requestRendererCommentary({ payloads: [] })).rejects.toThrow(
      "Desktop commentary bridge"
    );
  });
});
