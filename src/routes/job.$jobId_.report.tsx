import { Link, createFileRoute, notFound } from "@tanstack/react-router";
import { ArrowLeft, CheckCircle2, Mic, Plus, Save, Send, Square, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppShell, headerBackClass } from "@/components/field/AppShell";
import { FieldButton } from "@/components/field/FieldButton";
import { PhotosPanel } from "@/components/field/PhotosPanel";
import { FieldLabel, TextArea, TextInput, fieldControlClass } from "@/components/field/inputs";
import { crewNames, isAssigned, jobCode, REPORT_PROBLEM_TAGS, technicianName, type Job } from "@/data/jobs";
import { formatClock } from "@/data/planning";
import { reportSubmissionReady, type JobReport, type ReportDraftInput } from "@/data/store";
import {
  DICTATION_LANGUAGES,
  appendDictation,
  saveDictationLanguage,
  savedDictationLanguage,
  useDictation,
  type DictationLanguage,
} from "@/lib/dictation";
import { cn } from "@/lib/utils";
import { useTechnician } from "@/state/technician";

type SaveState = "idle" | "saving" | "saved" | "error";

function jobStartTime(timeslot: string): string {
  return timeslot.match(/·\s*(\d{2}:\d{2})/)?.[1] ?? "";
}

function currentTime(): string {
  return new Date().toTimeString().slice(0, 5);
}

/** One report per job; whoever on the team starts it is stored as its writer. */
function draftForJob(job: Job, report: JobReport | undefined, me: string): ReportDraftInput {
  return {
    jobId: job.id,
    technicianId: report?.technicianId ?? me,
    notes: report?.notes ?? "",
    nothingToReport: report?.nothingToReport ?? false,
    problems: report?.problems ?? [],
    materials:
      report?.materials ??
      job.items
        .filter((item) => item.kind === "material")
        .map((item) => ({ name: item.label, used: false, isExtra: false })),
    followUpNeeded: report?.followUpNeeded ?? false,
    followUpText: report?.followUpText ?? "",
    startedAt:
      report?.startedAt ??
      (job.startedAt ? formatClock(new Date(job.startedAt)) : undefined) ??
      (job.schedule ? formatClock(new Date(job.schedule.start)) : jobStartTime(job.timeslot)),
    endedAt: report?.endedAt ?? currentTime(),
  };
}

