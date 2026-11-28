import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Download,
  File as FileIcon,
  FileImage,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  History,
  Ruler,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useRef, useState } from "react";
import {
  currentDocuments,
  directlyReplaced,
  documentVersion,
  filterDocuments,
  guessDocumentType,
  needsConfirmation,
  olderVersions,
  titleFromFileName,
  typesInUse,
  type JobDocument,
} from "@/data/documents";
import { DOCUMENT_TYPES, requesterName, type DocumentType, type Job } from "@/data/jobs";
import { formatFileSize, formatTime, jobFileDownloadUrl } from "@/data/store";
import { cn } from "@/lib/utils";
import { useTechnician } from "@/state/technician";
import { FieldButton } from "./FieldButton";
import { FieldSelect, TextInput } from "./inputs";

/** Picks an icon from the document type, the file type or the extension. */
function iconFor(doc: JobDocument) {
  if (doc.document.type === "Drawing") return Ruler;
  const name = doc.name.toLowerCase();
  const type = doc.contentType ?? "";
  if (/\.(xlsx?|xlsm|csv|ods|numbers)$/.test(name) || type.includes("spreadsheet") || type.includes("excel") || type === "text/csv") {
    return FileSpreadsheet;
  }
  if (type.startsWith("image/")) return FileImage;
  if (/\.(pdf|docx?|odt|txt|rtf)$/.test(name) || type === "application/pdf" || type.startsWith("text/")) return FileText;
  return FileIcon;
}

async function openDocument(doc: JobDocument) {
  window.location.href = await jobFileDownloadUrl(doc);
}

/**
 * Documents of a job: drawings, specifications, manuals, permits … Each has a name and a type.
 * A new document can replace older ones; those stay visible but are marked outdated, and the
 * technician confirms the new version in the ready check.
 */
export function DocumentsPanel({ job, role }: { job: Job; role: "technician" | "supervisor" }) {
  const { technicianId } = useTechnician();
  const me = role === "supervisor" ? "supervisor" : technicianId;
  const current = currentDocuments(job);
  const picker = useRef<HTMLInputElement>(null);
  const [adding, setAdding] = useState<{ file: File; replaces: JobDocument | undefined } | null>(null);
  const [pendingReplace, setPendingReplace] = useState<JobDocument | undefined>(undefined);
  const [query, setQuery] = useState("");
  const [type, setType] = useState<DocumentType | "all">("all");
  const types = typesInUse(current);
  const shown = filterDocuments(current, { query, type });
  const filtering = Boolean(query.trim()) || type !== "all";

  function chooseFile(replaces?: JobDocument) {
    setPendingReplace(replaces);
    picker.current?.click();
  }

  return (
    <section aria-label="Documents" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">Documents</h2>
        {current.length > 0 && (
          <span className="text-xs font-semibold text-muted-foreground">
            {filtering ? `${shown.length} of ${current.length}` : current.length}
          </span>
        )}
      </div>

      {current.length > 1 && (
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,12rem)]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <TextInput
              type="search"
              className="pl-12"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name"
              aria-label="Search documents by name"
            />
          </div>
          <FieldSelect aria-label="Document type" value={type} onChange={(e) => setType(e.target.value as DocumentType | "all")}>
            <option value="all">All types</option>
            {types.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </FieldSelect>
        </div>
      )}

      {current.length === 0 && !adding && (
        <p className="rounded-2xl border border-border bg-card px-4 py-3 font-medium text-muted-foreground shadow-card">
          No documents yet.
        </p>
      )}

      {shown.map((doc) => (
        <DocumentCard key={doc.id} job={job} doc={doc} role={role} me={me} onNewVersion={() => chooseFile(doc)} />
      ))}

      {filtering && shown.length === 0 && (
        <p className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-dashed border-border px-4 py-3 font-medium text-muted-foreground">
          No documents match.
          <button
            type="button"
            className="inline-flex min-h-10 items-center gap-1 font-semibold text-brand-ink hover:underline"
            onClick={() => {
              setQuery("");
              setType("all");
            }}
          >
            <X className="size-4" aria-hidden /> Clear filter
          </button>
        </p>
      )}

      {!job.cancellation && (
        <>
          <input
            ref={picker}
            type="file"
            className="sr-only"
            aria-label="Choose a document to upload"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) setAdding({ file, replaces: pendingReplace });
              e.target.value = "";
            }}
          />
          {adding ? (
            <AddDocumentForm
              key={adding.file.name + adding.file.size}
              job={job}
              file={adding.file}
              me={me}
              initialReplaces={adding.replaces}
              onDone={() => setAdding(null)}
            />
          ) : (
            <>
              <FieldButton variant="tile" className="flex-row text-base" onClick={() => chooseFile()}>
                <FilePlus2 className="size-5" />
                Add a document
              </FieldButton>
              <p className="text-sm font-medium text-muted-foreground">
                Drawings, specifications, manuals, permits … up to 20 MB each.
              </p>
            </>
          )}
        </>
      )}
    </section>
  );
}

