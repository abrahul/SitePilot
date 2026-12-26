"use server";

import { Prisma, type AttendanceStatus, type EmploymentType, type StageStatus } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser, type CurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { assertProjectAccess } from "@/lib/permissions";
import { nonnegativeDecimal } from "@/lib/format";
import { attendanceCost, indianDate, overallProgress } from "@/lib/site-utils";
import { photoType, removePhoto, savePhoto } from "@/lib/photo-storage";

const val = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const optional = (text: string) => text || null;
const siteEditor = (user: CurrentUser) => ["OWNER", "PROJECT_MANAGER", "SITE_SUPERVISOR"].includes(user.role);
const fail = (path: string, error: unknown): never => {
  const message = error instanceof z.ZodError ? "Check required fields and formats." : error instanceof Prisma.PrismaClientKnownRequestError ? "Could not save this record. Check for duplicates." : error instanceof Error ? error.message : "Could not save. Try again.";
  redirect(`${path}?error=${encodeURIComponent(message)}`);
};
const ensureEditor = async (user: CurrentUser, projectId: string) => {
  if (!siteEditor(user)) throw new Error("Site editing is not allowed for your role.");
  await assertProjectAccess(user, projectId);
};
const daySchema = z.iso.date();

export async function saveDailyReport(form: FormData) {
  const user = await requireUser();
  const projectId = val(form, "projectId");
  const route = `/projects/${projectId}/daily-reports`;
  try {
    await ensureEditor(user, projectId);
    const input = z.object({
      date: daySchema, weather: z.string().max(80), workCompleted: z.string().min(3).max(3000), ongoingWork: z.string().max(2000), problems: z.string().max(2000), materialsReceived: z.string().max(2000), materialsRequired: z.string().max(2000), equipmentUsed: z.string().max(1000), visitors: z.string().max(1000), safetyIssues: z.string().max(2000), tomorrowPlan: z.string().max(2000), notes: z.string().max(2000),
    }).parse(Object.fromEntries(["date", "weather", "workCompleted", "ongoingWork", "problems", "materialsReceived", "materialsRequired", "equipmentUsed", "visitors", "safetyIssues", "tomorrowPlan", "notes"].map(key => [key, val(form, key)])));
    const data = { organizationId: user.organizationId, projectId, date: indianDate(input.date), supervisorId: user.id, workCompleted: input.workCompleted, weather: optional(input.weather), ongoingWork: optional(input.ongoingWork), problems: optional(input.problems), materialsReceived: optional(input.materialsReceived), materialsRequired: optional(input.materialsRequired), equipmentUsed: optional(input.equipmentUsed), visitors: optional(input.visitors), safetyIssues: optional(input.safetyIssues), tomorrowPlan: optional(input.tomorrowPlan), notes: optional(input.notes) };
    await db.$transaction(async tx => {
      const existing = await tx.dailySiteReport.findUnique({ where: { projectId_date: { projectId, date: data.date } } });
      const report = existing ? await tx.dailySiteReport.update({ where: { id: existing.id }, data }) : await tx.dailySiteReport.create({ data });
      await tx.sitePhoto.updateMany({ where: { organizationId: user.organizationId, projectId, siteDate: data.date, dailyReportId: null }, data: { dailyReportId: report.id } });
      await tx.auditLog.create({ data: { organizationId: user.organizationId, actorId: user.id, entity: "DailySiteReport", entityId: report.id, action: existing ? "UPDATE" : "CREATE" } });
    });
  } catch (error) { fail(route, error); }
  revalidatePath(route); revalidatePath("/today"); redirect(`${route}?success=Site%20report%20saved.`);
}