export const Route = createFileRoute("/job/$jobId_/report")({
  head: () => ({
    meta: [
      { title: "Report — AdvantiQ" },
      { name: "description", content: "Complete the report for this job." },
      { property: "og:title", content: "Report — AdvantiQ" },
      { property: "og:description", content: "Complete the report for this job." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ReportScreen,
});

function ReportScreen() {
  const { jobId } = Route.useParams();
  const {
    technicianId,
    hydrated,
    getJob,
    getReport,
    jobReports,
    saveReportDraft,
    submitReport,
    deleteReportPhoto,
  } = useTechnician();
  const job = getJob(jobId);
  const report = getReport(jobId);
  // Team job: teammates who have not handed in their report yet.
  const teammates = (job?.technicianIds ?? []).filter((id) => id !== technicianId);
  const finished = new Set(
    jobReports(jobId)
      .filter((r) => r.status === "submitted" || r.status === "reviewed")
      .map((r) => r.technicianId),
  );
  const stillWorking = teammates.filter((id) => !finished.has(id));
  // Ticked by default for the last one to finish (and on a one-person job).
  const [completeWholeJob, setCompleteWholeJob] = useState<boolean | null>(null);
  const completesJob = completeWholeJob ?? stillWorking.length === 0;
  const [form, setForm] = useState<ReportDraftInput | null>(null);
  const [extraMaterial, setExtraMaterial] = useState("");
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [submitConfirm, setSubmitConfirm] = useState(false);
  const [submittedReport, setSubmittedReport] = useState<JobReport>();
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const saveVersion = useRef(0);
  const autosaveTimer = useRef<number | undefined>(undefined);
  // Only save once the technician changed something: opening the screen must not start a report.
  const edited = useRef(false);

  useEffect(() => {
    if (job && form === null && hydrated) setForm(draftForJob(job, report, technicianId));
  }, [form, hydrated, job, report]);

  const readOnly = submittedReport !== undefined || report?.status === "submitted" || report?.status === "reviewed";
  const canEdit = Boolean(job && isAssigned(job, technicianId)) && !job?.cancellation;
  const canSubmit = Boolean(form && reportSubmissionReady(form));
  const reportStatus = submittedReport?.status ?? report?.status;
  const photos = submittedReport?.photos ?? report?.photos ?? [];
  const dateLabel = useMemo(() => new Date().toLocaleDateString("en-GB"), []);

  async function saveDraft(nextForm = form) {
    if (!nextForm || readOnly) return;
    const version = saveVersion.current + 1;
    saveVersion.current = version;
    setSaveState("saving");
    try {
      await saveReportDraft(nextForm);
      if (version === saveVersion.current) setSaveState("saved");
    } catch {
      if (version === saveVersion.current) setSaveState("error");
    }
  }

  useEffect(() => {
    if (!form || readOnly || !canEdit || !edited.current) return;
    autosaveTimer.current = window.setTimeout(() => void saveDraft(form), 900);
    return () => {
      if (autosaveTimer.current !== undefined) window.clearTimeout(autosaveTimer.current);
    };
  }, [form, readOnly, canEdit]);

  if (!job && !hydrated) return <AppShell title="Loading report…" />;
  if (!job) throw notFound();

  if (!canEdit) {
    return (
      <AppShell title="Report" subtitle={job.project} backLink={<BackToJob jobId={job.id} label={jobCode(job)} />}>
        <section className="space-y-3 rounded-3xl border border-border bg-card shadow-card p-5 text-center">
          <h2 className="font-display text-xl">Report unavailable</h2>
          <p className="text-muted-foreground">Only the assigned technician can complete this report.</p>
        </section>
      </AppShell>
    );
  }

  if (!form) return <AppShell title="Loading report…" eyebrow={jobCode(job)} />;

  async function confirmSubmit() {
    if (!form) return;
    setSubmitConfirm(false);
    if (autosaveTimer.current !== undefined) window.clearTimeout(autosaveTimer.current);
    saveVersion.current += 1;
    setSaveState("saving");
    try {
      const submitted = await submitReport(form, completesJob);
      setSubmittedReport(submitted);
      setSaveState("saved");
    } catch {
      setSaveState("error");
    }
  }

  function updateForm(update: (current: ReportDraftInput) => ReportDraftInput) {
    edited.current = true;
    setForm((current) => (current ? update(current) : current));
    setSaveState("idle");
  }

  function toggleProblem(tag: string) {
    updateForm((current) => ({
      ...current,
      problems: current.problems.some((problem) => problem.tag === tag)
        ? current.problems.filter((problem) => problem.tag !== tag)
        : [...current.problems, { tag }],
    }));
  }

  function updateProblemNote(tag: string, note: string) {
    updateForm((current) => ({
      ...current,
      problems: current.problems.map((problem) => (problem.tag === tag ? { ...problem, note } : problem)),
    }));
  }

  function addExtraMaterial() {
    const name = extraMaterial.trim();
    if (!name) return;
    updateForm((current) => ({
      ...current,
      materials: [...current.materials, { name, used: false, isExtra: true }],
    }));
    setExtraMaterial("");
  }

  async function removePhoto(photoId: string) {
    setPhotoBusy(true);
    setPhotoError(null);
    try {
      await deleteReportPhoto(photoId);
    } catch (error) {
      setPhotoError(error instanceof Error ? error.message : "The photo could not be removed.");
    } finally {
      setPhotoBusy(false);
    }
  }

  return (
    <AppShell title="Report" subtitle={job.project} wide backLink={<BackToJob jobId={job.id} label={jobCode(job)} />}>
      {submittedReport && (
        <section className="flex items-center gap-3 rounded-2xl border border-success bg-card p-4" aria-live="polite">
          <CheckCircle2 className="size-6 shrink-0 text-success" />
          <p className="font-bold">
            {completesJob ? "Report submitted. The whole job is now marked done." : "Report submitted. Your part of the job is done."}
          </p>
        </section>
      )}
      <section className="grid gap-3 rounded-3xl border border-border bg-card shadow-card p-5 sm:grid-cols-3">
        <Info label="Job" value={`${jobCode(job)} · ${job.project}`} />
        <Info label={job.technicianIds.length > 1 ? "Technicians" : "Technician"} value={crewNames(job)} />
        <Info label="Date" value={dateLabel} />
      </section>

      <fieldset disabled={readOnly} className="space-y-6 disabled:opacity-100">
        <section className="space-y-2">
          <FieldLabel>What did you do?</FieldLabel>
          <TextArea
            value={form.notes}
            onChange={(event) => updateForm((current) => ({ ...current, notes: event.target.value }))}
            placeholder="Describe the work completed"
          />
          {!readOnly && (
            <DictateButton
              onText={(text) => updateForm((current) => ({ ...current, notes: appendDictation(current.notes, text) }))}
            />
          )}
        </section>

        <section className="space-y-3">
          <FieldLabel>Problems found</FieldLabel>
          <div className="flex flex-wrap gap-2">
            {REPORT_PROBLEM_TAGS.map((tag) => {
              const selected = form.problems.some((problem) => problem.tag === tag);
              return (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={selected}
                  className={`min-h-12 rounded-full border px-4 text-left text-sm font-bold ${selected ? "border-change-border bg-change-fill" : "border-border bg-card"}`}
                  onClick={() => toggleProblem(tag)}
                >
                  {tag}
                </button>
              );
            })}
          </div>
          {form.problems.map((problem) => (
            <TextInput
              key={problem.tag}
              value={problem.note ?? ""}
              onChange={(event) => updateProblemNote(problem.tag, event.target.value)}
              placeholder={`${problem.tag}: optional note`}
              aria-label={`${problem.tag} note`}
            />
          ))}
        </section>

        <section className="space-y-3">
          <FieldLabel>Materials used</FieldLabel>
          {form.materials.map((material, index) => (
            <div key={`${material.name}-${index}`} className="flex items-center gap-3 rounded-2xl border border-border bg-card shadow-card p-3">
              <span className="min-w-0 flex-1 font-semibold">{material.name}</span>
              <button
                type="button"
                className={`min-h-11 rounded-xl px-3 text-sm font-bold ${material.used ? "bg-success text-success-foreground" : "bg-muted text-muted-foreground"}`}
                onClick={() =>
                  updateForm((current) => ({
                    ...current,
                    materials: current.materials.map((item, itemIndex) =>
                      itemIndex === index ? { ...item, used: !item.used } : item,
                    ),
                  }))
                }
              >
                {material.used ? "Used" : "Not used"}
              </button>
              {material.isExtra && (
                <button
                  type="button"
                  aria-label={`Remove ${material.name}`}
                  className="grid size-10 shrink-0 place-items-center rounded-xl text-muted-foreground"
                  onClick={() =>
                    updateForm((current) => ({
                      ...current,
                      materials: current.materials.filter((_, itemIndex) => itemIndex !== index),
                    }))
                  }
                >
                  <X className="size-5" />
                </button>
              )}
            </div>
          ))}
          <div className="flex gap-2">
            <TextInput
              value={extraMaterial}
              onChange={(event) => setExtraMaterial(event.target.value)}
              placeholder="Other material"
              aria-label="Other material"
            />
            <FieldButton type="button" variant="tile" className="w-auto shrink-0 flex-row px-4" onClick={addExtraMaterial}>
              <Plus className="size-5" /> Add
            </FieldButton>
          </div>
        </section>

        {photos.length > 0 && (
          <section className="space-y-3">
            <FieldLabel>Photos added to this report</FieldLabel>
            <div className="grid grid-cols-3 gap-2">
              {photos.map((photo) => (
                <div key={photo.id} className="relative aspect-square overflow-hidden rounded-2xl border border-border bg-muted">
                  <img src={photo.url} alt="Report attachment" className="size-full object-cover" />
                  {!readOnly && (
                    <button
                      type="button"
                      aria-label="Remove photo"
                      className="absolute right-1 top-1 grid size-9 place-items-center rounded-full bg-foreground/80 text-background"
                      onClick={() => void removePhoto(photo.id)}
                      disabled={photoBusy}
                    >
                      <X className="size-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            {photoError && <p className="text-sm font-bold text-destructive">{photoError}</p>}
          </section>
        )}
      </fieldset>

      {/* One place for photos: the job’s photo gallery, also visible to the supervisor under Files. */}
      <PhotosPanel job={job} role="technician" />

      <fieldset disabled={readOnly} className="space-y-6 disabled:opacity-100">

        <section className="space-y-3">
          <label className="flex min-h-tap items-center gap-3 rounded-2xl border border-border bg-card shadow-card p-4">
            <input
              type="checkbox"
              className="size-6 accent-success"
              checked={form.followUpNeeded}
              onChange={(event) =>
                updateForm((current) => ({ ...current, followUpNeeded: event.target.checked }))
              }
            />
            <span className="font-bold">Follow-up needed</span>
          </label>
          {form.followUpNeeded && (
            <TextInput
              value={form.followUpText ?? ""}
              onChange={(event) => updateForm((current) => ({ ...current, followUpText: event.target.value }))}
              placeholder="What needs to happen next?"
            />
          )}
        </section>

        <section className="grid gap-3 sm:grid-cols-2">
          <label>
            <FieldLabel>Start time</FieldLabel>
            <input
              className={fieldControlClass}
              type="time"
              value={form.startedAt ?? ""}
              onChange={(event) => updateForm((current) => ({ ...current, startedAt: event.target.value }))}
            />
          </label>
          <label>
            <FieldLabel>End time</FieldLabel>
            <input
              className={fieldControlClass}
              type="time"
              value={form.endedAt ?? ""}
              onChange={(event) => updateForm((current) => ({ ...current, endedAt: event.target.value }))}
            />
          </label>
        </section>

        <label className="flex min-h-tap items-center gap-3 rounded-2xl border border-border bg-card shadow-card p-4">
          <input
            type="checkbox"
            className="size-6 accent-success"
            checked={form.nothingToReport}
            onChange={(event) =>
              updateForm((current) => ({ ...current, nothingToReport: event.target.checked }))
            }
          />
          <span className="font-bold">Nothing to report</span>
        </label>
      </fieldset>

      {readOnly ? (
        <section className="rounded-2xl border border-success bg-card p-4 text-center">
          <p className="font-bold">This report is {reportStatus} and cannot be edited.</p>
        </section>
      ) : (
        <section className="space-y-3">
          {submitConfirm && (
            <div className="space-y-3 rounded-2xl border border-change-border bg-change-surface p-4">
              <p className="font-bold">
                {completesJob ? "Submit your report and mark the whole job done?" : "Submit your report? Your part of the job is then done."}
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                <FieldButton variant="success" onClick={() => void confirmSubmit()}>
                  <Send className="size-5" /> Confirm submit
                </FieldButton>
                <FieldButton variant="tile" onClick={() => setSubmitConfirm(false)}>
                  Cancel
                </FieldButton>
              </div>
            </div>
          )}
          <div className="flex items-center justify-between gap-3">
            <button type="button" className="inline-flex min-h-10 items-center gap-2 text-sm font-bold text-muted-foreground" onClick={() => void saveDraft()}>
              <Save className="size-4" /> Save draft
            </button>
            <span className="text-sm font-medium text-muted-foreground" aria-live="polite">
              {saveState === "saving" && "Saving…"}
              {saveState === "saved" && "Saved"}
              {saveState === "error" && "Not saved, retry"}
            </span>
          </div>
          {teammates.length > 0 && (
            <label
              className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 ${completesJob ? "border-success bg-card" : "border-border bg-card"}`}
            >
              <input
                type="checkbox"
                className="mt-0.5 size-6 shrink-0 accent-success"
                checked={completesJob}
                onChange={(e) => setCompleteWholeJob(e.target.checked)}
              />
              <span>
                <span className="block font-bold">This completes the whole job</span>
                <span className="block text-sm font-medium text-muted-foreground">
                  {stillWorking.length === 0
                    ? "Everyone else has finished their part. You are the last one."
                    : `Still working: ${stillWorking.map(technicianName).join(", ")}. Only tick this when all work on the job is done.`}
                </span>
              </span>
            </label>
          )}
          <FieldButton disabled={!canSubmit || submitConfirm} onClick={() => setSubmitConfirm(true)}>
            <Send className="size-6" /> Submit report
          </FieldButton>
        </section>
      )}
    </AppShell>
  );
}

/** Big record button: speak the report, the words are added to the notes. */
function DictateButton({ onText }: { onText: (text: string) => void }) {
  const [language, setLanguage] = useState<DictationLanguage>("en-GB");
  useEffect(() => setLanguage(savedDictationLanguage()), []);
  const { support, listening, interim, error, start, stop } = useDictation(onText, language);
  if (support === "unsupported") {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Mic className="size-4 shrink-0" /> Voice recording is not available in this browser. Use Chrome on Android or
        Safari on iPhone.
      </p>
    );
  }
  if (support === "insecure") {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Mic className="size-4 shrink-0" /> Voice recording needs a secure (https) connection. It works in the online
        version of the app.
      </p>
    );
  }
  return (
    <div className="space-y-2" aria-live="polite">
      <div className="flex items-center gap-2 text-sm">
        <span className="font-medium text-muted-foreground">Speak in</span>
        <div role="radiogroup" aria-label="Recording language" className="inline-flex rounded-lg border border-border bg-card p-0.5">
          {DICTATION_LANGUAGES.map((option) => (
            <button
              key={option.code}
              type="button"
              role="radio"
              aria-checked={language === option.code}
              disabled={listening}
              onClick={() => {
                setLanguage(option.code);
                saveDictationLanguage(option.code);
              }}
              className={cn(
                "min-h-9 rounded-md px-3 font-semibold transition disabled:opacity-60",
                language === option.code ? "bg-brand-ink text-white" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
      <FieldButton
        type="button"
        variant={listening ? "danger" : "tile"}
        className="min-h-tap flex-row text-base"
        onClick={listening ? stop : start}
      >
        {listening ? <Square className="size-5 animate-pulse fill-current" /> : <Mic className="size-5" />}
        {listening ? "Stop recording" : "Record report"}
      </FieldButton>
      {listening && (
        <p className="rounded-xl bg-accent px-3 py-2 text-sm font-medium">
          <span className="font-semibold text-brand-ink">Listening…</span> {interim || "Speak now. Your words are added to the notes."}
        </p>
      )}
      {error && <p className="text-sm font-semibold text-cancel-foreground">{error}</p>}
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-sm font-bold uppercase tracking-widest text-muted-foreground">{label}</dt>
      <dd className="mt-1 break-words font-semibold">{value}</dd>
    </div>
  );
}

function BackToJob({ jobId, label }: { jobId: string; label: string }) {
  return (
    <Link to="/job/$jobId" params={{ jobId }} className={headerBackClass}>
      <ArrowLeft className="size-5" /> {label}
    </Link>
  );
}
