import { describe, expect, it } from "vitest";
import { isRetryable } from "./youtube";

describe("isRetryable", () => {
  it("retries transient YouTube errors", () => {
    expect(isRetryable(409, "SERVICE_UNAVAILABLE")).toBe(true);
    expect(isRetryable(503)).toBe(true);
    expect(isRetryable(500)).toBe(true);
    expect(isRetryable(429)).toBe(true);
  });

  it("does not retry duplicates or missing videos", () => {
    expect(isRetryable(409, "videoAlreadyInPlaylist")).toBe(false);
    expect(isRetryable(404)).toBe(false);
    expect(isRetryable(403, "forbidden")).toBe(false);
  });
});