export async function createWorker(form: FormData) {
  const user = await requireUser();
  try {
    if (!["OWNER", "PROJECT_MANAGER"].includes(user.role)) throw new Error("Only owners and project managers can add workers.");
    const input = z.object({ name: z.string().min(2).max(120), phone: z.string().max(20), skill: z.string().min(2).max(80), employmentType: z.enum(["DIRECT_WORKER", "CONTRACTOR_WORKER", "DAILY_WAGE", "MONTHLY_STAFF"]), dailyWage: z.string(), joinedAt: z.string(), notes: z.string().max(1000) }).parse(Object.fromEntries(["name", "phone", "skill", "employmentType", "dailyWage", "joinedAt", "notes"].map(key => [key, val(form, key)])));
    await db.$transaction(async tx => {
      const worker = await tx.worker.create({ data: { organizationId: user.organizationId, name: input.name, phone: optional(input.phone), skill: input.skill, employmentType: input.employmentType as EmploymentType, dailyWage: nonnegativeDecimal(input.dailyWage), joinedAt: input.joinedAt ? indianDate(daySchema.parse(input.joinedAt)) : null, notes: optional(input.notes) } });
      await tx.auditLog.create({ data: { organizationId: user.organizationId, actorId: user.id, entity: "Worker", entityId: worker.id, action: "CREATE" } });
    });
  } catch (error) { fail("/workers", error); }
  revalidatePath("/workers"); redirect("/workers?success=Worker%20added.");
}

export async function updateWorker(form: FormData) {
  const user = await requireUser(); const route = "/workers";
  try {
    if (!["OWNER", "PROJECT_MANAGER"].includes(user.role)) throw new Error("Only owners and project managers can edit workers.");
    const id = val(form, "id");
    const worker = await db.worker.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!worker) throw new Error("Worker not found.");
    const name = val(form, "name"), skill = val(form, "skill"), phone = val(form, "phone"), notes = val(form, "notes"), joinedAt = val(form, "joinedAt");
    const employmentType = val(form, "employmentType") as EmploymentType;
    if (name.length < 2 || name.length > 120 || skill.length < 2 || skill.length > 80 || phone.length > 20 || notes.length > 1000 || !["DIRECT_WORKER", "CONTRACTOR_WORKER", "DAILY_WAGE", "MONTHLY_STAFF"].includes(employmentType)) throw new Error("Check worker details.");
    if (joinedAt) daySchema.parse(joinedAt);
    await db.$transaction(async tx => {
      await tx.worker.update({ where: { id }, data: { name, skill, phone: optional(phone), notes: optional(notes), joinedAt: joinedAt ? indianDate(joinedAt) : null, employmentType, dailyWage: nonnegativeDecimal(val(form, "dailyWage")), active: val(form, "active") === "on" } });
      await tx.auditLog.create({ data: { organizationId: user.organizationId, actorId: user.id, entity: "Worker", entityId: id, action: "UPDATE" } });
    });
  } catch (error) { fail(route, error); }
  revalidatePath(route); redirect(`${route}?success=Worker%20updated.`);
}

export async function assignWorker(form: FormData) {
  const user = await requireUser();
  const projectId = val(form, "projectId"), workerId = val(form, "workerId");
  try {
    await ensureEditor(user, projectId);
    const worker = await db.worker.findFirst({ where: { id: workerId, organizationId: user.organizationId, active: true } });
    if (!worker) throw new Error("Worker not found.");
    await db.$transaction(async tx => {
      await tx.workerAssignment.upsert({ where: { projectId_workerId: { projectId, workerId } }, update: { active: true }, create: { organizationId: user.organizationId, projectId, workerId } });
      await tx.auditLog.create({ data: { organizationId: user.organizationId, actorId: user.id, entity: "WorkerAssignment", entityId: `${projectId}:${workerId}`, action: "ASSIGN" } });
    });
  } catch (error) { fail(`/projects/${projectId}/labour`, error); }
  revalidatePath(`/projects/${projectId}/labour`); redirect(`/projects/${projectId}/labour?success=Worker%20assigned.`);
}

