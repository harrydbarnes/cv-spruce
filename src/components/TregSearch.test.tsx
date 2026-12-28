import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { TregSearch } from "./TregSearch";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase", () => ({ supabase: { functions: { invoke } } }));

it("requires an explicit search and passes the chosen listing to the board", async () => {
  const job = { title: "Analyst", company: "Demo", url: "https://www.linkedin.com/jobs/view/1234567/", location: "London", description: "" };
  invoke.mockResolvedValueOnce({ data: { enabled: true } }).mockResolvedValueOnce({ data: { jobs: [job] } });
  const save = vi.fn().mockResolvedValue(undefined);
  render(<TregSearch tracked={() => undefined} save={save} />);
  fireEvent.click(await screen.findByText("Search LinkedIn with Treg Free"));
  fireEvent.change(screen.getByLabelText("Job title and location"), { target: { value: "Analyst" } });
  expect(invoke).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByText("Search for free"));
  await waitFor(() => expect(invoke).toHaveBeenLastCalledWith("treg-jobs", { body: { query: "Analyst" } }));
  fireEvent.click(await screen.findByText("Save to board"));
  expect(save).toHaveBeenCalledWith(job);
});
