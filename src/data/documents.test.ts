import { describe, expect, it } from "vitest";
import {
  currentDocuments,
  documentVersion,
  filterDocuments,
  guessDocumentType,
  jobDocuments,
  olderVersions,
  titleFromFileName,
  typesInUse,
  unconfirmedDocuments,
} from "./documents";
import { jobs, type DocumentInfo, type Job, type JobFile } from "./jobs";
import { jobReadiness } from "./readiness";
import { readyCheckSummary } from "./store";

let minute = 0;
const doc = (id: string, title: string, type: DocumentInfo["type"], extra: Partial<DocumentInfo> = {}): JobFile => ({
  id,
  kind: "file",
  name: `${id}.pdf`,
  storagePath: `J-2481/${id}.pdf`,
  sizeBytes: 1000,
  uploadedBy: "supervisor",
  createdAt: new Date(Date.UTC(2026, 10, 20, 10, minute++)).toISOString(),
  document: { title, type, ...extra },
});

// Flue layout A was replaced by B, B by C. Two old pipe drawings were merged into one plan.
const flueA = doc("flue-a", "Flue layout Rev A", "Drawing", { replacedBy: "flue-b", confirmedAt: "2026-11-20T12:00:00Z" });
const flueB = doc("flue-b", "Flue layout Rev B", "Drawing", { replacedBy: "flue-c", confirmedAt: "2026-11-21T12:00:00Z" });
const flueC = doc("flue-c", "Flue layout Rev C", "Drawing", { changeNote: "Flue moved 40 cm left" });
const pipes1 = doc("pipes-1", "Pipes ground floor", "Drawing", { replacedBy: "pipes-all" });
const pipes2 = doc("pipes-2", "Pipes first floor", "Drawing", { replacedBy: "pipes-all" });
const pipesAll = doc("pipes-all", "Pipe plan all floors", "Drawing", { confirmedAt: "2026-11-22T09:00:00Z" });
const datasheet = doc("datasheet", "Boiler datasheet", "Specification");
const photo: JobFile = { ...datasheet, id: "photo", kind: "photo", document: undefined };

const job = (files: JobFile[]): Job => ({
  ...jobs[0]!,
  history: [],
  parts: [],
  files,
  workspace: { state: "free", by: "site" },
  items: jobs[0]!.items.map((item) => ({ ...item, checked: true, locationStatus: "available" })),
});
const all = job([flueA, flueB, flueC, pipes1, pipes2, pipesAll, datasheet, photo]);

describe("documents", () => {
  it("lists only documents that are not replaced, newest first, without photos", () => {
    expect(currentDocuments(all).map((d) => d.id)).toEqual(["datasheet", "pipes-all", "flue-c"]);
  });

  it("counts versions through the chain, also when one document replaces several", () => {
    expect(documentVersion(all, "flue-a")).toBe(1);
    expect(documentVersion(all, "flue-c")).toBe(3);
    expect(documentVersion(all, "pipes-all")).toBe(2);
    expect(olderVersions(all, "flue-c").map((d) => d.id)).toEqual(["flue-b", "flue-a"]);
    expect(olderVersions(all, "pipes-all").map((d) => d.id).sort()).toEqual(["pipes-1", "pipes-2"]);
  });

  it("asks to confirm a new version until the technician did, even if older ones were confirmed", () => {
    expect(unconfirmedDocuments(all).map((d) => d.id)).toEqual(["flue-c"]);
    // A first document (nothing replaced) does not need a confirmation.
    expect(unconfirmedDocuments(job([datasheet]))).toEqual([]);
  });

  it("blocks the ready check and marks the job to check until the new version is confirmed", () => {
    expect(readyCheckSummary(all)).toMatchObject({ unconfirmedDocuments: 1, ready: false });
    expect(jobReadiness(all, { hasOpenUpdate: false })).toEqual({
      level: "check",
      reasons: [{ level: "check", kind: "document", text: "New version not confirmed: Flue layout Rev C (v3)" }],
    });
    const confirmed = job([flueA, flueB, { ...flueC, document: { ...flueC.document!, confirmedAt: "2026-11-23T08:00:00Z" } }]);
    expect(readyCheckSummary(confirmed).ready).toBe(true);
  });

  it("filters by name and type", () => {
    const docs = currentDocuments(all);
    expect(filterDocuments(docs, { query: "  FLUE ", type: "all" }).map((d) => d.id)).toEqual(["flue-c"]);
    expect(filterDocuments(docs, { query: "", type: "Specification" }).map((d) => d.id)).toEqual(["datasheet"]);
    expect(filterDocuments(docs, { query: "datasheet.pdf", type: "all" }).map((d) => d.id)).toEqual(["datasheet"]);
    expect(filterDocuments(docs, { query: "flue", type: "Specification" })).toEqual([]);
    expect(typesInUse(docs)).toEqual(["Drawing", "Specification"]);
  });

  it("treats files from before the document migration as documents named after the file", () => {
    const old: JobFile = { ...datasheet, id: "old", name: "Offerte.xlsx", document: undefined };
    expect(jobDocuments(job([old]))[0]!.document).toEqual({ title: "Offerte.xlsx", type: "Other" });
  });

  it("suggests a name and type from the file name", () => {
    expect(titleFromFileName("Flue_layout.pdf")).toBe("Flue layout");
    expect(guessDocumentType("ground-floor.dwg")).toBe("Drawing");
    expect(guessDocumentType("Boiler datasheet.pdf")).toBe("Specification");
    expect(guessDocumentType("Handleiding ketel.pdf")).toBe("Manual");
    expect(guessDocumentType("offerte.xlsx")).toBe("Other");
  });
});
