import { DOCUMENT_TYPES, type DocumentInfo, type DocumentType, type Job, type JobFile } from "./jobs";

/**
 * Documents attached to a job: any file that is not a photo. A document can replace one or
 * more older documents (a new version). Only current documents are meant to be used; the
 * ones they replaced stay visible as outdated.
 */
export type JobDocument = JobFile & { document: DocumentInfo };

/** Every document of the job. Before the document migration, files get their file name and type "Other". */
export function jobDocuments(job: Pick<Job, "files">): JobDocument[] {
  return (job.files ?? [])
    .filter((file) => file.kind === "file")
    .map((file) => ({ ...file, document: file.document ?? { title: file.name, type: "Other" as const } }));
}

/** Documents that are not replaced by a newer one, newest first. */
export function currentDocuments(job: Pick<Job, "files">): JobDocument[] {
  return jobDocuments(job)
    .filter((doc) => !doc.document.replacedBy)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** The documents this one replaced, and the ones those replaced, newest first. */
export function olderVersions(job: Pick<Job, "files">, documentId: string): JobDocument[] {
  const all = jobDocuments(job);
  const found: JobDocument[] = [];
  const seen = new Set<string>([documentId]);
  const queue = [documentId];
  while (queue.length) {
    const id = queue.shift()!;
    for (const doc of all) {
      if (doc.document.replacedBy === id && !seen.has(doc.id)) {
        seen.add(doc.id);
        found.push(doc);
        queue.push(doc.id);
      }
    }
  }
  return found.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** The documents this one directly replaced. */
export function directlyReplaced(job: Pick<Job, "files">, documentId: string): JobDocument[] {
  return jobDocuments(job).filter((doc) => doc.document.replacedBy === documentId);
}

/** 1 for a first document; one more than the highest version it replaced. */
export function documentVersion(job: Pick<Job, "files">, documentId: string, depth = 0): number {
  if (depth > 50) return 1; // guards against a loop in bad data
  const replaced = directlyReplaced(job, documentId);
  return replaced.length ? 1 + Math.max(...replaced.map((doc) => documentVersion(job, doc.id, depth + 1))) : 1;
}

/** A new version the technician still has to confirm: it replaced something and is not confirmed. */
export function needsConfirmation(job: Pick<Job, "files">, doc: JobDocument): boolean {
  return !doc.document.replacedBy && !doc.document.confirmedAt && directlyReplaced(job, doc.id).length > 0;
}

export function unconfirmedDocuments(job: Pick<Job, "files">): JobDocument[] {
  return currentDocuments(job).filter((doc) => needsConfirmation(job, doc));
}

export type DocumentFilter = { query: string; type: DocumentType | "all" };

/** Name (or file name) contains the query, and the type matches. */
export function filterDocuments(docs: JobDocument[], filter: DocumentFilter): JobDocument[] {
  const query = filter.query.trim().toLocaleLowerCase();
  return docs.filter(
    (doc) =>
      (filter.type === "all" || doc.document.type === filter.type) &&
      (!query ||
        doc.document.title.toLocaleLowerCase().includes(query) ||
        doc.name.toLocaleLowerCase().includes(query)),
  );
}

/** Types that occur among the documents, in the standard order (for the filter). */
export function typesInUse(docs: JobDocument[]): DocumentType[] {
  return DOCUMENT_TYPES.filter((type) => docs.some((doc) => doc.document.type === type));
}

/** A name from a file name: "Flue layout.pdf" → "Flue layout". */
export function titleFromFileName(name: string): string {
  return name.replace(/\.[a-z0-9]{1,5}$/i, "").replace(/[_]+/g, " ").trim() || name;
}

/** A sensible starting type from the file name; the person can change it. */
export function guessDocumentType(name: string): DocumentType {
  const lower = name.toLowerCase();
  if (/\.(dwg|dxf|ifc)$/.test(lower) || /(drawing|tekening|layout|plan)\b/.test(lower)) return "Drawing";
  if (/(manual|handleiding|instructions?)\b/.test(lower)) return "Manual";
  if (/(permit|vergunning|certificate|certificaat)\b/.test(lower)) return "Permit";
  if (/(safety|veiligheid|vca|lmra|rie)\b/.test(lower)) return "Safety";
  if (/(spec|datasheet|datablad|specificatie)/.test(lower)) return "Specification";
  return "Other";
}
