import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { supabase, supabaseConfigured } from "@/lib/supabase";
import {
  technicians,
  type CancelReason,
  type Job,
  type JobFile,
  type PartOrderStatus,
  type UpdateEntry,
  type WorkspaceState,
} from "@/data/jobs";
import {
  cancelJob as storeCancelJob,
  createJob as storeCreateJob,
  createPartOrder,
  deleteJobFile,
  setPartOrderStatus as storeSetPartOrderStatus,
  markDeliverySeen as storeMarkDeliverySeen,
  uploadJobFile,
  editJob as storeEditJob,
  getJobs,
  latestOpenEntry,
  markJobUpdatesSeen,
  markJobReady,
  markReportReviewed as storeMarkReportReviewed,
  deleteReportPhoto as storeDeleteReportPhoto,
  openEntries,
  getReports,
  uploadReportPhoto as storeUploadReportPhoto,
  saveReportDraft as storeSaveReportDraft,
  submitReport as storeSubmitReport,
  completeJob as storeCompleteJob,
  updateRequiredItem,
  setWorkspace as storeSetWorkspace,
  reassignJob as storeReassignJob,
  resetDemoData as storeResetDemoData,
  startJob as storeStartJob,
  confirmDocument as storeConfirmDocument,
  reportProblem as storeReportProblem,
  requestExtraWork as storeRequestExtraWork,
  startNextReportPart,
  reopenJob,
  latestReports,
  markExtraWorkPlanned as storeMarkExtraWorkPlanned,
  setTaskDone as storeSetTaskDone,
  markProblemSeen as storeMarkProblemSeen,
  getInventory,
  updateStock as storeUpdateStock,
  addStockItem as storeAddStockItem,
  type NewStockInput,
  type DocumentUpload,
  type JobChanges,
  type NewJobInput,
  type NewPartOrderInput,
  type JobReport,
  type ReportDraftInput,
} from "@/data/store";
import type { InventoryItem } from "@/data/inventory";

const DEFAULT_TECHNICIAN_ID = "tech-a";
const TECHNICIAN_KEY = "advantiq.technicianId";
const SEEN_DELIVERIES_KEY = "advantiq.seenDeliveries";

export type Connection = "online" | "offline" | "reconnecting";

type TechnicianContextValue = {
  hydrated: boolean;
  backendError: string | null;
  connection: Connection;
  retry: () => void;
  technicianId: string;
  setTechnicianId: (id: string) => void;
  jobs: Job[];
  reports: JobReport[];
  getJob: (id: string) => Job | undefined;
  /** This device's technician's own report on the job. */
  getReport: (jobId: string) => JobReport | undefined;
  /** Every report on the job, one per technician (for the supervisor and the team overview). */
  jobReports: (jobId: string) => JobReport[];
  isUpdateSeen: (job: Job) => boolean;
  openUpdate: (job: Job) => UpdateEntry | undefined;
  markUpdateSeen: (jobId: string) => Promise<void>;
  updateRequiredItem: (
    jobId: string,
    itemId: string,
    status: "unknown" | "available" | "missing",
  ) => Promise<void>;
  /** Workspace free / not free; by this device's technician unless `by` says otherwise ("supervisor"). */
  setWorkspace: (jobId: string, state: WorkspaceState, options?: { by?: string | undefined; note?: string | undefined }) => Promise<void>;
  markJobReady: (jobId: string) => Promise<void>;
  /** "Start work" after the ready check; records the start time. */
  startJob: (jobId: string) => Promise<void>;
  createJob: (input: NewJobInput) => Promise<Job>;
  editJob: (
    id: string,
    changes: JobChanges,
    opts: { message?: string; notify: boolean },
  ) => Promise<void>;
  reassignJob: (
    id: string,
    technicianIds: string[],
    opts: { message?: string; notify: boolean },
  ) => Promise<void>;
  cancelJob: (id: string, reason: CancelReason, note?: string) => Promise<void>;
  /** Returns the new order's number within the job (1 → "-P1"). */
  orderPart: (jobId: string, input: NewPartOrderInput) => Promise<number>;
  setPartOrderStatus: (orderId: string, status: PartOrderStatus) => Promise<void>;
  /** Delivered part orders seen on this device (also counted before the delivery-seen migration). */
  seenDeliveries: ReadonlySet<string>;
  /** The technician looked at a delivered part: the green "arrived" count goes down by one. */
  markDeliverySeen: (orderId: string) => Promise<void>;
  uploadFile: (
    jobId: string,
    file: File,
    uploadedBy: string,
    kind?: JobFile["kind"],
    document?: DocumentUpload,
  ) => Promise<void>;
  deleteFile: (file: JobFile) => Promise<void>;
  /** The technician confirms having this new document version (false takes it back). */
  confirmDocument: (fileId: string, confirmed: boolean) => Promise<void>;
  resetDemo: () => Promise<void>;
  /** Tick a task off (true) or untick it, as this device's technician. */
  setTaskDone: (jobId: string, taskId: string, done: boolean) => Promise<void>;
  /** This device's technician reports a problem on the job, during the work. */
  reportProblem: (jobId: string, input: { tag: string; note?: string | undefined }) => Promise<void>;
  /** This device's technician asks for work that was not planned. */
  requestExtraWork: (
    jobId: string,
    input: { tasks: string[]; extraDays?: number | undefined; needs?: string | undefined },
  ) => Promise<void>;
  /** The supervisor planned the extra work (without changing the job, or after editing it). */
  markExtraWorkPlanned: (requestId: string) => Promise<void>;
  /**
   * After the job is extended: the job is open again, technicians who already handed in their
   * report and do the extra work get a new report part, and the request is marked planned.
   */
  planExtraWork: (jobId: string, requestId: string, technicianIds: string[]) => Promise<void>;
  /** The supervisor saw a reported problem. */
  markProblemSeen: (problemId: string) => Promise<void>;
  /** Warehouse stock; empty before the stock migration is run. */
  inventory: InventoryItem[];
  updateStock: (id: string, changes: { quantity?: number; location?: string }) => Promise<void>;
  addStockItem: (input: NewStockInput) => Promise<void>;
  saveReportDraft: (input: ReportDraftInput) => Promise<JobReport>;
  /** Submit my report (my part is done); `completeWholeJob` also marks the whole job done. */
  submitReport: (input: ReportDraftInput, completeWholeJob: boolean) => Promise<JobReport>;
  /** Mark the whole job done without a new report (my report is already in). */
  completeJob: (jobId: string) => Promise<void>;
  markReportReviewed: (reportId: string) => Promise<void>;
  uploadReportPhoto: (reportId: string, file: File) => Promise<JobReport["photos"][number]>;
  deleteReportPhoto: (photoId: string) => Promise<void>;
};

