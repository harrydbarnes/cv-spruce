export interface Vacancy {
  title: string;
  company: string;
  location: string;
  url: string;
  description: string;
}

function clean(value: unknown, max = 150) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export async function search(query: string, token: string, request = fetch) {
  const url = new URL("https://treg.to/call/harvestapi.linkedin.search.jobs:free");
  url.searchParams.set("search", query);
  url.searchParams.set("page", "1");
  const response = await request(url, {
    headers: { "X-Treg-Token": token, "X-Treg-Route-Waterfall": "0" },
    redirect: "error", signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error("Free search unavailable");
  const body = await response.json();
  const data = body?.data ?? body;
  const rows = data?.elements ?? data?.jobs ?? data?.results ?? data;
  if (!Array.isArray(rows)) throw new Error("Unexpected results");
  const jobs = new Map<string, Vacancy>();
  for (const row of rows.slice(0, 50)) {
    const title = clean(row?.title ?? row?.jobTitle);
    const company = clean(row?.company?.name ?? row?.companyName ?? row?.company);
    const link = clean(row?.linkedinUrl ?? row?.jobUrl ?? row?.url, 2048);
    const id = link.match(/^https:\/\/(?:[\w-]+\.)?linkedin\.com\/jobs\/view\/(?:[^/?#]+-)?(\d{6,15})(?:[/?#]|$)/i)?.[1]
      ?? String(row?.id ?? row?.jobId ?? "").match(/^\d{6,15}$/)?.[0];
    if (!title || !company || !id) continue;
    jobs.set(id, { title, company, url: "https://www.linkedin.com/jobs/view/" + id + "/",
      location: clean(row.location?.name ?? row.location?.linkedinText ?? row.location),
      description: clean(row.descriptionText ?? row.description?.text ?? row.description, 8000) });
  }
  if (rows.length && !jobs.size) throw new Error("Unrecognised vacancies");
  return [...jobs.values()];
}
