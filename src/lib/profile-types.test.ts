import { describe, it, expect } from "vitest";
import {
  EMPTY_CAREER_PROFILE,
  calculateProfileStrength,
  checkJobSpecAgainstPreferences,
  profileToCvMarkdown,
  type CareerProfile,
} from "./profile-types";
import { generateSystemInstruction } from "./prompt-utils";

describe("profile-types", () => {
  it("computes 0% strength for an empty profile and lists missing fields", () => {
    const result = calculateProfileStrength(EMPTY_CAREER_PROFILE);
    expect(result.score).toBe(0);
    expect(result.missing.length).toBeGreaterThanOrEqual(5);
  });

  it("computes 100% strength when all key sections are populated", () => {
    const full: CareerProfile = {
      ...EMPTY_CAREER_PROFILE,
      basics: { ...EMPTY_CAREER_PROFILE.basics, fullName: "Alex Mercer", headline: "Staff Engineer" },
      summary: "Experienced distributed systems and frontend engineer with 10+ years shipping web apps.",
      experience: [
        {
          id: "1",
          role: "Senior Engineer",
          company: "Acme",
          location: "London",
          startDate: "2021",
          endDate: "",
          current: true,
          highlights: ["Led platform migration reducing latency by 40%"],
        },
      ],
      skills: ["TypeScript", "React", "PostgreSQL"],
      careerStory: "Looking to lead high-trust product engineering teams focused on developer tools.",
      preferences: {
        ...EMPTY_CAREER_PROFILE.preferences,
        targetRoles: ["Staff Engineer"],
      },
    };
    const result = calculateProfileStrength(full);
    expect(result.score).toBe(100);
    expect(result.missing).toEqual([]);
  });

  it("serializes structured profile into clean Markdown", () => {
    const profile: CareerProfile = {
      ...EMPTY_CAREER_PROFILE,
      basics: { ...EMPTY_CAREER_PROFILE.basics, fullName: "Sam Taylor", headline: "Product Engineer" },
      skills: ["React", "Node.js"],
      experience: [
        {
          id: "e1",
          role: "Engineer",
          company: "Spruce Ltd",
          location: "Remote",
          startDate: "2023",
          endDate: "",
          current: true,
          highlights: ["Built job discovery engine"],
        },
      ],
    };

    const md = profileToCvMarkdown(profile);
    expect(md).toContain("# Sam Taylor");
    expect(md).toContain("## Skills");
    expect(md).toContain("React, Node.js");
    expect(md).toContain("### Engineer — Spruce Ltd (Remote)");
    expect(md).toContain("- Built job discovery engine");
  });

  it("enforces strict factual grounding in system prompt", () => {
    const instruction = generateSystemInstruction("Normal", "Middle");
    expect(instruction).toContain("STRICT FACTUAL GROUNDING");
    expect(instruction).toContain("NEVER invent");
  });
});

describe("job specification preference checks", () => {
  const base = EMPTY_CAREER_PROFILE.preferences;

  it("matches whole phrases, ignores case and deduplicates dealbreakers", () => {
    const warnings = checkJobSpecAgainstPreferences("Unpaid.\nTravel   Required. C++ preferred.", {
      ...base,
      dealbreakers: ["paid", "travel required", " Travel Required ", "C++", " "],
    });
    expect(warnings).toEqual(["Potential dealbreaker mentioned: travel required", "Potential dealbreaker mentioned: C++"]);
  });

  it.each(["5 days in office", "5 days in the office", "ON-SITE ONLY", "onsite only", "no remote"])(
    "flags an explicit requirement for office work: %s",
    (phrase) => {
      expect(checkJobSpecAgainstPreferences(phrase, { ...base, workMode: "remote" })).toHaveLength(1);
      expect(checkJobSpecAgainstPreferences(phrase, { ...base, workMode: "hybrid" })).toEqual([]);
    }
  );

  it("allows empty, ambiguous or flexible specifications", () => {
    const preferences = { ...base, workMode: "remote" as const, preferredLocations: ["London"] };
    expect(checkJobSpecAgainstPreferences("", preferences)).toEqual([]);
    expect(checkJobSpecAgainstPreferences("Manchester", preferences)).toEqual([]);
    expect(checkJobSpecAgainstPreferences("Hybrid. No remote restrictions.", preferences)).toEqual([]);
    expect(checkJobSpecAgainstPreferences("On site occasionally, with remote work available.", preferences)).toEqual([]);
  });
});

it("adds only confirmed evidence without replacing a raw CV", () => {
  const entry = { id: "1", context: "Support", action: "Built tracker", result: "Reduced delays", verified: true };
  const text = profileToCvMarkdown({ ...EMPTY_CAREER_PROFILE, rawCvText: "Original CV",
    preferences: { ...EMPTY_CAREER_PROFILE.preferences, evidence: [entry, { ...entry, id: "2", result: "Unconfirmed", verified: false }] } });
  expect(text).toContain("Original CV");
  expect(text).toContain("Reduced delays");
  expect(text).not.toContain("Unconfirmed");
});
