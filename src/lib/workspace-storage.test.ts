import { expect, it } from "vitest";
import { inventory } from "./workspace-storage";

it("scopes erasure to the current workspace and leaves unrelated origin data alone", () => {
  localStorage.clear();
  sessionStorage.clear();
  for (const key of ["cv-spruce-account-a:gemini-key", "cv-spruce-account-b:gemini-key",
    "cv-spruce-draft-a-cv-spruce-batch-workspace-v1", "saved-cvs", "unrelated"]) localStorage.setItem(key, "sample");
  sessionStorage.setItem("cv-spruce-account-a:openai-key", "sample");
  expect(inventory("a", true)).toHaveLength(2);
  for (const item of inventory("a")) item.storage.removeItem(item.key);
  expect(inventory("a")).toHaveLength(0);
  expect(inventory("b")).toHaveLength(1);
  expect(inventory()).toHaveLength(1);
  expect(localStorage.getItem("unrelated")).toBe("sample");
});
