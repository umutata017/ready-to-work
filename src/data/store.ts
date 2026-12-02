import { supabase } from "@/lib/supabase";
import { formatScheduleAbsolute, scheduleFromDraft, type ScheduleDraft } from "./planning";
import { unconfirmedDocuments } from "./documents";
import type { InventoryItem } from "./inventory";
import {
  CANCEL_REASON_LABELS,
  isJobCategory,
  WORKSPACE_STATE_LABELS,
  jobCode,
  partOrderCode,
  technicianName,
  type CancelReason,
  type JobCategory,
  type ItemKind,
  type Job,
  type JobFile,
  type PartOrder,
  type PartOrderStatus,
  type DocumentType,
  type UpdateEntry,
  type WorkspaceState,
  isAssigned,
  workspaceState,
} from "./jobs";

/** What a job card shows: cancellation wins over an unseen update, which wins over the stored status. */
export type DisplayStatus = "cancelled" | "updated" | "in-progress" | Job["status"];

export type ReportStatus = "draft" | "submitted" | "reviewed";
export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  draft: "In progress",
  submitted: "To review",
  reviewed: "Reviewed",
};
export type ReportProblem = { tag: string; note?: string | undefined };
export type ReportMaterial = { name: string; used: boolean; isExtra: boolean };
export type ReportPhoto = { id: string; storagePath: string; url: string; createdAt: string };
export type JobReport = {
  id: string;
  jobId: string;
  technicianId: string;
  /** 1 for the first report; 2, 3, … when the same technician comes back for extra work. */
  part: number;
  notes: string;
  nothingToReport: boolean;
  problems: ReportProblem[];
  materials: ReportMaterial[];
  photos: ReportPhoto[];
  followUpNeeded: boolean;
  followUpText?: string | undefined;
  /** Extra work: extra working days expected (0 = fits in the planned time); undefined = not sure. */
  followUpDays?: number | undefined;
  /** Extra work: who should come, e.g. "an electrician". */
  followUpNeeds?: string | undefined;
  startedAt?: string | undefined;
  endedAt?: string | undefined;
  status: ReportStatus;
  submittedAt?: string | undefined;
  reviewedAt?: string | undefined;
  createdAt: string;
  updatedAt: string;
};

export type ReportDraftInput = {
  jobId: string;
  technicianId: string;
  notes: string;
  nothingToReport: boolean;
  problems: ReportProblem[];
  materials: ReportMaterial[];
  followUpNeeded: boolean;
  followUpText?: string;
  followUpDays?: number | undefined;
  followUpNeeds?: string | undefined;
  startedAt?: string;
  endedAt?: string;
};

export function reportSubmissionReady(input: Pick<ReportDraftInput, "notes" | "nothingToReport">): boolean {
  return Boolean(input.notes.trim() || input.nothingToReport);
}

export function displayStatus(job: Job, hasOpenUpdate: boolean): DisplayStatus {
  if (job.cancellation) return "cancelled";
  if (hasOpenUpdate) return "updated";
  if (job.status === "ready" && typeof job.startedAt === "string") return "in-progress";
  return job.status;
}

export type TechnicianJobFilters = {
  search?: string;
  status?: DisplayStatus | "all";
  jobType?: string;
  sort?: JobSort;
};

/** How a job list is ordered. "default": the screen's own grouping (by day, or as stored). */
export type JobSort = "default" | "newest" | "oldest" | "planned" | "project";
export const JOB_SORT_LABELS: Record<Exclude<JobSort, "default">, string> = {
  newest: "Newest first",
  oldest: "Oldest first",
  planned: "Planned date",
  project: "Project A–Z",
};

/** When the job was added: its "created" history entry, else nothing (older demo rows). */
export function jobAddedAt(job: Pick<Job, "history">): string | undefined {
  return job.history.find((entry) => entry.kind === "created")?.at;
}

/** Newest / oldest go by when the job was added, then by job number. */
function compareAdded(a: Job, b: Job): number {
  const at = (jobAddedAt(a) ?? "").localeCompare(jobAddedAt(b) ?? "");
  if (at !== 0) return at;
  const number = (job: Job) => (job.number ? job.number.year * 100000 + job.number.sequence : 0);
  return number(a) - number(b) || a.id.localeCompare(b.id);
}

export function sortJobs(jobs: Job[], sort: JobSort): Job[] {
  if (sort === "default") return jobs;
  const sorted = [...jobs];
  if (sort === "project") return sorted.sort((a, b) => a.project.localeCompare(b.project));
  if (sort === "oldest") return sorted.sort(compareAdded);
  if (sort === "newest") return sorted.sort((a, b) => compareAdded(b, a));
  // Planned date: earliest first, jobs without a date last.
  return sorted.sort((a, b) => {
    if (!a.schedule || !b.schedule) return a.schedule ? -1 : b.schedule ? 1 : compareAdded(a, b);
    return a.schedule.start.localeCompare(b.schedule.start) || compareAdded(a, b);
  });
}

export function filterTechnicianJobs(jobs: Job[], hasOpenUpdate: (job: Job) => boolean, filters: TechnicianJobFilters): Job[] {
  const search = filters.search?.trim().toLocaleLowerCase() ?? "";
  const status = filters.status ?? "all";
  const jobType = filters.jobType ?? "all";
  const filtered = jobs.filter((job) => {
    const display = displayStatus(job, hasOpenUpdate(job));
    return (
      (!search || matchesJobSearch(job, search)) &&
      (status === "all" || display === status) &&
      (jobType === "all" || job.jobType === jobType)
    );
  });

  return sortJobs(filtered, filters.sort ?? "default");
}

type JobRow = {
  id: string;
  technician_id: string;
  technician_ids?: string[] | null; // missing until the crew migration is applied
  completed_by?: string | null;
  completed_at?: string | null;
  project: string;
  customer: string;
  address: string;
  timeslot: string;
  job_type: string;
  job_category?: string | null;
  status: Job["status"];
  workspace_available: boolean;
  job_year?: number | null;
  job_seq?: number | null;
  scheduled_start?: string | null;
  scheduled_end?: string | null;
  cancel_reason?: CancelReason | null;
  cancel_note?: string | null;
  cancelled_at?: string | null;
  started_at?: string | null; // missing until the job-start migration is applied
  // Missing until the workspace-confirmation migration is applied.
  workspace_state?: WorkspaceState;
  workspace_by?: string | null;
  workspace_at?: string | null;
  workspace_note?: string | null;
  site_contact_name?: string | null;
  site_contact_phone?: string | null;
  confirm_code?: string | null;
};

type TaskRow = {
  id: string;
  job_id: string;
  label: string;
  position: number;
  done_at?: string | null; // missing until the task-checkoff migration is applied
  done_by?: string | null;
};
type ItemRow = {
  id: string;
  job_id: string;
  label: string;
  kind: ItemKind | "personnel"; // "personnel" only in rows from before it was removed
  checked: boolean;
  location_status: string | null;
  position: number;
};
type UpdateRow = {
  id: string;
  job_id: string;
  kind: UpdateEntry["kind"];
  field: string;
  old_value: string;
  new_value: string;
  task_id: string | null;
  message: string | null;
  notify: boolean;
  created_at: string;
  seen_at: string | null;
  actor?: string | null; // missing until the actor migration is applied
  seen_by?: string | null;
};
type ReportRow = {
  id: string;
  job_id: string;
  technician_id: string;
  part?: number | null; // missing until the report-parts migration is applied
  notes: string;
  nothing_to_report: boolean;
  follow_up_needed: boolean;
  follow_up_text: string | null;
  follow_up_days?: number | null; // missing until the report-extra-work-details migration is applied
  follow_up_needs?: string | null;
  started_at: string | null;
  ended_at: string | null;
  status: ReportStatus;
  submitted_at: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
};
type ReportProblemRow = { id: string; report_id: string; tag: string; note: string | null };
type ReportMaterialRow = {
  id: string;
  report_id: string;
  name: string;
  used: boolean;
  is_extra: boolean;
  position: number;
};
type ReportPhotoRow = {
  id: string;
  report_id: string;
  storage_path: string;
  content_type: string;
  size_bytes: number;
  created_at: string;
};

const REPORT_PHOTO_BUCKET = "report-photos";

type PartOrderRow = {
  id: string;
  job_id: string;
  seq: number;
  part: string;
  quantity: number;
  note: string | null;
  status: PartOrderStatus;
  requested_by: string;
  created_at: string;
  ordered_at: string | null;
  delivered_at: string | null;
  cancelled_at: string | null;
  delivery_seen_at?: string | null; // missing until the part-delivery-seen migration is applied
};

function mapPartOrder(row: PartOrderRow): PartOrder {
  return {
    id: row.id,
    seq: row.seq,
    part: row.part,
    quantity: row.quantity,
    note: row.note ?? undefined,
    status: row.status,
    requestedBy: row.requested_by,
    createdAt: row.created_at,
    orderedAt: row.ordered_at ?? undefined,
    deliveredAt: row.delivered_at ?? undefined,
    cancelledAt: row.cancelled_at ?? undefined,
    deliverySeenAt: row.delivery_seen_at ?? undefined,
  };
}