const TechnicianContext = createContext<TechnicianContextValue | null>(null);

export function TechnicianProvider({ children }: { children: ReactNode }) {
  const [technicianId, setTechnicianId] = useState(DEFAULT_TECHNICIAN_ID);
  const [seenDeliveries, setSeenDeliveries] = useState<ReadonlySet<string>>(() => new Set());
  const [jobs, setJobs] = useState<Job[]>([]);
  const [reports, setReports] = useState<JobReport[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [backendError, setBackendError] = useState<string | null>(null);
  const loadVersion = useRef(0);
  // After the first successful load, short network drops (a phone opening the
  // camera, switching apps, losing signal) keep the current data on screen
  // instead of replacing the app with "Backend unavailable".
  const loadedOnce = useRef(false);
  const reportsLoadedOnce = useRef(false);
  // "offline": the device has no network; "reconnecting": it has, but Supabase did not answer.
  const [connection, setConnection] = useState<Connection>("online");

  // Remember which technician this device was showing, so a reload keeps it.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(TECHNICIAN_KEY);
      if (saved && technicians.some((technician) => technician.id === saved)) setTechnicianId(saved);
    } catch {
      // Storage unavailable: start with the default technician.
    }
    try {
      const seen = JSON.parse(localStorage.getItem(SEEN_DELIVERIES_KEY) ?? "[]") as unknown;
      if (Array.isArray(seen)) setSeenDeliveries(new Set(seen.filter((id): id is string => typeof id === "string")));
    } catch {
      // Nothing remembered on this device.
    }
  }, []);

  async function loadJobs() {
    if (!supabaseConfigured) {
      setBackendError(
        "Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.",
      );
      setHydrated(true);
      return;
    }
    const version = loadVersion.current + 1;
    loadVersion.current = version;
    try {
      const nextJobs = await getJobs();
      if (version !== loadVersion.current) return;
      setJobs(nextJobs);
      setBackendError(null);
      setConnection("online");
      loadedOnce.current = true;
    } catch (error) {
      if (version !== loadVersion.current) return;
      if (loadedOnce.current) {
        // Keep showing the last data; the next reload catches up.
        setConnection(navigator.onLine === false ? "offline" : "reconnecting");
        return;
      }
      setBackendError(
        error instanceof Error ? error.message : "The Supabase backend could not be reached.",
      );
    } finally {
      if (version === loadVersion.current) setHydrated(true);
    }
  }

  async function loadReports() {
    if (!supabaseConfigured) return;
    try {
      setReports(await getReports());
      reportsLoadedOnce.current = true;
    } catch (error) {
      // Same as jobs: once loaded, a short drop keeps the last reports on screen.
      if (reportsLoadedOnce.current) return;
      setBackendError(
        error instanceof Error ? error.message : "The report data could not be loaded.",
      );
    }
  }

  async function loadInventory() {
    if (!supabaseConfigured) return;
    try {
      setInventory(await getInventory());
    } catch {
      // Stock is extra information: keep the last list (or none) and let the rest of the app work.
    }
  }

  useEffect(() => {
    void loadJobs();
    void loadReports();
    void loadInventory();
    if (!supabaseConfigured) return;
    const channel = supabase
      .channel("advantiq-demo-data")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "jobs" },
        () => void loadJobs(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "job_tasks" },
        () => void loadJobs(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "required_items" },
        () => void loadJobs(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "job_updates" },
        () => void loadJobs(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "part_orders" },
        () => void loadJobs(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "job_files" },
        () => void loadJobs(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "inventory_items" },
        () => void loadInventory(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "reports" },
        () => void loadReports(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "report_problems" },
        () => void loadReports(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "report_materials" },
        () => void loadReports(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "report_photos" },
        () => void loadReports(),
      )
      .subscribe((status) => {
        // The client reconnects by itself after CHANNEL_ERROR / TIMED_OUT / CLOSED.
        // Once it is back, reload so nothing that changed in between is missed.
        if (status === "SUBSCRIBED" && loadedOnce.current) {
          void loadJobs();
          void loadReports();
          void loadInventory();
        }
      });
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      void loadJobs();
      void loadReports();
      void loadInventory();
    };
    const wentOffline = () => setConnection("offline");
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    window.addEventListener("offline", wentOffline);
    if (navigator.onLine === false) wentOffline();
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", wentOffline);
      void supabase.removeChannel(channel);
    };
  }, []);

  /**
   * A failed save. Before anything has loaded the backend is really unreachable, so show the
   * full-screen error; afterwards keep the screen and show the connection bar instead.
   */
  function reportFailure(error: unknown, fallback: string) {
    if (loadedOnce.current) {
      setConnection(navigator.onLine === false ? "offline" : "reconnecting");
      return;
    }
    setBackendError(error instanceof Error ? error.message : fallback);
  }

  async function runMutation(mutation: () => Promise<void>) {
    try {
      await mutation();
      await loadJobs();
    } catch (error) {
      reportFailure(error, "The Supabase request failed.");
      throw error;
    }
  }

  async function runReportMutation<T>(mutation: () => Promise<T>): Promise<T> {
    try {
      const result = await mutation();
      await loadReports();
      return result;
    } catch (error) {
      reportFailure(error, "The report request failed.");
      throw error;
    }
  }

  const value: TechnicianContextValue = {
    hydrated,
    backendError,
    connection,
    retry: () => {
      void loadJobs();
      void loadReports();
      void loadInventory();
    },
    technicianId,
    setTechnicianId: (id) => {
      if (!technicians.some((technician) => technician.id === id)) return;
      setTechnicianId(id);
      try {
        localStorage.setItem(TECHNICIAN_KEY, id);
      } catch {
        // Not remembered in private mode; the switch still works for this visit.
      }
    },
    jobs,
    reports,
    getJob: (id) => jobs.find((job) => job.id === id),
    getReport: (jobId) =>
      latestReports(reports.filter((report) => report.jobId === jobId && report.technicianId === technicianId))[0],
    jobReports: (jobId) => reports.filter((report) => report.jobId === jobId),
    isUpdateSeen: (job) => openEntries(job).length === 0,
    openUpdate: (job) => latestOpenEntry(job),
    markUpdateSeen: (jobId) => runMutation(() => markJobUpdatesSeen(jobId, technicianId)),
    updateRequiredItem: (jobId, itemId, status) =>
      runMutation(() => updateRequiredItem(jobId, itemId, status)),
    setWorkspace: (jobId, state, options) =>
      runMutation(() => storeSetWorkspace(jobId, state, options?.by ?? technicianId, options?.note)),
    markJobReady: (jobId) => runMutation(() => markJobReady(jobId, technicianId)),
    startJob: (jobId) => runMutation(() => storeStartJob(jobId, technicianId)),
    createJob: async (input) => {
      try {
        const created = await storeCreateJob(input);
        await loadJobs();
        return created;
      } catch (error) {
        reportFailure(error, "The Supabase request failed.");
        throw error;
      }
    },
    editJob: (id, changes, opts) => runMutation(() => storeEditJob(id, changes, opts)),
    reassignJob: (id, technicianIds, opts) =>
      runMutation(() => storeReassignJob(id, technicianIds, opts)),
    cancelJob: (id, reason, note) => runMutation(() => storeCancelJob(id, reason, note)),
    // Order errors (empty part name, missing table) are shown in the form, not as a full-screen outage.
    orderPart: async (jobId, input) => {
      const seq = await createPartOrder(jobId, input);
      await loadJobs();
      return seq;
    },
    setPartOrderStatus: async (orderId, status) => {
      await storeSetPartOrderStatus(orderId, status);
      await loadJobs();
    },
    seenDeliveries,
    markDeliverySeen: async (orderId) => {
      // Count down straight away; the database catches up.
      const next = new Set(seenDeliveries).add(orderId);
      setSeenDeliveries(next);
      try {
        localStorage.setItem(SEEN_DELIVERIES_KEY, JSON.stringify([...next].slice(-200)));
      } catch {
        // Not remembered after a reload in private mode.
      }
      try {
        if (await storeMarkDeliverySeen(orderId)) await loadJobs();
      } catch (error) {
        reportFailure(error, "The part could not be marked as seen.");
      }
    },
    // Like orders, file errors (too big, not set up) show next to the upload button.
    uploadFile: async (jobId, file, uploadedBy, kind, details) => {
      await uploadJobFile(jobId, file, uploadedBy, kind, details);
      await loadJobs();
    },
    confirmDocument: (fileId, confirmed) =>
      runMutation(() => storeConfirmDocument(fileId, confirmed ? technicianId : null)),
    deleteFile: async (file) => {
      await deleteJobFile(file);
      await loadJobs();
    },
    // A failed reset is a database error, not a lost connection: the button shows the message.
    resetDemo: async () => {
      try {
        await storeResetDemoData();
      } finally {
        await loadJobs();
        await loadReports();
        await loadInventory();
      }
    },
    // Form errors (not set up yet) show next to the button, not as an outage.
    reportProblem: async (jobId, input) => {
      await storeReportProblem(jobId, technicianId, input);
      await loadJobs();
    },
    setTaskDone: async (jobId, taskId, done) => {
      // Tick straight away; the reload confirms it (or puts it back when it failed).
      setJobs((current) =>
        current.map((job) =>
          job.id !== jobId
            ? job
            : {
                ...job,
                tasks: job.tasks.map((task) =>
                  task.id === taskId
                    ? { ...task, doneAt: done ? new Date().toISOString() : undefined, doneBy: done ? technicianId : undefined }
                    : task,
                ),
              },
        ),
      );
      try {
        await storeSetTaskDone(jobId, taskId, done ? technicianId : null);
      } finally {
        await loadJobs();
      }
    },
    requestExtraWork: async (jobId, input) => {
      await storeRequestExtraWork(jobId, technicianId, input);
      await loadJobs();
    },
    markExtraWorkPlanned: (requestId) => runMutation(() => storeMarkExtraWorkPlanned(requestId)),
    planExtraWork: async (jobId, requestId, technicianIds) => {
      await runMutation(async () => {
        await reopenJob(jobId);
        for (const id of technicianIds) await startNextReportPart(jobId, id);
        await storeMarkExtraWorkPlanned(requestId);
      });
      await loadReports();
    },
    markProblemSeen: (problemId) => runMutation(() => storeMarkProblemSeen(problemId)),
    inventory,
    updateStock: async (id, changes) => {
      // Show the new amount straight away; the reload confirms it.
      setInventory((current) => current.map((item) => (item.id === id ? { ...item, ...changes } : item)));
      try {
        await storeUpdateStock(id, changes);
      } finally {
        await loadInventory();
      }
    },
    addStockItem: async (input) => {
      await storeAddStockItem(input);
      await loadInventory();
    },
    saveReportDraft: (input) => runReportMutation(() => storeSaveReportDraft(input)),
    submitReport: async (input, completeWholeJob) => {
      const submitted = await runReportMutation(() => storeSubmitReport(input, completeWholeJob));
      await loadJobs();
      return submitted;
    },
    completeJob: (jobId) => runMutation(() => storeCompleteJob(jobId, technicianId)),
    markReportReviewed: (reportId) => runReportMutation(() => storeMarkReportReviewed(reportId)),
    uploadReportPhoto: (reportId, file) =>
      runReportMutation(() => storeUploadReportPhoto(reportId, file)),
    deleteReportPhoto: (photoId) => runReportMutation(() => storeDeleteReportPhoto(photoId)),
  };

  if (backendError && hydrated) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background px-gutter text-center text-foreground">
        <div className="max-w-md space-y-4">
          <h1 className="font-display text-2xl">Backend unavailable</h1>
          <p className="text-muted-foreground">{backendError}</p>
          <button
            className="min-h-tap rounded-2xl bg-primary px-5 font-bold text-primary-foreground"
            onClick={value.retry}
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  return <TechnicianContext.Provider value={value}>{children}</TechnicianContext.Provider>;
}

export function useTechnician(): TechnicianContextValue {
  const context = useContext(TechnicianContext);
  if (!context) throw new Error("useTechnician must be used inside TechnicianProvider");
  return context;
}
