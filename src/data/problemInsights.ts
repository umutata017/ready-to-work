import type { Job, JobCategory } from "./jobs";
import type { JobReport } from "./store";

type InsightJob = Pick<Job, "id" | "jobCategory">;
type InsightReport = Pick<JobReport, "jobId" | "status" | "problems" | "submittedAt" | "updatedAt">;

export type ProblemInsight = {
  jobCategory: JobCategory;
  tag: string;
  affectedJobIds: string[];
  count: number;
  latestNote?: string | undefined;
  latestAt: string;
};

/** Counts submitted/reviewed problems by category, deduplicating each tag within a job. */
export function problemInsights(
  jobs: InsightJob[],
  reports: InsightReport[],
  excludeJobId?: string,
): ProblemInsight[] {
  const categoriesByJob = new Map<string, JobCategory>();
  for (const job of jobs) {
    if (job.jobCategory) categoriesByJob.set(job.id, job.jobCategory);
  }
  const grouped = new Map<
    string,
    {
      jobCategory: JobCategory;
      tag: string;
      jobIds: Set<string>;
      latestNote?: string;
      latestNoteAt?: string;
      latestAt: string;
    }
  >();

  for (const report of reports) {
    if (report.status === "draft" || report.jobId === excludeJobId) continue;
    const jobCategory = categoriesByJob.get(report.jobId);
    if (!jobCategory) continue;
    const reportedAt = report.submittedAt ?? report.updatedAt;

    for (const problem of report.problems) {
      const tag = problem.tag.trim();
      if (!tag) continue;
      const key = `${jobCategory}\0${tag}`;
      const insight = grouped.get(key) ?? {
        jobCategory,
        tag,
        jobIds: new Set<string>(),
        latestAt: reportedAt,
      };
      insight.jobIds.add(report.jobId);
      if (reportedAt > insight.latestAt) insight.latestAt = reportedAt;

      const note = problem.note?.trim();
      if (note && (!insight.latestNoteAt || reportedAt >= insight.latestNoteAt)) {
        insight.latestNote = note;
        insight.latestNoteAt = reportedAt;
      }
      grouped.set(key, insight);
    }
  }

  return [...grouped.values()]
    .map(({ jobCategory, tag, jobIds, latestNote, latestAt }) => {
      const affectedJobIds = [...jobIds].sort((a, b) => a.localeCompare(b));
      return {
        jobCategory,
        tag,
        affectedJobIds,
        count: affectedJobIds.length,
        latestNote,
        latestAt,
      };
    })
    .sort(
      (a, b) =>
        b.count - a.count ||
        b.latestAt.localeCompare(a.latestAt) ||
        a.jobCategory.localeCompare(b.jobCategory) ||
        a.tag.localeCompare(b.tag),
    );
}

export function similarJobProblems(
  job: Pick<Job, "id" | "jobCategory">,
  jobs: InsightJob[],
  reports: InsightReport[],
): ProblemInsight[] {
  if (!job.jobCategory || job.jobCategory === "other") return [];
  return problemInsights(jobs, reports, job.id).filter(
    (insight) => insight.jobCategory === job.jobCategory,
  );
}