export async function markAttendance(form: FormData) {
  const user = await requireUser();
  const projectId = val(form, "projectId");
  const route = `/projects/${projectId}/labour`;
  try {
    await ensureEditor(user, projectId);
    const date = indianDate(daySchema.parse(val(form, "date")));
    const assignments = await db.workerAssignment.findMany({ where: { organizationId: user.organizationId, projectId, active: true, worker: { active: true } }, include: { worker: true } });
    if (!assignments.length) throw new Error("Assign workers to this site first.");
    const valid: AttendanceStatus[] = ["PRESENT", "HALF_DAY", "ABSENT", "OVERTIME"];
    const entries = assignments.map(({ worker }) => {
      const status = val(form, `status_${worker.id}`) as AttendanceStatus;
      if (!valid.includes(status)) throw new Error(`Choose attendance for ${worker.name}.`);
      const wage = nonnegativeDecimal(val(form, `wage_${worker.id}`));
      return { workerId: worker.id, status, wage, cost: attendanceCost(wage, worker.employmentType, status) };
    });
    await db.$transaction(async tx => {
      for (const entry of entries) {
        await tx.attendance.upsert({ where: { projectId_workerId_date: { projectId, workerId: entry.workerId, date } }, update: { status: entry.status, wageSnapshot: entry.wage, costAmount: entry.cost, markedById: user.id }, create: { organizationId: user.organizationId, projectId, workerId: entry.workerId, date, status: entry.status, wageSnapshot: entry.wage, costAmount: entry.cost, markedById: user.id } });
      }
      await tx.auditLog.create({ data: { organizationId: user.organizationId, actorId: user.id, entity: "Attendance", entityId: `${projectId}:${date.toISOString()}`, action: "BULK_SAVE", after: { workers: entries.length } } });
    });
  } catch (error) { fail(route, error); }
  revalidatePath(route); revalidatePath("/today"); revalidatePath(`/projects/${projectId}`); redirect(`${route}?success=Attendance%20saved.`);
}