type JobFileRow = {
  id: string;
  job_id: string;
  kind?: "file" | "photo" | null; // missing until the job-photos migration is applied
  name: string;
  storage_path: string;
  size_bytes: number;
  content_type: string | null;
  uploaded_by: string;
  created_at: string;
  // Missing until the document-versions migration is applied.
  title?: string | null;
  doc_type?: DocumentType;
  replaced_by?: string | null;
  replaced_at?: string | null;
  change_note?: string | null;
  confirmed_at?: string | null;
  confirmed_by?: string | null;
};

function mapJobFile(row: JobFileRow): JobFile {
  return {
    id: row.id,
    kind: row.kind === "photo" ? "photo" : "file",
    name: row.name,
    storagePath: row.storage_path,
    sizeBytes: Number(row.size_bytes),
    contentType: row.content_type ?? undefined,
    uploadedBy: row.uploaded_by,
    createdAt: row.created_at,
    document:
      row.kind !== "photo" && row.doc_type
        ? {
            title: row.title?.trim() || row.name,
            type: row.doc_type,
            replacedBy: row.replaced_by ?? undefined,
            replacedAt: row.replaced_at ?? undefined,
            changeNote: row.change_note ?? undefined,
            confirmedAt: row.confirmed_at ?? undefined,
            confirmedBy: row.confirmed_by ?? undefined,
          }
        : undefined,
  };
}

/** True when Supabase says a table does not exist yet (its migration has not been run). */
function isMissingTable(error: { code?: string; message: string } | null): boolean {
  return Boolean(error && (error.code === "42P01" || error.code === "PGRST205" || /could not find the table/i.test(error.message)));
}

function throwIfError(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

function isMissingColumn(error: { message: string } | null, column: string): boolean {
  // PostgREST: 'col' column … schema cache; Postgres: column "col" … does not exist.
  return Boolean(error && (error.message.includes("'" + column + "'") || error.message.includes('"' + column + '"')));
}

type UpdateInsert = Record<string, unknown>;

/** Writes history rows. Before the actor migration is run, retries without the actor column. */
async function insertUpdates(rows: UpdateInsert | UpdateInsert[]): Promise<{ error: { message: string } | null }> {
  const first = await supabase.from("job_updates").insert(rows);
  if (!isMissingColumn(first.error, "actor")) return first;
  const strip = ({ actor: _actor, ...rest }: UpdateInsert) => rest;
  return supabase.from("job_updates").insert(Array.isArray(rows) ? rows.map(strip) : strip(rows));
}

function createPhotoStorageId(): string {
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6]! & 0x0f) | 0x40;
    bytes[8] = (bytes[8]! & 0x3f) | 0x80;
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

function localChildId(databaseId: string): string {
  return databaseId.slice(databaseId.lastIndexOf("-") + 1);
}

function databaseChildId(jobId: string, childId: string): string {
  return childId.startsWith(`${jobId}-`) ? childId : `${jobId}-${childId}`;
}

/** Updates the technician has not tapped "Seen" on yet. */
export function openEntries(job: Job): UpdateEntry[] {
  return job.history.filter((entry) => entry.notify && !entry.seenAt);
}

