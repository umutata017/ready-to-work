import { describe, expect, it } from "vitest";
import { reportSubmissionReady } from "./store";
import { appendDictation } from "@/lib/dictation";

describe("report submission readiness", () => {
  it("requires a note when nothing to report is not selected", () => {
    expect(reportSubmissionReady({ notes: "   ", nothingToReport: false })).toBe(false);
  });

  it("allows a report with a note", () => {
    expect(reportSubmissionReady({ notes: "Completed the repair.", nothingToReport: false })).toBe(true);
  });

  it("allows a fast close with nothing to report", () => {
    expect(reportSubmissionReady({ notes: "", nothingToReport: true })).toBe(true);
  });
});


describe("dictation", () => {
  it("adds spoken text to the notes with sensible spacing and capitals", () => {
    expect(appendDictation("", "replaced the filters")).toBe("Replaced the filters");
    expect(appendDictation("Replaced the filters.", "checked the fan")).toBe("Replaced the filters. Checked the fan");
    expect(appendDictation("Replaced the filters", "and the belts")).toBe("Replaced the filters and the belts");
    expect(appendDictation("Notes ", "  ")).toBe("Notes ");
  });
});
