import { expect, it, vi } from "vitest";
import { search } from "../../supabase/functions/treg-jobs/search";

it.each([402, 429, 503])("stops after one free call on %i", async status => {
  const request = vi.fn(async () => new Response(null, { status }));
  await expect(search("Ops&paid=true", "fixture", request)).rejects.toThrow();
  expect(request).toHaveBeenCalledOnce();
  expect(request).toHaveBeenCalledWith(new URL("https://treg.to/call/harvestapi.linkedin.search.jobs:free?search=Ops%26paid%3Dtrue&page=1"),
    expect.objectContaining({ redirect: "error" }));
});

it("maps results to unique canonical job links and ignores untrusted links", async () => {
  const job = { title: "Manager", company: { name: "Demo" }, linkedinUrl: "https://uk.linkedin.com/jobs/view/manager-12345678?tracking=test" };
  const rows = [job, job, { ...job, linkedinUrl: "https://example.com/jobs/view/12345679" }];
  const jobs = await search("Manager", "fixture", async () => Response.json({ elements: rows }));
  expect(jobs).toEqual([{ title: "Manager", company: "Demo", location: "", description: "", url: "https://www.linkedin.com/jobs/view/12345678/" }]);
});