export function latestOpenEntry(job: Job): UpdateEntry | undefined {
  return openEntries(job).at(-1);
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Older history rows (and the site's link answers) say "Free" / "Not free"; the app says "Available". */
function workspaceWord(value: string): string {
  return value === "Free" ? "Available" : value === "Not free" ? "Not available" : value;
}

function mapJob(
  job: JobRow,
  tasks: TaskRow[],
  items: ItemRow[],
  updates: UpdateRow[],
  parts: PartOrderRow[] = [],
  files: JobFileRow[] = [],
): Job {
  return {
    id: job.id,
    number: job.job_year && job.job_seq ? { year: job.job_year, sequence: job.job_seq } : undefined,
    technicianId: job.technician_id,
    technicianIds: job.technician_ids?.length ? job.technician_ids : [job.technician_id],
    completedBy: job.completed_by ?? undefined,
    completedAt: job.completed_at ? new Date(job.completed_at).toISOString() : undefined,
    project: job.project,
    customer: job.customer,
    address: job.address,
    timeslot: job.timeslot,
    // Normalised to toISOString() so schedules from the database and the form compare as strings.
    schedule:
      job.scheduled_start && job.scheduled_end
        ? {
            start: new Date(job.scheduled_start).toISOString(),
            end: new Date(job.scheduled_end).toISOString(),
          }
        : undefined,
    jobType: job.job_type,
    jobCategory: isJobCategory(job.job_category) ? job.job_category : undefined,
    status: job.status,
    startedAt: "started_at" in job ? (job.started_at ? new Date(job.started_at).toISOString() : null) : undefined,
    tasks: tasks
      .filter((task) => task.job_id === job.id)
      .sort((a, b) => a.position - b.position)
      .map((task) => ({
        id: localChildId(task.id),
        label: task.label,
        doneAt: task.done_at ? new Date(task.done_at).toISOString() : undefined,
        doneBy: task.done_by ?? undefined,
      })),
    items: items
      // Personnel is no longer a kind of item (rows left from before the equipment/material split).
      .filter((item) => item.job_id === job.id && item.kind !== "personnel")
      .sort((a, b) => a.position - b.position)
      .map((item) => ({
        id: localChildId(item.id),
        label: item.label,
        kind: item.kind as ItemKind,
        checked: item.checked,
        locationStatus: item.location_status ?? undefined,
      })),
    workspaceAvailable: job.workspace_available,
    workspace: job.workspace_state
      ? {
          state: job.workspace_state,
          by: job.workspace_by ?? undefined,
          at: job.workspace_at ? new Date(job.workspace_at).toISOString() : undefined,
          note: job.workspace_note ?? undefined,
        }
      : undefined,
    siteContact:
      "site_contact_name" in job ? { name: job.site_contact_name ?? undefined, phone: job.site_contact_phone ?? undefined } : undefined,
    confirmCode: job.confirm_code ?? undefined,
    parts: parts
      .filter((order) => order.job_id === job.id)
      .sort((a, b) => a.seq - b.seq)
      .map(mapPartOrder),
    files: files
      .filter((file) => file.job_id === job.id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map(mapJobFile),
    cancellation: job.cancel_reason
      ? {
          reason: job.cancel_reason,
          note: job.cancel_note ?? undefined,
          at: job.cancelled_at ?? "",
        }
      : undefined,
    history: updates
      .filter((update) => update.job_id === job.id)
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((update) => ({
        id: update.id,
        at: update.created_at,
        kind: update.kind,
        field: update.field,
        oldValue: update.kind === "workspace" ? workspaceWord(update.old_value) : update.old_value,
        newValue: update.kind === "workspace" ? workspaceWord(update.new_value) : update.new_value,
        taskId: update.task_id ? localChildId(update.task_id) : undefined,
        message: update.message ?? undefined,
        notify: update.notify,
        seenAt: update.seen_at ?? undefined,
        actor: update.actor ?? undefined,
        seenBy: update.seen_by ?? undefined,
      })),
  };
}

export async function getJobs(): Promise<Job[]> {
  const [jobsResult, tasksResult, itemsResult, updatesResult, partsResult, filesResult] = await Promise.all([
    supabase.from("jobs").select("*"),
    supabase.from("job_tasks").select("*"),
    supabase.from("required_items").select("*"),
    supabase.from("job_updates").select("*"),
    supabase.from("part_orders").select("*"),
    supabase.from("job_files").select("*"),
  ]);
  throwIfError(jobsResult.error);
  throwIfError(tasksResult.error);
  throwIfError(itemsResult.error);
  throwIfError(updatesResult.error);
  // Before the part-orders migration is run the app keeps working, just without parts.
  if (!isMissingTable(partsResult.error)) throwIfError(partsResult.error);
  const partRows = partsResult.error ? [] : ((partsResult.data ?? []) as PartOrderRow[]);
  if (!isMissingTable(filesResult.error)) throwIfError(filesResult.error);
  const fileRows = filesResult.error ? [] : ((filesResult.data ?? []) as JobFileRow[]);

  return (jobsResult.data as JobRow[])
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((job) =>
      mapJob(
        job,
        (tasksResult.data ?? []) as TaskRow[],
        (itemsResult.data ?? []) as ItemRow[],
        (updatesResult.data ?? []) as UpdateRow[],
        partRows,
        fileRows,
      ),
    );
}

function mapReport(
  report: ReportRow,
  problems: ReportProblemRow[],
  materials: ReportMaterialRow[],
  photos: ReportPhotoRow[],
  photoUrls: Map<string, string>,
): JobReport {
  return {
    id: report.id,
    jobId: report.job_id,
    technicianId: report.technician_id,
    part: report.part ?? 1,
    notes: report.notes,
    nothingToReport: report.nothing_to_report,
    problems: problems
      .filter((problem) => problem.report_id === report.id)
      .map((problem) => ({ tag: problem.tag, note: problem.note ?? undefined })),
    materials: materials
      .filter((material) => material.report_id === report.id)
      .sort((a, b) => a.position - b.position)
      .map((material) => ({
        name: material.name,
        used: material.used,
        isExtra: material.is_extra,
      })),
    photos: photos
      .filter((photo) => photo.report_id === report.id)
      .map((photo) => ({
        id: photo.id,
        storagePath: photo.storage_path,
        url: photoUrls.get(photo.id) ?? "",
        createdAt: photo.created_at,
      })),
    followUpNeeded: report.follow_up_needed,
    followUpText: report.follow_up_text ?? undefined,
    followUpDays: report.follow_up_days ?? undefined,
    followUpNeeds: report.follow_up_needs ?? undefined,
    startedAt: report.started_at ?? undefined,
    endedAt: report.ended_at ?? undefined,
    status: report.status,
    submittedAt: report.submitted_at ?? undefined,
    reviewedAt: report.reviewed_at ?? undefined,
    createdAt: report.created_at,
    updatedAt: report.updated_at,
  };
}

export async function getReports(): Promise<JobReport[]> {
  const [reportsResult, problemsResult, materialsResult, photosResult] = await Promise.all([
    supabase.from("reports").select("*"),
    supabase.from("report_problems").select("*"),
    supabase.from("report_materials").select("*"),
    supabase.from("report_photos").select("*").order("created_at"),
  ]);
  throwIfError(reportsResult.error);
  throwIfError(problemsResult.error);
  throwIfError(materialsResult.error);
  throwIfError(photosResult.error);
  const photoRows = (photosResult.data ?? []) as ReportPhotoRow[];
  const photoUrls = new Map<string, string>();
  await Promise.all(
    photoRows.map(async (photo) => {
      const { data, error } = await supabase.storage.from(REPORT_PHOTO_BUCKET).createSignedUrl(photo.storage_path, 3600);
      throwIfError(error);
      if (!data?.signedUrl) throw new Error(`Photo ${photo.id} did not return a signed URL.`);
      photoUrls.set(photo.id, data.signedUrl);
    }),
  );
  return Promise.all(
    ((reportsResult.data ?? []) as ReportRow[]).map((report) =>
      mapReport(
        report,
        (problemsResult.data ?? []) as ReportProblemRow[],
        (materialsResult.data ?? []) as ReportMaterialRow[],
        photoRows,
        photoUrls,
      ),
    ),
  );
}

/** Each technician's latest report part per job (the one that counts for "is their part done"). */
export function latestReports(reports: JobReport[]): JobReport[] {
  const latest = new Map<string, JobReport>();
  for (const report of reports) {
    const key = `${report.jobId}|${report.technicianId}`;
    const current = latest.get(key);
    if (!current || report.part > current.part) latest.set(key, report);
  }
  return [...latest.values()];
}

/** A technician's own report on a job: their latest part (each technician on a team writes their own). */
export async function getReportForJob(jobId: string, technicianId: string): Promise<JobReport | undefined> {
  return latestReports((await getReports()).filter((report) => report.jobId === jobId && report.technicianId === technicianId))[0];
}

/**
 * The same technician comes back for extra work: their report is handed in, so they get the
 * next part to write. Nothing happens when they have no report yet or are still writing one.
 */
export async function startNextReportPart(jobId: string, technicianId: string): Promise<void> {
  const latest = await getReportForJob(jobId, technicianId);
  if (!latest || latest.status === "draft") return;
  const { error } = await supabase.from("reports").insert({
    job_id: jobId,
    technician_id: technicianId,
    part: latest.part + 1,
    notes: "",
    status: "draft",
  });
  if (isMissingColumn(error, "part")) {
    throw new Error("A second report for the same technician is not set up yet. Run the report-parts migration.");
  }
  throwIfError(error);
}

/** Extra work on a job that was already marked done: it is open again. */
export async function reopenJob(jobId: string): Promise<void> {
  let { error } = await supabase
    .from("jobs")
    .update({ status: "ready", completed_by: null, completed_at: null })
    .eq("id", jobId)
    .eq("status", "done");
  if (isMissingColumn(error, "completed_by") || isMissingColumn(error, "completed_at")) {
    ({ error } = await supabase.from("jobs").update({ status: "ready" }).eq("id", jobId).eq("status", "done"));
  }
  throwIfError(error);
}

/**
 * The reports of a whole team as one status, for cards and the progress bar:
 * something to review first, then drafts, then reviewed when all are reviewed.
 */
export function teamReportStatus(reports: JobReport[]): ReportStatus | undefined {
  if (reports.some((report) => report.status === "submitted")) return "submitted";
  if (reports.some((report) => report.status === "draft")) return "draft";
  return reports.length ? "reviewed" : undefined;
}

function reportRows(input: ReportDraftInput, reportId: string) {
  return {
    problems: input.problems
      .filter((problem) => problem.tag.trim())
      .map((problem) => ({
        report_id: reportId,
        tag: problem.tag.trim(),
        note: problem.note?.trim() || null,
      })),
    materials: input.materials
      .filter((material) => material.name.trim())
      .map((material, position) => ({
        report_id: reportId,
        name: material.name.trim(),
        used: material.used,
        is_extra: material.isExtra,
        position: position + 1,
      })),
  };
}

export async function saveReportDraft(input: ReportDraftInput): Promise<JobReport> {
  const existing = await getReportForJob(input.jobId, input.technicianId);
  if (existing && existing.status !== "draft") {
    throw new Error("This report has already been submitted and is read-only.");
  }
  const fields: Record<string, unknown> = {
    job_id: input.jobId,
    technician_id: input.technicianId,
    notes: input.notes,
    nothing_to_report: input.nothingToReport,
    follow_up_needed: input.followUpNeeded,
    follow_up_text: input.followUpText?.trim() || null,
    follow_up_days: input.followUpNeeded ? (input.followUpDays ?? null) : null,
    follow_up_needs: input.followUpNeeded ? input.followUpNeeds?.trim() || null : null,
    started_at: input.startedAt || null,
    ended_at: input.endedAt || null,
    status: "draft",
  };
  // Update this technician's own report, or start one.
  const write = (values: Record<string, unknown>) =>
    existing
      ? supabase.from("reports").update(values).eq("id", existing.id).select("*").single()
      : supabase.from("reports").insert(values).select("*").single();
  let { data: reportRow, error: reportError } = await write(fields);
  // Before the extra-work-details migration: save without those two.
  if (isMissingColumn(reportError, "follow_up_days") || isMissingColumn(reportError, "follow_up_needs")) {
    const { follow_up_days: _days, follow_up_needs: _needs, ...rest } = fields;
    ({ data: reportRow, error: reportError } = await write(rest));
  }
  if (reportError && (reportError as { code?: string }).code === UNIQUE_VIOLATION) {
    throw new Error("A teammate already started the report for this job. Run the job-crew migration so everyone can write their own.");
  }
  throwIfError(reportError);
  if (!reportRow) throw new Error("The report draft was not returned by Supabase.");
  const rows = reportRows(input, (reportRow as ReportRow).id);
  throwIfError(
    (
      await supabase
        .from("report_problems")
        .delete()
        .eq("report_id", (reportRow as ReportRow).id)
    ).error,
  );
  throwIfError(
    (
      await supabase
        .from("report_materials")
        .delete()
        .eq("report_id", (reportRow as ReportRow).id)
    ).error,
  );
  if (rows.problems.length) throwIfError((await supabase.from("report_problems").insert(rows.problems)).error);
  if (rows.materials.length) throwIfError((await supabase.from("report_materials").insert(rows.materials)).error);
  const saved = await getReportForJob(input.jobId, input.technicianId);
  if (!saved) throw new Error("The report draft was saved but could not be loaded.");
  return saved;
}

/** Marks the whole job done (by the technician who finishes last). */
export async function completeJob(jobId: string, technicianId: string, at = new Date().toISOString()): Promise<void> {
  let { error } = await supabase.from("jobs").update({ status: "done", completed_by: technicianId, completed_at: at }).eq("id", jobId);
  if (isMissingColumn(error, "completed_by") || isMissingColumn(error, "completed_at")) {
    ({ error } = await supabase.from("jobs").update({ status: "done" }).eq("id", jobId));
  }
  throwIfError(error);
}

/**
 * Submits the technician's own report: their part is done. With `completeJob` the whole job is
 * marked done as well (the last technician to finish does this).
 */
export async function submitReport(input: ReportDraftInput, completeWholeJob = true): Promise<JobReport> {
  if (!reportSubmissionReady(input)) {
    throw new Error("Add a report note or select Nothing to report before submitting.");
  }
  const draft = await saveReportDraft(input);
  const submittedAt = new Date().toISOString();
  const { error: reportError } = await supabase
    .from("reports")
    .update({ status: "submitted", submitted_at: submittedAt })
    .eq("id", draft.id);
  throwIfError(reportError);
  if (completeWholeJob) await completeJob(input.jobId, input.technicianId, submittedAt);
  const submitted = await getReportForJob(input.jobId, input.technicianId);
  if (!submitted) throw new Error("The report was submitted but could not be loaded.");
  return submitted;
}

export async function markReportReviewed(reportId: string): Promise<void> {
  const { data, error } = await supabase
    .from("reports")
    .update({ status: "reviewed", reviewed_at: new Date().toISOString() })
    .eq("id", reportId)
    .eq("status", "submitted")
    .select("id")
    .maybeSingle();
  throwIfError(error);
  if (!data) throw new Error("Only a submitted report can be marked as reviewed.");
}

async function resizeReportPhoto(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("Only image files can be added to a report.");
  const sourceUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("The selected image could not be read."));
      element.src = sourceUrl;
    });
    const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("The browser could not prepare the selected image.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The selected image could not be resized."))), "image/jpeg", 0.82);
    });
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
}