export async function saveStageProgress(form: FormData) {
  const user = await requireUser();
  const projectId = val(form, "projectId"), projectStageId = val(form, "projectStageId");
  const route = `/projects/${projectId}/progress`;
  try {
    await ensureEditor(user, projectId);
    const percentage = Number(val(form, "completionPercent"));
    const note = val(form, "note");
    const blocked = val(form, "blocked") === "on";
    if (!Number.isInteger(percentage) || percentage < 0 || percentage > 100 || note.length > 1000) throw new Error("Progress must be 0–100%; note at most 1,000 characters.");
    await db.$transaction(async tx => {
      const state = await tx.projectStage.findFirst({ where: { id: projectStageId, projectId, organizationId: user.organizationId }, include: { stage: true } });
      if (!state) throw new Error("Project stage not found.");
      const status: StageStatus = blocked ? "BLOCKED" : percentage === 100 ? "COMPLETED" : percentage === 0 ? "NOT_STARTED" : "IN_PROGRESS";
      await tx.projectStage.update({ where: { id: state.id }, data: { completionPercent: percentage, status, actualStart: state.actualStart ?? (percentage > 0 ? new Date() : null), actualEnd: percentage === 100 ? (state.actualEnd ?? new Date()) : null, notes: optional(note) } });
      await tx.progressUpdate.create({ data: { organizationId: user.organizationId, projectId, projectStageId: state.id, fromPercent: state.completionPercent, toPercent: percentage, note: optional(note), updatedById: user.id } });
      const all = await tx.projectStage.findMany({ where: { projectId, organizationId: user.organizationId }, include: { stage: { select: { name: true, sortOrder: true } } } });
      all.sort((a,b) => a.stage.sortOrder - b.stage.sortOrder);
      await tx.project.update({ where: { id: projectId }, data: { completionPercent: overallProgress(all.map(item => item.completionPercent)), currentStage: all.find(item => item.completionPercent < 100)?.stage.name ?? null } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) { fail(route, error); }
  revalidatePath(route); revalidatePath(`/projects/${projectId}`); revalidatePath("/today"); redirect(`${route}?success=Progress%20updated.`);
}

export async function saveStageBudget(form: FormData) {
  const user = await requireUser();
  const projectId = val(form, "projectId"), projectStageId = val(form, "projectStageId");
  const route = `/projects/${projectId}/progress`;
  try {
    if (!["OWNER", "PROJECT_MANAGER"].includes(user.role)) throw new Error("Budget editing is not allowed for your role.");
    await assertProjectAccess(user, projectId);
    const state = await db.projectStage.findFirst({ where: { id: projectStageId, projectId, organizationId: user.organizationId } });
    if (!state) throw new Error("Project stage not found.");
    const budget = val(form, "estimatedBudget");
    await db.projectStage.update({ where: { id: state.id }, data: { estimatedBudget: budget ? nonnegativeDecimal(budget) : null } });
    await db.auditLog.create({ data: { organizationId: user.organizationId, actorId: user.id, entity: "ProjectStage", entityId: state.id, action: "BUDGET_UPDATE", before: { budget: state.estimatedBudget?.toString() ?? null }, after: { budget: budget || null } } });
  } catch (error) { fail(route, error); }
  revalidatePath(route); redirect(`${route}?success=Stage%20budget%20saved.`);
}

export async function saveStageSchedule(form: FormData) {
  const user = await requireUser(); const projectId = val(form, "projectId"), id = val(form, "projectStageId"); const route = `/projects/${projectId}/progress`;
  try {
    await ensureEditor(user, projectId);
    const stage = await db.projectStage.findFirst({ where: { id, projectId, organizationId: user.organizationId } });
    if (!stage) throw new Error("Stage not found.");
    const estimatedStart = val(form, "estimatedStart"), estimatedEnd = val(form, "estimatedEnd"), actualStart = val(form, "actualStart"), actualEnd = val(form, "actualEnd");
    for (const value of [estimatedStart, estimatedEnd, actualStart, actualEnd]) if (value) daySchema.parse(value);
    if (estimatedStart && estimatedEnd && estimatedStart > estimatedEnd) throw new Error("Estimated end must be after start.");
    if (actualStart && actualEnd && actualStart > actualEnd) throw new Error("Actual end must be after start.");
    await db.$transaction(async tx => {
      await tx.projectStage.update({ where: { id }, data: { estimatedStart: estimatedStart ? indianDate(estimatedStart) : null, estimatedEnd: estimatedEnd ? indianDate(estimatedEnd) : null, actualStart: actualStart ? indianDate(actualStart) : null, actualEnd: actualEnd ? indianDate(actualEnd) : null } });
      await tx.auditLog.create({ data: { organizationId: user.organizationId, actorId: user.id, entity: "ProjectStage", entityId: id, action: "SCHEDULE_UPDATE" } });
    });
  } catch (error) { fail(route, error); }
  revalidatePath(route); redirect(`${route}?success=Dates%20saved.`);
}

export async function addProjectStage(form: FormData) {
  const user = await requireUser(); const projectId = val(form, "projectId"), stageId = val(form, "stageId"); const route = `/projects/${projectId}/progress`;
  try {
    if (!["OWNER","PROJECT_MANAGER"].includes(user.role)) throw new Error("Stage editing is not allowed for your role.");
    await assertProjectAccess(user, projectId);
    const stage = await db.constructionStage.findFirst({ where: { id: stageId, organizationId: user.organizationId, active: true } });
    if (!stage) throw new Error("Stage not found.");
    await db.$transaction(async tx => {
      await tx.projectStage.create({ data: { organizationId: user.organizationId, projectId, stageId } });
      const all = await tx.projectStage.findMany({ where: { projectId, organizationId: user.organizationId }, include: { stage: { select: { name: true, sortOrder: true } } } });
      all.sort((a,b)=>a.stage.sortOrder-b.stage.sortOrder);
      await tx.project.update({ where: { id: projectId }, data: { completionPercent: overallProgress(all.map(item=>item.completionPercent)), currentStage: all.find(item=>item.completionPercent<100)?.stage.name ?? null } });
      await tx.auditLog.create({ data: { organizationId: user.organizationId, actorId: user.id, entity: "ProjectStage", entityId: `${projectId}:${stageId}`, action: "ADD" } });
    });
  } catch (error) { fail(route, error); }
  revalidatePath(route); revalidatePath(`/projects/${projectId}`); redirect(`${route}?success=Stage%20added%20to%20site.`);
}

export async function createStageTemplate(form: FormData) {
  const user = await requireUser(); const route = "/settings/stages";
  try {
    if (user.role !== "OWNER") throw new Error("Only owners can manage stages.");
    const name = val(form, "name");
    if (name.length < 2 || name.length > 100) throw new Error("Enter a stage name (2–100 characters).");
    await db.$transaction(async tx => {
      const last = await tx.constructionStage.findFirst({ where: { organizationId: user.organizationId }, orderBy: { sortOrder: "desc" } });
      const stage = await tx.constructionStage.create({ data: { organizationId: user.organizationId, name, sortOrder: (last?.sortOrder ?? 0) + 10 } });
      await tx.auditLog.create({ data: { organizationId: user.organizationId, actorId: user.id, entity: "ConstructionStage", entityId: stage.id, action: "CREATE" } });
    });
  } catch (error) { fail(route, error); }
  revalidatePath(route); redirect(`${route}?success=Stage%20added.`);
}

export async function updateStageTemplate(form: FormData) {
  const user = await requireUser(); const route = "/settings/stages";
  try {
    if (user.role !== "OWNER") throw new Error("Only owners can manage stages.");
    const id = val(form, "id"), name = val(form, "name"), sortOrder = Number(val(form, "sortOrder"));
    if (name.length < 2 || name.length > 100 || !Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 9999) throw new Error("Check stage name and order.");
    const stage = await db.constructionStage.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!stage) throw new Error("Stage not found.");
    await db.$transaction(async tx => {
      await tx.constructionStage.update({ where: { id }, data: { name, sortOrder, active: val(form, "active") === "on" } });
      if (name !== stage.name) await tx.project.updateMany({ where: { organizationId: user.organizationId, currentStage: stage.name, stages: { some: { stageId: id } } }, data: { currentStage: name } });
      await tx.auditLog.create({ data: { organizationId: user.organizationId, actorId: user.id, entity: "ConstructionStage", entityId: id, action: "UPDATE", before: { name: stage.name, sortOrder: stage.sortOrder, active: stage.active } } });
    });
  } catch (error) { fail(route, error); }
  revalidatePath(route); redirect(`${route}?success=Stage%20updated.`);
}

export async function uploadSitePhoto(form: FormData) {
  const user = await requireUser(); const projectId = val(form, "projectId"); const route = `/projects/${projectId}/photos`;
  const stored: { key: string; provider: "s3" | "local" }[] = [];
  try {
    await ensureEditor(user, projectId);
    const files = form.getAll("photos");
    if (!files.length || files.length > 4 || files.some(file => !(file instanceof File) || !file.size || file.size > 8 * 1024 * 1024)) throw new Error("Choose 1–4 photos, up to 8 MB each.");
    const date = val(form, "date"), stageId = val(form, "projectStageId"), caption = val(form, "caption");
    if (caption.length > 300) throw new Error("Caption must be at most 300 characters.");
    let dailyReportId: string | null = null;
    const siteDate = date ? indianDate(daySchema.parse(date)) : null;
    if (date) {
      const report = await db.dailySiteReport.findUnique({ where: { projectId_date: { projectId, date: siteDate! } } });
      dailyReportId = report?.id ?? null;
    }
    if (stageId && !(await db.projectStage.findFirst({ where: { id: stageId, projectId, organizationId: user.organizationId } }))) throw new Error("Stage not found on this site.");
    const uploads: { key: string; provider: "s3" | "local"; mime: string; size: number }[] = [];
    for (const file of files as File[]) {
      const bytes = new Uint8Array(await file.arrayBuffer()); const type = photoType(bytes);
      if (!type) throw new Error("Use JPEG, PNG or WebP photos.");
      const saved = await savePhoto(user.organizationId, projectId, bytes, type.mime, type.ext);
      stored.push(saved);
      uploads.push({ ...saved, mime: type.mime, size: bytes.length });
    }
    await db.$transaction(async tx => {
      for (const upload of uploads) {
        const photo = await tx.sitePhoto.create({ data: { organizationId: user.organizationId, projectId, dailyReportId, siteDate, projectStageId: stageId || null, uploadedById: user.id, storageKey: upload.key, storageProvider: upload.provider, mimeType: upload.mime, sizeBytes: upload.size, caption: optional(caption) } });
        await tx.auditLog.create({ data: { organizationId: user.organizationId, actorId: user.id, entity: "SitePhoto", entityId: photo.id, action: "CREATE" } });
      }
    });
  } catch (error) { await Promise.all(stored.map(item=>removePhoto(item.key, item.provider).catch(() => {}))); fail(route, error); }
  revalidatePath(route); revalidatePath(`/projects/${projectId}/timeline`); redirect(`${route}?success=Photos%20uploaded.`);
}