function DocumentCard({
  job,
  doc,
  role,
  me,
  onNewVersion,
}: {
  job: Job;
  doc: JobDocument;
  role: "technician" | "supervisor";
  me: string;
  onNewVersion: () => void;
}) {
  const { deleteFile } = useTechnician();
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const Icon = iconFor(doc);
  const version = documentVersion(job, doc.id);
  const replaced = directlyReplaced(job, doc.id);
  const older = olderVersions(job, doc.id);
  const toConfirm = needsConfirmation(job, doc);
  const canRemove = role === "supervisor" || doc.uploadedBy === me;

  async function run(action: () => Promise<void>, failure: string) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : failure);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className={cn("rounded-2xl border bg-card shadow-card", toConfirm ? "border-change-border" : "border-border")}>
      <div className="space-y-3 p-4">
        <div className="flex items-start gap-3">
          <Icon className="mt-0.5 size-7 shrink-0 text-brand-ink" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="break-words font-bold leading-snug">{doc.document.title}</p>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-brand-ink ring-1 ring-inset ring-border">
                {doc.document.type}
              </span>
              {version > 1 && (
                <span className="rounded-full bg-brand-ink px-2 py-0.5 text-xs font-semibold text-white">v{version} · latest</span>
              )}
            </div>
            <p className="mt-1 break-all text-sm font-medium text-muted-foreground">
              {doc.name} · {formatFileSize(doc.sizeBytes)} · {requesterName(doc.uploadedBy)} · {formatTime(doc.createdAt)}
            </p>
          </div>
        </div>

        {replaced.length > 0 && (
          <div className="space-y-1 rounded-lg bg-accent px-3 py-2 text-sm font-medium">
            <p>
              <span className="font-semibold">Replaces:</span> {replaced.map((r) => r.document.title).join(", ")}
            </p>
            {doc.document.changeNote && (
              <p>
                <span className="font-semibold">What changed:</span> {doc.document.changeNote}
              </p>
            )}
          </div>
        )}

        {replaced.length > 0 && (
          <p className={cn("flex items-center gap-2 text-sm font-semibold", toConfirm ? "text-change-foreground" : "text-success")}>
            {toConfirm ? <AlertTriangle className="size-4 shrink-0" aria-hidden /> : <CheckCircle2 className="size-4 shrink-0" aria-hidden />}
            {!toConfirm
              ? `Confirmed by ${doc.document.confirmedBy ? requesterName(doc.document.confirmedBy) : "technician"} · ${formatTime(doc.document.confirmedAt!)}`
              : role === "supervisor"
                ? "New version not confirmed by the technician yet"
                : "New version: confirm it in the ready check"}
          </p>
        )}

        {confirmRemove ? (
          <div className="grid gap-2 sm:grid-cols-2">
            <FieldButton
              variant="danger"
              className="text-base"
              disabled={busy}
              onClick={() => void run(() => deleteFile(doc), "The document could not be removed.")}
            >
              <Trash2 className="size-5" />
              {busy ? "Removing…" : "Yes, remove"}
            </FieldButton>
            <FieldButton variant="tile" className="min-h-tap flex-row text-base" onClick={() => setConfirmRemove(false)}>
              Keep it
            </FieldButton>
            {older.length > 0 && (
              <p className="text-sm font-medium text-muted-foreground sm:col-span-2">
                The version it replaced becomes the current one again.
              </p>
            )}
          </div>
        ) : (
          <div className={cn("grid gap-2", canRemove ? "grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]" : "grid-cols-2")}>
            <FieldButton
              variant="tile"
              className="min-h-tap flex-row py-2 text-base"
              disabled={busy}
              onClick={() => void run(() => openDocument(doc), "The document could not be opened.")}
            >
              <Download className="size-5" />
              Open
            </FieldButton>
            {!job.cancellation && (
              <FieldButton variant="tile" className="min-h-tap flex-row py-2 text-base" onClick={onNewVersion}>
                <Upload className="size-5" />
                New version
              </FieldButton>
            )}
            {canRemove && (
              <FieldButton
                variant="tile"
                aria-label={`Remove ${doc.document.title}`}
                className="min-h-tap w-tap flex-row p-0"
                onClick={() => setConfirmRemove(true)}
              >
                <Trash2 className="size-5" />
              </FieldButton>
            )}
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm font-semibold text-cancel-foreground">
            {error}
          </p>
        )}
      </div>

      {older.length > 0 && (
        <details className="group border-t border-border">
          <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 text-sm font-semibold text-muted-foreground [&::-webkit-details-marker]:hidden">
            <History className="size-4" aria-hidden />
            Outdated versions ({older.length}): do not use
            <ChevronDown className="ml-auto size-4 transition group-open:rotate-180" aria-hidden />
          </summary>
          <ul className="divide-y divide-border border-t border-border bg-secondary/50">
            {older.map((old) => (
              <OutdatedVersion key={old.id} job={job} doc={old} latest={doc} />
            ))}
          </ul>
        </details>
      )}
    </article>
  );
}