export async function uploadReportPhoto(reportId: string, file: File): Promise<ReportPhoto> {
  const { data: report, error: reportError } = await supabase.from("reports").select("status").eq("id", reportId).single();
  throwIfError(reportError);
  if (report?.status !== "draft") throw new Error("Photos can only be added to a draft report.");

  const { count, error: countError } = await supabase
    .from("report_photos")
    .select("id", { count: "exact", head: true })
    .eq("report_id", reportId);
  throwIfError(countError);
  if ((count ?? 0) >= 5) throw new Error("A report can contain at most five photos.");

  const resized = await resizeReportPhoto(file);
  const storagePath = `${reportId}/${createPhotoStorageId()}.jpg`;
  const { error: uploadError } = await supabase.storage
    .from(REPORT_PHOTO_BUCKET)
    .upload(storagePath, resized, { contentType: "image/jpeg", upsert: false });
  throwIfError(uploadError);

  const { data: photoRow, error: photoError } = await supabase
    .from("report_photos")
    .insert({
      report_id: reportId,
      storage_path: storagePath,
      content_type: "image/jpeg",
      size_bytes: resized.size,
    })
    .select("*")
    .single();
  if (photoError) {
    const cleanup = await supabase.storage.from(REPORT_PHOTO_BUCKET).remove([storagePath]);
    if (cleanup.error) {
      throw new Error(`${photoError.message} Photo cleanup also failed: ${cleanup.error.message}`);
    }
    throw new Error(photoError.message);
  }
  const { data: signed, error: signedError } = await supabase.storage.from(REPORT_PHOTO_BUCKET).createSignedUrl(storagePath, 3600);
  throwIfError(signedError);
  if (!signed?.signedUrl) throw new Error("The uploaded photo did not return a signed URL.");
  const saved = photoRow as ReportPhotoRow;
  return {
    id: saved.id,
    storagePath: saved.storage_path,
    url: signed.signedUrl,
    createdAt: saved.created_at,
  };
}

export async function deleteReportPhoto(photoId: string): Promise<void> {
  const { data: photo, error: photoError } = await supabase.from("report_photos").select("storage_path").eq("id", photoId).single();
  throwIfError(photoError);
  if (!photo) throw new Error("The report photo could not be found.");
  const storagePath = (photo as { storage_path: string }).storage_path;
  throwIfError((await supabase.storage.from(REPORT_PHOTO_BUCKET).remove([storagePath])).error);
  throwIfError((await supabase.from("report_photos").delete().eq("id", photoId)).error);
}

/** Empties a Storage bucket (files at the top level and one folder deep). */
async function removeAllObjects(bucket: string): Promise<void> {
  const { data: entries, error: listError } = await supabase.storage.from(bucket).list("", { limit: 1000 });
  if (listError && /bucket not found/i.test(listError.message)) return; // migration not run yet
  throwIfError(listError);

  const paths: string[] = [];
  for (const entry of entries ?? []) {
    if (entry.id) {
      paths.push(entry.name);
      continue;
    }

    const { data: nestedEntries, error: nestedListError } = await supabase.storage.from(bucket).list(entry.name, { limit: 1000 });
    throwIfError(nestedListError);
    for (const nestedEntry of nestedEntries ?? []) {
      if (nestedEntry.id) paths.push(`${entry.name}/${nestedEntry.name}`);
    }
  }

  if (paths.length > 0) {
    throwIfError((await supabase.storage.from(bucket).remove(paths)).error);
  }
}

export function nextJobId(jobs: Job[]): string {
  const max = jobs.reduce((largest, job) => {
    const number = Number.parseInt(job.id.replace(/\D/g, ""), 10);
    return Number.isFinite(number) ? Math.max(largest, number) : largest;
  }, 0);
  return `J-${max + 1}`;
}

