import { describe, it, expect } from "vitest";
import { getSafeHttpUrl } from "./validation-utils";

describe("getSafeHttpUrl", () => {
  it("allows http and https URLs and normalizes them", () => {
    expect(getSafeHttpUrl("https://example.com/jobs/123")).toBe("https://example.com/jobs/123");
    expect(getSafeHttpUrl("  http://example.com/apply  ")).toBe("http://example.com/apply");
  });

  it("rejects unsafe schemes and invalid URLs", () => {
    expect(getSafeHttpUrl("javascript:alert(1)")).toBeNull();
    expect(getSafeHttpUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(getSafeHttpUrl("vbscript:msgbox(1)")).toBeNull();
    expect(getSafeHttpUrl("not a url")).toBeNull();
    expect(getSafeHttpUrl("")).toBeNull();
    expect(getSafeHttpUrl(undefined)).toBeNull();
  });
});