/** A replaced document: greyed out, and opening it asks first. */
function OutdatedVersion({ job, doc, latest }: { job: Job; doc: JobDocument; latest: JobDocument }) {
  const [warning, setWarning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <li className="space-y-2 px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 text-muted-foreground">
          <p className="break-words font-semibold line-through decoration-1">
            {doc.document.title} · v{documentVersion(job, doc.id)}
          </p>
          <p className="text-xs font-semibold uppercase tracking-wide text-cancel-foreground">
            Outdated{doc.document.replacedAt ? ` since ${formatTime(doc.document.replacedAt)}` : ""}: do not use
          </p>
        </div>
        {!warning && (
          <button
            type="button"
            onClick={() => setWarning(true)}
            className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-muted-foreground hover:bg-accent"
          >
            <Download className="size-4" aria-hidden /> Open
          </button>
        )}
      </div>
      {warning && (
        <div className="space-y-2 rounded-lg bg-change-surface p-3 text-sm font-medium text-change-foreground">
          <p>This version is outdated. Work from “{latest.document.title}” instead. Open it anyway, for example to compare?</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="min-h-10 rounded-lg bg-change-fill px-3 font-semibold text-foreground"
              onClick={async () => {
                try {
                  await openDocument(doc);
                } catch (err) {
                  setError(err instanceof Error ? err.message : "The document could not be opened.");
                }
              }}
            >
              Open outdated version
            </button>
            <button type="button" className="min-h-10 rounded-lg px-3 font-semibold" onClick={() => setWarning(false)}>
              Cancel
            </button>
          </div>
          {error && <p role="alert">{error}</p>}
        </div>
      )}
    </li>
  );
}

/** After choosing a file: name, type, and which documents it replaces (if any). */
function AddDocumentForm({
  job,
  file,
  me,
  initialReplaces,
  onDone,
}: {
  job: Job;
  file: File;
  me: string;
  initialReplaces: JobDocument | undefined;
  onDone: () => void;
}) {
  const { uploadFile } = useTechnician();
  const current = currentDocuments(job);
  const [title, setTitle] = useState(() => titleFromFileName(file.name));
  const [type, setType] = useState<DocumentType>(() => initialReplaces?.document.type ?? guessDocumentType(file.name));
  const [replaces, setReplaces] = useState<string[]>(() => (initialReplaces ? [initialReplaces.id] : []));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggle(id: string) {
    setReplaces((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  }

  async function upload() {
    setBusy(true);
    setError(null);
    try {
      await uploadFile(job.id, file, me, "file", { title, type, replaces, changeNote: note });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : `"${file.name}" could not be uploaded.`);
      setBusy(false);
    }
  }

  return (
    <form
      className="space-y-4 rounded-2xl border border-input bg-accent p-4"
      onSubmit={(e) => {
        e.preventDefault();
        void upload();
      }}
    >
      <p className="break-all text-sm font-semibold">
        Adding: <span className="font-medium">{file.name}</span>
      </p>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,12rem)]">
        <label className="block text-sm font-semibold">
          Name
          <TextInput className="mt-1" value={title} onChange={(e) => setTitle(e.target.value)} required />
        </label>
        <label className="block text-sm font-semibold">
          Type
          <FieldSelect className="mt-1" value={type} onChange={(e) => setType(e.target.value as DocumentType)}>
            {DOCUMENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </FieldSelect>
        </label>
      </div>

      {current.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold">Does this replace other documents?</legend>
          <p className="text-sm font-medium text-muted-foreground">
            Tick the documents this one makes outdated. The technician has to confirm the new version.
          </p>
          <ul className="max-h-64 space-y-1.5 overflow-y-auto">
            {current.map((doc) => (
              <li key={doc.id}>
                <label
                  className={cn(
                    "flex min-h-tap cursor-pointer items-center gap-3 rounded-xl border bg-card px-3 py-2",
                    replaces.includes(doc.id) ? "border-brand-ink" : "border-border",
                  )}
                >
                  <input
                    type="checkbox"
                    className="size-5 shrink-0 accent-brand-ink"
                    checked={replaces.includes(doc.id)}
                    onChange={() => toggle(doc.id)}
                  />
                  <span className="min-w-0">
                    <span className="block break-words font-semibold leading-snug">{doc.document.title}</span>
                    <span className="text-xs font-medium text-muted-foreground">
                      {doc.document.type} · v{documentVersion(job, doc.id)} · {formatTime(doc.createdAt)}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      )}

      {replaces.length > 0 && (
        <label className="block text-sm font-semibold">
          What changed? (the technician sees this)
          <TextInput className="mt-1" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Flue moved 40 cm left" />
        </label>
      )}

      <div className="grid gap-2 sm:grid-cols-2">
        <FieldButton type="submit" className="text-base" disabled={busy || !title.trim()}>
          <Upload className="size-5" />
          {busy ? "Uploading…" : replaces.length ? "Upload new version" : "Upload document"}
        </FieldButton>
        <FieldButton type="button" variant="tile" className="min-h-tap flex-row text-base" disabled={busy} onClick={onDone}>
          Cancel
        </FieldButton>
      </div>
      {error && (
        <p role="alert" className="text-sm font-semibold text-cancel-foreground">
          {error}
        </p>
      )}
    </form>
  );
}