/** Lowercase letters and digits only, so "J26-0042", "j26 0042" and "J260042" compare equal. */
function compact(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * True when the job matches a search on job number, project, customer or address.
 * "J26-0042", "j26 42", "26-42", "0042" and "42" all find the 42nd job of 2026.
 */
export function matchesJobSearch(job: Job, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (/^\d+$/.test(q)) {
    // A bare number is the job's place in its year ("42" or "0042"), or a legacy id ("2481").
    if (job.number?.sequence === Number(q)) return true;
    if (compact(job.id).endsWith(q)) return true;
  } else {
    // Year and number written separately: "26-42", "J26 0042", "j26/42".
    const parts = q.match(/^j?\s*(\d{2})\s*[-/\s]\s*(\d+)$/);
    if (parts && job.number && job.number.year % 100 === Number(parts[1]) && job.number.sequence === Number(parts[2])) {
      return true;
    }
    // A full or partly typed code: "J260042", "J26-00".
    const typed = compact(q);
    if (/^j\d/.test(typed) && compact(jobCode(job)).startsWith(typed)) return true;
    if (typed === compact(job.id)) return true;
    // A part order number: "J26-0042-P1".
    if (/^j\d+p\d+$/.test(typed)) {
      return (job.parts ?? []).some((order) => compact(partOrderCode(job, order)) === typed);
    }
  }
  return [job.project, job.customer, job.address, ...(job.parts ?? []).map((o) => o.part)].some((value) => value.toLowerCase().includes(q));
}

const UNIQUE_VIOLATION = "23505";
const WORK_CATEGORY_MIGRATION_ERROR =
  "Work categories are not set up in the database yet. Run the job-work-categories migration.";

export type NewJobInput = {
  project: string;
  customer: string;
  address: string;
  schedule: ScheduleDraft;
  jobType: string;
  jobCategory: JobCategory;
  /** Everyone on the job, lead first. At least one. */
  technicianIds: string[];
  tasks: string[];
  items: { label: string; kind: ItemKind }[];
  /** "free" when the supervisor already confirmed it (e.g. by phone); new jobs start "unconfirmed". */
  workspace: WorkspaceState;
  siteContactName: string;
  siteContactPhone: string;
};

export type ReadyCheckStatus = "unknown" | "available" | "missing";

export type ReadyCheckSummary = {
  totalItems: number;
  checkedItems: number;
  missingItems: number;
  /** New document versions the technician has not confirmed yet. */
  unconfirmedDocuments: number;
  ready: boolean;
};

export function readyCheckSummary(job: Job): ReadyCheckSummary {
  const missingItems = job.items.filter((item) => item.locationStatus === "missing").length;
  const checkedItems = job.items.filter((item) => item.checked && item.locationStatus === "available").length;
  const documentsToConfirm = unconfirmedDocuments(job).length;
  return {
    totalItems: job.items.length,
    checkedItems,
    missingItems,
    unconfirmedDocuments: documentsToConfirm,
    ready: workspaceState(job) === "free" && missingItems === 0 && checkedItems === job.items.length && documentsToConfirm === 0,
  };
}

export type JobChanges = {
  project?: string;
  customer?: string;
  address?: string;
  schedule?: ScheduleDraft;
  jobType?: string;
  jobCategory?: JobCategory;
  workspace?: WorkspaceState;
  siteContactName?: string;
  siteContactPhone?: string;
  tasks?: string[];
  items?: { label: string; kind: ItemKind }[];
};

const FIELD_LABELS = {
  project: "Project",
  customer: "Customer",
  address: "Address",
  jobType: "Job type",
  jobCategory: "Work category",
} as const;

function yn(value: boolean): string {
  return value ? "Available" : "Not available";
}

/** Columns for a workspace change; workspace_available follows so older app versions agree. */
function workspaceColumns(state: WorkspaceState, by: string | null, at: string, note?: string | null) {
  return {
    workspace_state: state,
    workspace_by: state === "unconfirmed" ? null : by,
    workspace_at: state === "unconfirmed" ? null : at,
    workspace_note: note?.trim() || null,
    workspace_available: state === "free",
  };
}

export async function createJob(input: NewJobInput, at = new Date().toISOString()): Promise<Job> {
  const schedule = scheduleFromDraft(input.schedule);
  // The database hands out the internal id (J-2492…) and the readable job
  // number (J26-0005…), so two devices can never create the same one.
  const crew = [...new Set(input.technicianIds)];
  if (crew.length === 0) throw new Error("Choose at least one technician.");
  const base = {
    technician_id: crew[0],
    project: input.project,
    customer: input.customer,
    address: input.address,
    timeslot: formatScheduleAbsolute(schedule),
    scheduled_start: schedule.start,
    scheduled_end: schedule.end,
    job_type: input.jobType,
    job_category: input.jobCategory,
    status: "not-started",
    created_at: at,
    updated_at: at,
  };
  const confirmation = {
    ...workspaceColumns(input.workspace, "supervisor", at),
    site_contact_name: input.siteContactName.trim() || null,
    site_contact_phone: input.siteContactPhone.trim() || null,
  };
  let inserted = await supabase
    .from("jobs")
    .insert({ ...base, ...confirmation, technician_ids: crew })
    .select("id")
    .single();
  if (isMissingColumn(inserted.error, "technician_ids")) {
    // Before the crew migration: only the lead is stored.
    inserted = await supabase
      .from("jobs")
      .insert({ ...base, ...confirmation })
      .select("id")
      .single();
  }
  if (isMissingColumn(inserted.error, "workspace_state") || isMissingColumn(inserted.error, "site_contact_name")) {
    // Before the workspace-confirmation migration: only the old yes/no.
    inserted = await supabase
      .from("jobs")
      .insert({ ...base, workspace_available: input.workspace === "free" })
      .select("id")
      .single();
  }
  const { data: createdRow, error: jobError } = inserted;
  if (isMissingColumn(jobError, "job_category")) throw new Error(WORK_CATEGORY_MIGRATION_ERROR);
  throwIfError(jobError);
  const id = (createdRow as { id: string } | null)?.id;
  if (!id) throw new Error("Supabase created the job but did not return its unique ID.");

  const tasks = input.tasks.filter(Boolean).map((label, position) => ({
    id: `${id}-t${position + 1}`,
    job_id: id,
    label,
    position: position + 1,
  }));
  const items = input.items
    .filter((item) => item.label)
    .map((item, position) => ({
      id: `${id}-i${position + 1}`,
      job_id: id,
      label: item.label,
      kind: item.kind,
      checked: false,
      location_status: null,
      position: position + 1,
    }));
  if (tasks.length) throwIfError((await supabase.from("job_tasks").insert(tasks)).error);
  if (items.length) throwIfError((await supabase.from("required_items").insert(items)).error);
  throwIfError(
    (
      await insertUpdates({
        id: `${id}-u1`,
        job_id: id,
        kind: "created",
        actor: "supervisor",
        field: "Job",
        old_value: "",
        new_value: input.project,
        notify: true,
        created_at: at,
      })
    ).error,
  );

  const created = (await getJobs()).find((job) => job.id === id);
  if (!created) throw new Error("Supabase created the job but it could not be loaded.");
  return created;
}

export async function editJob(
  id: string,
  changes: JobChanges,
  opts: { message?: string; notify: boolean },
  at = new Date().toISOString(),
): Promise<void> {
  const job = (await getJobs()).find((candidate) => candidate.id === id);
  if (!job) throw new Error(`Job ${id} was not found.`);
  const entries: Array<Record<string, unknown>> = [];
  const updates = {
    kind: "edited" as const,
    actor: "supervisor",
    message: opts.message?.trim() || null,
    notify: opts.notify,
    job_id: id,
    created_at: at,
  };
  const jobChanges: Record<string, unknown> = {};

  if (changes.schedule) {
    const next = scheduleFromDraft(changes.schedule);
    if (next.start !== job.schedule?.start || next.end !== job.schedule?.end) {
      entries.push({
        ...updates,
        id: `${id}-u-${Date.now()}-${entries.length}`,
        field: "Planned time",
        old_value: job.schedule ? formatScheduleAbsolute(job.schedule) : job.timeslot,
        new_value: formatScheduleAbsolute(next),
      });
      jobChanges.scheduled_start = next.start;
      jobChanges.scheduled_end = next.end;
      jobChanges.timeslot = formatScheduleAbsolute(next);
    }
  }
  for (const key of ["project", "customer", "address", "jobType", "jobCategory"] as const) {
    const value = changes[key];
    if (value !== undefined && value !== job[key]) {
      entries.push({
        ...updates,
        id: `${id}-u-${Date.now()}-${entries.length}`,
        field: FIELD_LABELS[key],
        old_value: job[key],
        new_value: value,
      });
      const column = key === "jobType" ? "job_type" : key === "jobCategory" ? "job_category" : key;
      jobChanges[column] = value;
    }
  }
  const oldState = workspaceState(job);
  let nextState = changes.workspace ?? oldState;
  // A confirmation is for the planned time. Moving the job asks the site again,
  // unless the supervisor sets a different workspace state in the same edit.
  const resetByMove =
    job.workspace !== undefined && "scheduled_start" in jobChanges && nextState === oldState && oldState !== "unconfirmed";
  if (resetByMove) nextState = "unconfirmed";
  if (nextState !== oldState) {
    if (job.workspace !== undefined) {
      Object.assign(jobChanges, workspaceColumns(nextState, "supervisor", at));
      entries.push({
        ...updates,
        id: `${id}-u-${Date.now()}-${entries.length}`,
        kind: "workspace",
        field: "Workspace",
        old_value: WORKSPACE_STATE_LABELS[oldState],
        new_value: WORKSPACE_STATE_LABELS[nextState],
        message: resetByMove ? "Planned time changed: ask the site again." : updates.message,
        // The planned-time change is already the notice; no second banner for the reset.
        notify: resetByMove ? false : updates.notify,
      });
    } else {
      entries.push({
        ...updates,
        id: `${id}-u-${Date.now()}-${entries.length}`,
        field: "Workspace",
        old_value: yn(job.workspaceAvailable),
        new_value: yn(nextState === "free"),
      });
      jobChanges.workspace_available = nextState === "free";
    }
  }
  if (job.siteContact !== undefined) {
    const name = changes.siteContactName?.trim();
    const phone = changes.siteContactPhone?.trim();
    if (name !== undefined && name !== (job.siteContact.name ?? "")) jobChanges.site_contact_name = name || null;
    if (phone !== undefined && phone !== (job.siteContact.phone ?? "")) jobChanges.site_contact_phone = phone || null;
  }
  if (changes.tasks) {
    const nextTasks = changes.tasks.filter(Boolean);
    if (job.tasks.map((task) => task.label).join("; ") !== nextTasks.join("; ")) {
      await replaceTasks(id, nextTasks);
      const count = Math.max(job.tasks.length, nextTasks.length);
      for (let i = 0; i < count; i += 1) {
        const oldTask = job.tasks[i];
        const newLabel = nextTasks[i];
        if (oldTask?.label !== newLabel) {
          entries.push({
            ...updates,
            id: `${id}-u-${Date.now()}-${entries.length}`,
            field: "Task",
            old_value: oldTask?.label ?? "",
            new_value: newLabel ?? "Removed",
            task_id: newLabel ? `${id}-t${i + 1}` : null,
          });
        }
      }
    }
  }
  if (changes.items) {
    const nextItems = changes.items.filter((item) => item.label);
    const oldLabels = job.items.map((item) => `${item.label} (${item.kind})`).join("; ");
    const newLabels = nextItems.map((item) => `${item.label} (${item.kind})`).join("; ");
    if (oldLabels !== newLabels) {
      await replaceItems(id, nextItems);
      entries.push({
        ...updates,
        id: `${id}-u-${Date.now()}-${entries.length}`,
        field: "Required items",
        old_value: oldLabels,
        new_value: newLabels,
      });
    }
  }
  if (Object.keys(jobChanges).length) {
    const { error } = await supabase.from("jobs").update(jobChanges).eq("id", id);
    if (isMissingColumn(error, "job_category")) throw new Error(WORK_CATEGORY_MIGRATION_ERROR);
    throwIfError(error);
  }
  if (entries.length) throwIfError((await insertUpdates(entries)).error);
}

async function replaceTasks(jobId: string, labels: string[]): Promise<void> {
  const existingResult = await supabase.from("job_tasks").select("id, position, label").eq("job_id", jobId).order("position");
  throwIfError(existingResult.error);
  const existing = (existingResult.data ?? []) as Array<{
    id: string;
    position: number;
    label: string;
  }>;

  for (let position = 0; position < labels.length; position += 1) {
    const task = existing[position];
    if (task) {
      throwIfError(
        (
          await supabase
            .from("job_tasks")
            .update({ label: labels[position], position: position + 1 })
            .eq("id", task.id)
        ).error,
      );
      // A task that now says something else is not done any more.
      if (task.label !== labels[position]) {
        const { error } = await supabase.from("job_tasks").update({ done_at: null, done_by: null }).eq("id", task.id);
        if (!isMissingColumn(error, "done_at")) throwIfError(error);
      }
    } else {
      throwIfError(
        (
          await supabase.from("job_tasks").insert({
            id: `${jobId}-t${position + 1}`,
            job_id: jobId,
            label: labels[position],
            position: position + 1,
          })
        ).error,
      );
    }
  }

  for (const task of existing.slice(labels.length)) {
    throwIfError((await supabase.from("job_tasks").delete().eq("id", task.id)).error);
  }
}

async function replaceItems(jobId: string, items: { label: string; kind: ItemKind }[]): Promise<void> {
  throwIfError((await supabase.from("required_items").delete().eq("job_id", jobId)).error);
  if (items.length)
    throwIfError(
      (
        await supabase.from("required_items").insert(
          items.map((item, position) => ({
            id: `${jobId}-i${position + 1}`,
            job_id: jobId,
            label: item.label,
            kind: item.kind,
            checked: false,
            location_status: null,
            position: position + 1,
          })),
        )
      ).error,
    );
}

/** Change who is on the job (lead first). Recorded in the history like other changes. */
export async function reassignJob(
  id: string,
  technicianIds: string[],
  opts: { message?: string; notify: boolean },
  at = new Date().toISOString(),
): Promise<void> {
  const crew = [...new Set(technicianIds)];
  if (crew.length === 0) throw new Error("Choose at least one technician.");
  const job = (await getJobs()).find((candidate) => candidate.id === id);
  if (!job || job.technicianIds.join(",") === crew.join(",")) return;
  let { error } = await supabase.from("jobs").update({ technician_ids: crew, technician_id: crew[0] }).eq("id", id);
  if (isMissingColumn(error, "technician_ids")) {
    if (crew.length > 1) {
      throw new Error("Several technicians per job are not set up in the database yet. Run the job-crew migration.");
    }
    ({ error } = await supabase.from("jobs").update({ technician_id: crew[0] }).eq("id", id));
  }
  throwIfError(error);
  const names = (ids: string[]) => ids.map(technicianName).join(", ");
  throwIfError(
    (
      await insertUpdates({
        id: `${id}-u-${Date.now()}`,
        job_id: id,
        kind: "reassigned",
        actor: "supervisor",
        field: crew.length > 1 || job.technicianIds.length > 1 ? "Assigned technicians" : "Assigned technician",
        old_value: names(job.technicianIds),
        new_value: names(crew),
        message: opts.message?.trim() || null,
        notify: opts.notify,
        created_at: at,
      })
    ).error,
  );
}

/** Supervisor removes a job: it stays visible to the technician, marked cancelled with the reason. */
export async function cancelJob(id: string, reason: CancelReason, note: string | undefined, at = new Date().toISOString()): Promise<void> {
  const cancelNote = note?.trim() || null;
  throwIfError(
    (await supabase.from("jobs").update({ cancel_reason: reason, cancel_note: cancelNote, cancelled_at: at }).eq("id", id)).error,
  );
  throwIfError(
    (
      await insertUpdates({
        id: `${id}-u-${Date.now()}`,
        job_id: id,
        kind: "cancelled",
        actor: "supervisor",
        field: "Job",
        old_value: "",
        new_value: CANCEL_REASON_LABELS[reason],
        message: cancelNote,
        // The red cancelled highlight is the notice; no yellow "updated" banner on top.
        notify: false,
        created_at: at,
      })
    ).error,
  );
}

export async function markJobUpdatesSeen(id: string, technicianId?: string, at = new Date().toISOString()): Promise<void> {
  const mark = (fields: Record<string, unknown>) =>
    supabase.from("job_updates").update(fields).eq("job_id", id).eq("notify", true).is("seen_at", null);
  let { error } = await mark(technicianId ? { seen_at: at, seen_by: technicianId } : { seen_at: at });
  if (isMissingColumn(error, "seen_by")) ({ error } = await mark({ seen_at: at }));
  throwIfError(error);
}

export async function updateRequiredItem(jobId: string, itemId: string, status: ReadyCheckStatus): Promise<void> {
  const databaseId = databaseChildId(jobId, itemId);
  throwIfError(
    (
      await supabase
        .from("required_items")
        .update({
          checked: status !== "unknown",
          location_status: status === "unknown" ? null : status,
        })
        .eq("id", databaseId)
        .eq("job_id", jobId)
    ).error,
  );
}

/**
 * Someone confirms the workspace: the technician on site, or the supervisor (e.g. after a call).
 * The technician gets a banner when someone else reports it not free, or free again after that.
 */
export async function setWorkspace(
  jobId: string,
  state: WorkspaceState,
  by: string,
  note?: string,
  at = new Date().toISOString(),
): Promise<void> {
  const job = (await getJobs()).find((candidate) => candidate.id === jobId);
  if (!job) throw new Error(`Job ${jobId} was not found.`);
  if (job.workspace === undefined) {
    // Before the workspace-confirmation migration: only the old yes/no, no history.
    throwIfError(
      (
        await supabase
          .from("jobs")
          .update({ workspace_available: state === "free" })
          .eq("id", jobId)
      ).error,
    );
    return;
  }
  const oldState = job.workspace.state;
  throwIfError(
    (
      await supabase
        .from("jobs")
        .update(workspaceColumns(state, by, at, note))
        .eq("id", jobId)
    ).error,
  );
  if (oldState === state && !note?.trim()) return;
  const byTechnician = isAssigned(job, by);
  throwIfError(
    (
      await insertUpdates({
        id: `${jobId}-ws-${Date.now()}`,
        job_id: jobId,
        kind: "workspace",
        actor: by,
        field: "Workspace",
        old_value: WORKSPACE_STATE_LABELS[oldState],
        new_value: WORKSPACE_STATE_LABELS[state],
        message: note?.trim() || null,
        notify: !byTechnician && (state === "not-free" || oldState === "not-free"),
        created_at: at,
      })
    ).error,
  );
}

/** What the site contact sees on the confirmation page. */
export type WorkspaceRequest = {
  project: string;
  customer: string;
  address: string;
  schedule?: { start: string; end: string } | undefined;
  workspace: {
    state: WorkspaceState;
    by?: string | undefined;
    at?: string | undefined;
    note?: string | undefined;
  };
  siteContactName?: string | undefined;
  cancelled: boolean;
};

type WorkspaceRequestRow = {
  project: string;
  customer: string;
  address: string;
  scheduled_start: string | null;
  scheduled_end: string | null;
  workspace_state: WorkspaceState;
  workspace_by: string | null;
  workspace_at: string | null;
  workspace_note: string | null;
  site_contact_name: string | null;
  cancelled: boolean;
};

/** Looks up a confirmation link. Undefined when the code is unknown. */
export async function getWorkspaceRequest(code: string): Promise<WorkspaceRequest | undefined> {
  const { data, error } = await supabase.rpc("workspace_request", { code });
  if (error && /workspace_request/.test(error.message) && /(find|exist)/i.test(error.message)) {
    throw new Error("Workspace confirmation is not set up in the database yet. Run the workspace-confirmation migration.");
  }
  throwIfError(error);
  const row = ((data ?? []) as WorkspaceRequestRow[])[0];
  if (!row) return undefined;
  return {
    project: row.project,
    customer: row.customer,
    address: row.address,
    schedule:
      row.scheduled_start && row.scheduled_end
        ? {
            start: new Date(row.scheduled_start).toISOString(),
            end: new Date(row.scheduled_end).toISOString(),
          }
        : undefined,
    workspace: {
      state: row.workspace_state,
      by: row.workspace_by ?? undefined,
      at: row.workspace_at ?? undefined,
      note: row.workspace_note ?? undefined,
    },
    siteContactName: row.site_contact_name ?? undefined,
    cancelled: row.cancelled,
  };
}

/** The site contact answers: free or not free, with an optional note. */
export async function answerWorkspaceRequest(code: string, free: boolean, note?: string): Promise<void> {
  const { error } = await supabase.rpc("answer_workspace_request", {
    code,
    free,
    note: note?.trim() || null,
  });
  throwIfError(error);
}

export async function markJobReady(id: string, technicianId?: string, at = new Date().toISOString()): Promise<void> {
  const job = (await getJobs()).find((candidate) => candidate.id === id);
  if (!job) throw new Error(`Job ${id} was not found.`);
  const summary = readyCheckSummary(job);
  if (!summary.ready) {
    throw new Error("Complete every item, confirm the workspace and any new document versions before marking ready.");
  }
  throwIfError((await supabase.from("jobs").update({ status: "ready" }).eq("id", id)).error);
  throwIfError(
    (
      await insertUpdates({
        id: `${id}-ready-${Date.now()}`,
        job_id: id,
        kind: "ready",
        actor: technicianId ?? null,
        field: "Ready check",
        old_value: job.status,
        new_value: "Ready",
        notify: false,
        created_at: at,
      })
    ).error,
  );
}

/** Technician taps "Start work" after a passed ready check; records when work began. */
export async function startJob(id: string, technicianId: string, at = new Date().toISOString()): Promise<void> {
  const { data, error } = await supabase
    .from("jobs")
    .update({ started_at: at })
    .eq("id", id)
    .eq("status", "ready")
    .is("started_at", null)
    .is("cancel_reason", null)
    .select("id")
    .maybeSingle();
  if (isMissingColumn(error, "started_at")) {
    throw new Error("Starting work is not set up in the database yet. Run the job-start migration.");
  }
  throwIfError(error);
  if (!data) throw new Error("Only a job that passed its ready check can be started.");
  throwIfError(
    (
      await insertUpdates({
        id: `${id}-start-${Date.now()}`,
        job_id: id,
        kind: "started",
        field: "Work",
        old_value: "Ready",
        new_value: "In progress",
        notify: false,
        actor: technicianId,
        created_at: at,
      })
    ).error,
  );
}

export type NewPartOrderInput = {
  part: string;
  quantity: number;
  note?: string | undefined;
  requestedBy: string; // technician id or "supervisor"
};

/** Next order number within a job: P1, P2, … */
export function nextPartOrderSeq(job: Pick<Job, "parts">): number {
  return (job.parts ?? []).reduce((max, order) => Math.max(max, order.seq), 0) + 1;
}

/** Order a part for a job. Returns the new order's per-job sequence number. */
export async function createPartOrder(jobId: string, input: NewPartOrderInput, at = new Date().toISOString()): Promise<number> {
  const part = input.part.trim();
  if (!part) throw new Error("Enter the part you need.");
  if (!Number.isInteger(input.quantity) || input.quantity < 1) {
    throw new Error("Quantity must be at least 1.");
  }
  // Like job numbers: claim the next number by inserting; retry if another device was quicker.
  for (let attempt = 0; ; attempt += 1) {
    const job = (await getJobs()).find((candidate) => candidate.id === jobId);
    if (!job) throw new Error(`Job ${jobId} was not found.`);
    if (job.cancellation) throw new Error("This job was cancelled, so parts can no longer be ordered.");
    const seq = nextPartOrderSeq(job);
    const { error } = await supabase.from("part_orders").insert({
      id: `${jobId}-p${seq}`,
      job_id: jobId,
      seq,
      part,
      quantity: input.quantity,
      note: input.note?.trim() || null,
      status: "requested",
      requested_by: input.requestedBy,
      created_at: at,
    });
    if (!error) return seq;
    if (isMissingTable(error)) {
      throw new Error("Parts ordering is not set up in the database yet. Run the part-orders migration.");
    }
    if (error.code !== UNIQUE_VIOLATION || attempt >= 4) throwIfError(error);
  }
}

/** Which status an order may move to next. */
export const PART_ORDER_NEXT: Record<PartOrderStatus, PartOrderStatus[]> = {
  requested: ["ordered", "cancelled"],
  ordered: ["delivered", "cancelled"],
  delivered: [],
  cancelled: [],
};

export async function setPartOrderStatus(orderId: string, status: PartOrderStatus, at = new Date().toISOString()): Promise<void> {
  const timestamp = {
    requested: {},
    ordered: { ordered_at: at },
    delivered: { delivered_at: at },
    cancelled: { cancelled_at: at },
  }[status];
  const allowedFrom = (Object.keys(PART_ORDER_NEXT) as PartOrderStatus[]).filter((from) => PART_ORDER_NEXT[from].includes(status));
  const { data, error } = await supabase
    .from("part_orders")
    .update({ status, ...timestamp })
    .eq("id", orderId)
    .in("status", allowedFrom)
    .select("id");
  throwIfError(error);
  if (!data?.length) throw new Error("This order was already updated on another device. Reload to see it.");
}

/**
 * The technician looked at a delivered part. Returns false when the database does not have the
 * column yet (part-delivery-seen migration), so the app can remember it on this device instead.
 */
export async function markDeliverySeen(orderId: string, at = new Date().toISOString()): Promise<boolean> {
  const { error } = await supabase.from("part_orders").update({ delivery_seen_at: at }).eq("id", orderId).is("delivery_seen_at", null);
  if (isMissingColumn(error, "delivery_seen_at")) return false;
  throwIfError(error);
  return true;
}

const JOB_FILES_BUCKET = "job-files";

/** "Failed to fetch" (Chrome), "Load failed" (Safari), "NetworkError…" (Firefox). */
function isNetworkError(error: { message: string }): boolean {
  return /failed to fetch|load failed|networkerror|network request failed/i.test(error.message);
}

/**
 * Random id for storage paths. crypto.randomUUID only exists on https pages, and
 * phones testing the app over plain http on the local network do not have it.
 */
// ---- Ticking off tasks during the job ----

/** Tick a task off (technicianId) or untick it (null). */
export async function setTaskDone(
  jobId: string,
  taskId: string,
  technicianId: string | null,
  at = new Date().toISOString(),
): Promise<void> {
  const { error } = await supabase
    .from("job_tasks")
    .update(technicianId ? { done_at: at, done_by: technicianId } : { done_at: null, done_by: null })
    .eq("id", databaseChildId(jobId, taskId))
    .eq("job_id", jobId);
  if (isMissingColumn(error, "done_at") || isMissingColumn(error, "done_by")) {
    throw new Error("Ticking off tasks is not set up in the database yet. Run the task-checkoff migration.");
  }
  throwIfError(error);
}

// ---- Problems reported during the job ----

/** A technician reports a problem while on the job. The supervisor sees it straight away. */
export async function reportProblem(
  jobId: string,
  technicianId: string,
  input: { tag: string; note?: string | undefined },
  at = new Date().toISOString(),
): Promise<void> {
  const tag = input.tag.trim();
  if (!tag) throw new Error("Choose what kind of problem it is.");
  const { error } = await insertUpdates({
    id: `${jobId}-problem-${Date.now()}`,
    job_id: jobId,
    kind: "problem",
    field: tag,
    old_value: "",
    new_value: input.note?.trim() ?? "",
    notify: false,
    actor: technicianId,
    created_at: at,
  });
  if (error && /job_updates_kind_check/.test(error.message)) {
    throw new Error("Reporting problems is not set up in the database yet. Run the problems-and-stock migration.");
  }
  throwIfError(error);
}

/** A technician asks for work that was not planned: new tasks, how long, and who is needed. */
export async function requestExtraWork(
  jobId: string,
  technicianId: string,
  input: { tasks: string[]; extraDays?: number | undefined; needs?: string | undefined },
  at = new Date().toISOString(),
): Promise<void> {
  const tasks = input.tasks.map((task) => task.trim()).filter(Boolean);
  if (tasks.length === 0) throw new Error("Write down what still has to be done.");
  const { error } = await insertUpdates({
    id: `${jobId}-extra-${Date.now()}`,
    job_id: jobId,
    kind: "extra-work",
    field: "Extra work",
    old_value: input.extraDays === undefined ? "" : String(input.extraDays),
    new_value: tasks.join("\n"),
    message: input.needs?.trim() || null,
    notify: false,
    actor: technicianId,
    created_at: at,
  });
  if (error && /job_updates_kind_check/.test(error.message)) {
    throw new Error("Asking for extra work is not set up in the database yet. Run the extra-work migration.");
  }
  throwIfError(error);
}

/** The supervisor planned the extra work (extended the job). */
export async function markExtraWorkPlanned(requestId: string, at = new Date().toISOString()): Promise<void> {
  const mark = (fields: Record<string, unknown>) =>
    supabase.from("job_updates").update(fields).eq("id", requestId).eq("kind", "extra-work").is("seen_at", null);
  let { error } = await mark({ seen_at: at, seen_by: "supervisor" });
  if (isMissingColumn(error, "seen_by")) ({ error } = await mark({ seen_at: at }));
  throwIfError(error);
}

/** The supervisor saw the problem. */
export async function markProblemSeen(problemId: string, at = new Date().toISOString()): Promise<void> {
  const mark = (fields: Record<string, unknown>) =>
    supabase.from("job_updates").update(fields).eq("id", problemId).eq("kind", "problem").is("seen_at", null);
  let { error } = await mark({ seen_at: at, seen_by: "supervisor" });
  if (isMissingColumn(error, "seen_by")) ({ error } = await mark({ seen_at: at }));
  throwIfError(error);
}

// ---- Warehouse stock ----

type InventoryRow = {
  id: string;
  name: string;
  kind: InventoryItem["kind"];
  location: string;
  quantity: number;
  updated_at: string;
};

const STOCK_NOT_SET_UP = "The warehouse stock is not set up in the database yet. Run the problems-and-stock migration.";

/** Everything in the warehouse. Empty before the migration is run. */
export async function getInventory(): Promise<InventoryItem[]> {
  const { data, error } = await supabase.from("inventory_items").select("*");
  if (isMissingTable(error)) return [];
  throwIfError(error);
  return ((data ?? []) as InventoryRow[])
    .map((row) => ({
      id: row.id,
      name: row.name,
      kind: row.kind,
      location: row.location,
      quantity: row.quantity,
      updatedAt: row.updated_at,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Supervisor: change how many there are and/or where they are kept. */
export async function updateStock(
  id: string,
  changes: { quantity?: number; location?: string },
  at = new Date().toISOString(),
): Promise<void> {
  const fields: Record<string, unknown> = { updated_at: at };
  if (changes.quantity !== undefined) {
    if (!Number.isInteger(changes.quantity) || changes.quantity < 0) throw new Error("The amount must be 0 or more.");
    fields.quantity = changes.quantity;
  }
  if (changes.location !== undefined) fields.location = changes.location.trim();
  const { error } = await supabase.from("inventory_items").update(fields).eq("id", id);
  if (isMissingTable(error)) throw new Error(STOCK_NOT_SET_UP);
  throwIfError(error);
}

export type NewStockInput = {
  name: string;
  kind: InventoryItem["kind"];
  location: string;
  quantity: number;
};

export async function addStockItem(input: NewStockInput, at = new Date().toISOString()): Promise<void> {
  const name = input.name.trim();
  if (!name) throw new Error("Give the item a name.");
  if (!Number.isInteger(input.quantity) || input.quantity < 0) throw new Error("The amount must be 0 or more.");
  const { error } = await supabase.from("inventory_items").insert({
    id: `stock-${randomId()}`,
    name,
    kind: input.kind,
    location: input.location.trim(),
    quantity: input.quantity,
    updated_at: at,
  });
  if (isMissingTable(error)) throw new Error(STOCK_NOT_SET_UP);
  throwIfError(error);
}

export function randomId(): string {
  const cryptoApi = globalThis.crypto as Crypto | undefined;
  if (typeof cryptoApi?.randomUUID === "function") return cryptoApi.randomUUID();
  if (typeof cryptoApi?.getRandomValues === "function") {
    const bytes = cryptoApi.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}
export const MAX_FILE_BYTES = 20 * 1024 * 1024;

/** Keeps letters, digits, dots, dashes and underscores so the name is a safe storage path. */
export function safeFileName(name: string): string {
  const cleaned = name
    .normalize("NFKD")
    .replace(/[^\w.-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|-+$/g, "");
  return cleaned.slice(-120) || "file";
}

/** "820 KB", "3.4 MB" */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * For a document: its name and type, and which current documents it replaces (a new version).
 * Leave out for photos.
 */
export type DocumentUpload = {
  title: string;
  type: DocumentType;
  replaces?: string[] | undefined; // ids of the documents this one replaces
  changeNote?: string | undefined;
};

/** Upload a document or photo to a job: first the bytes to Storage, then the row that lists it. */
export async function uploadJobFile(
  jobId: string,
  file: File,
  uploadedBy: string,
  kind: JobFile["kind"] = "file",
  document?: DocumentUpload,
): Promise<void> {
  if (document && !document.title.trim()) throw new Error("Give the document a name.");
  if (file.size > MAX_FILE_BYTES) {
    throw new Error(`"${file.name}" is ${formatFileSize(file.size)}. Files can be at most 20 MB.`);
  }
  const path = `${jobId}/${randomId()}-${safeFileName(file.name)}`;
  // Right after the phone's camera closes the connection can need a moment to come back.
  let upload = await supabase.storage.from(JOB_FILES_BUCKET).upload(path, file, {
    contentType: file.type || undefined,
    upsert: false,
  });
  for (let retry = 1; retry <= 2 && upload.error && isNetworkError(upload.error); retry += 1) {
    await new Promise((resolve) => setTimeout(resolve, 1500 * retry));
    upload = await supabase.storage.from(JOB_FILES_BUCKET).upload(path, file, {
      contentType: file.type || undefined,
      upsert: false,
    });
  }
  if (upload.error) {
    if (/bucket not found/i.test(upload.error.message)) {
      throw new Error("File uploads are not set up in the database yet. Run the job-files migration.");
    }
    throw new Error(upload.error.message);
  }
  const id = createPhotoStorageId();
  const row = {
    id,
    job_id: jobId,
    name: file.name,
    storage_path: path,
    size_bytes: file.size,
    content_type: file.type || null,
    uploaded_by: uploadedBy,
    // Only sent for photos, so plain file uploads keep working before the photos migration.
    ...(kind === "photo" ? { kind } : {}),
  };
  const documentColumns = document
    ? {
        title: document.title.trim(),
        doc_type: document.type,
        change_note: document.replaces?.length ? document.changeNote?.trim() || null : null,
      }
    : {};
  let { error } = await supabase.from("job_files").insert({ ...row, ...documentColumns });
  if (document && isMissingColumn(error, "doc_type")) {
    if (document.replaces?.length) {
      await supabase.storage.from(JOB_FILES_BUCKET).remove([path]);
      throw new Error("New versions are not set up in the database yet. Run the document-versions migration.");
    }
    // Before the document migration: keep the file, without name and type.
    ({ error } = await supabase.from("job_files").insert(row));
  }
  if (error) {
    // Do not leave an unlisted file behind in Storage.
    await supabase.storage.from(JOB_FILES_BUCKET).remove([path]);
    if (/'kind' column/i.test(error.message)) {
      throw new Error("Photo uploads are not set up in the database yet. Run the job-photos migration.");
    }
    throwIfError(error);
  }
  if (document?.replaces?.length) await replaceDocuments(jobId, id, document, uploadedBy);
}

/** Marks the older documents as replaced and tells the technician, unless they uploaded it themselves. */
async function replaceDocuments(jobId: string, newId: string, document: DocumentUpload, uploadedBy: string) {
  const at = new Date().toISOString();
  const replaces = document.replaces ?? [];
  const { data: older, error } = await supabase
    .from("job_files")
    .update({ replaced_by: newId, replaced_at: at })
    .in("id", replaces)
    .eq("job_id", jobId)
    .select("name, title");
  throwIfError(error);
  const crew = await jobCrew(jobId);
  const oldNames = ((older ?? []) as { name: string; title: string | null }[]).map((doc) => doc.title || doc.name);
  throwIfError(
    (
      await insertUpdates({
        id: `${jobId}-doc-${Date.now()}`,
        job_id: jobId,
        kind: "edited",
        actor: uploadedBy,
        field: `Document (${document.type.toLowerCase()})`,
        old_value: oldNames.join(", "),
        new_value: document.title.trim(),
        message: document.changeNote?.trim() || null,
        notify: !crew.includes(uploadedBy),
        created_at: at,
      })
    ).error,
  );
}

/** Everyone on a job, read fresh (also before the crew migration). */
async function jobCrew(jobId: string): Promise<string[]> {
  const { data } = await supabase.from("jobs").select("*").eq("id", jobId).maybeSingle();
  const row = data as Pick<JobRow, "technician_id" | "technician_ids"> | null;
  if (!row) return [];
  return row.technician_ids?.length ? row.technician_ids : [row.technician_id];
}

/** The technician confirms having the new version of a document (or takes it back with null). */
export async function confirmDocument(fileId: string, technicianId: string | null, at = new Date().toISOString()): Promise<void> {
  throwIfError(
    (
      await supabase
        .from("job_files")
        .update(technicianId ? { confirmed_at: at, confirmed_by: technicianId } : { confirmed_at: null, confirmed_by: null })
        .eq("id", fileId)
    ).error,
  );
}

/** Viewable links for many photos at once (valid for an hour), keyed by storage path. */
export async function jobPhotoUrls(paths: string[]): Promise<Record<string, string>> {
  if (paths.length === 0) return {};
  const { data, error } = await supabase.storage.from(JOB_FILES_BUCKET).createSignedUrls(paths, 60 * 60);
  throwIfError(error);
  const urls: Record<string, string> = {};
  for (const entry of data ?? []) {
    if (entry.path && entry.signedUrl) urls[entry.path] = entry.signedUrl;
  }
  return urls;
}

/** A short-lived link that downloads the file under its original name. */
/** Demo documents ship with the app instead of living in Storage, so a demo reset keeps them. */
function isDemoFile(storagePath: string): boolean {
  return storagePath.startsWith("demo/");
}

export async function jobFileDownloadUrl(file: Pick<JobFile, "storagePath" | "name">): Promise<string> {
  if (isDemoFile(file.storagePath)) return `/${file.storagePath}`;
  const { data, error } = await supabase.storage.from(JOB_FILES_BUCKET).createSignedUrl(file.storagePath, 60, { download: file.name });
  throwIfError(error);
  if (!data?.signedUrl) throw new Error("The download link could not be created.");
  return data.signedUrl;
}

export async function deleteJobFile(file: Pick<JobFile, "id" | "storagePath">): Promise<void> {
  throwIfError((await supabase.from("job_files").delete().eq("id", file.id)).error);
  if (isDemoFile(file.storagePath)) return;
  throwIfError((await supabase.storage.from(JOB_FILES_BUCKET).remove([file.storagePath])).error);
}

export async function resetDemoData(): Promise<void> {
  // Uploaded bytes live in Storage, which a database reset does not touch.
  await removeAllObjects(REPORT_PHOTO_BUCKET);
  await removeAllObjects(JOB_FILES_BUCKET);
  throwIfError((await supabase.rpc("reset_demo_data")).error);
}
