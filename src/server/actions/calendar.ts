"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { parseCalendarText, type DetectedEvent } from "@/lib/calendar-parse";
import { requireRole } from "../session";
import { canAccessClass, isUuid } from "../access";
import { canManageTeam } from "../team";
import { claudeAvailable } from "../ai/claude";
import { claudeReadCalendar } from "../ai/calendar";
import { audit } from "../audit";

const MAX = 10 * 1024 * 1024;

export type ExtractResult = { ok: true; events: DetectedEvent[]; method: "ai" | "local"; note?: string } | { ok: false; error: string };

async function pdfText(buf: Uint8Array) {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(buf);
  const { text } = await extractText(pdf, { mergePages: true });
  return Array.isArray(text) ? text.join("\n") : text;
}

/**
 * Lê o calendário enviado (PDF, foto ou texto) e devolve as datas encontradas para revisão.
 * Nada é salvo aqui: quem enviou confere e escolhe o que entra.
 */
export async function extractCalendarAction(form: FormData): Promise<ExtractResult> {
  const ctx = await requireRole("teacher", "coordinator", "admin");
  const year = Number(form.get("year")) || new Date().getFullYear();
  const pasted = String(form.get("text") ?? "").trim();
  const file = form.get("file");
  const ai = claudeAvailable(ctx.school.aiEnabled);

  let text = pasted;
  let image: { mime: string; base64: string } | null = null;
  let pdfBase64: string | null = null;

  if (file instanceof File && file.size > 0) {
    if (file.size > MAX) return { ok: false, error: "O arquivo passa de 10 MB." };
    const buf = new Uint8Array(await file.arrayBuffer());
    const name = file.name.toLowerCase();
    if (file.type === "application/pdf" || name.endsWith(".pdf")) {
      try {
        text = await pdfText(buf);
      } catch {
        text = "";
      }
      if (text.replace(/\s/g, "").length < 40) pdfBase64 = Buffer.from(buf).toString("base64");
    } else if (/^image\/(png|jpe?g|webp|gif)$/.test(file.type)) {
      image = { mime: file.type === "image/jpg" ? "image/jpeg" : file.type, base64: Buffer.from(buf).toString("base64") };
    } else if (file.type.startsWith("text/") || /\.(txt|csv|tsv)$/.test(name)) {
      text = new TextDecoder("utf-8").decode(buf);
    } else {
      return { ok: false, error: "Envie o calendário em PDF, foto (JPG ou PNG) ou texto. Planilhas e documentos do Word: salve como PDF." };
    }
  }

  if ((image || pdfBase64) && !ai)
    return {
      ok: false,
      error: image
        ? "Para ler fotos do calendário, ative a leitura assistida em Ajustes. Ou cole o texto do calendário."
        : "Este PDF é uma imagem escaneada. Ative a leitura assistida em Ajustes, envie a versão com texto ou cole o texto do calendário.",
    };
  if (!image && !pdfBase64 && !text) return { ok: false, error: "Envie um arquivo ou cole o texto do calendário." };

  if (ai) {
    const viaAi = await claudeReadCalendar(image ? { kind: "image", ...image } : pdfBase64 ? { kind: "pdf", base64: pdfBase64 } : { kind: "text", text }, year);
    if (viaAi && viaAi.length) {
      await audit(ctx, "calendar.extract", "school", ctx.school.id, { method: "ai", found: viaAi.length });
      return { ok: true, events: viaAi, method: "ai" };
    }
    if (image || pdfBase64) return { ok: false, error: "Não consegui ler as datas desta imagem. Tente uma foto mais nítida ou cole o texto." };
  }
  const events = parseCalendarText(text, year);
  await audit(ctx, "calendar.extract", "school", ctx.school.id, { method: "local", found: events.length });
  if (!events.length) return { ok: false, error: "Não encontrei datas neste arquivo. Confira se é o calendário escolar ou cole o texto." };
  return { ok: true, events, method: "local" };
}

const eventSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  title: z.string().trim().min(2).max(140),
  kind: z.enum(["feriado", "recesso", "inicio_aulas", "fim_aulas", "inicio_bimestre", "fim_bimestre", "reuniao", "conselho", "avaliacao", "evento", "outro"]),
  visibleToFamilies: z.boolean(),
});
const saveSchema = z.object({
  scope: z.enum(["school", "classes"]),
  classIds: z.array(z.string().uuid()).max(30).optional(),
  source: z.enum(["import", "manual"]).default("import"),
  events: z.array(eventSchema).min(1).max(300),
});

/** Grava as datas escolhidas: para a escola toda (gestão) ou para as turmas do professor. */
export async function saveCalendarEventsAction(input: z.input<typeof saveSchema>) {
  const ctx = await requireRole("teacher", "coordinator", "admin");
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Confira as datas e os títulos." };
  const d = parsed.data;
  let targets: (string | null)[] = [null];
  if (d.scope === "school") {
    if (!(await canManageTeam(ctx))) return { ok: false as const, error: "Só a gestão publica datas para a escola toda. Escolha suas turmas." };
  } else {
    const ids = d.classIds ?? [];
    if (!ids.length) return { ok: false as const, error: "Escolha pelo menos uma turma." };
    for (const id of ids) if (!(await canAccessClass(ctx, id))) return { ok: false as const, error: "Turma não encontrada." };
    targets = ids;
  }
  const db = await getDb();
  const rows = targets.flatMap((classId) =>
    d.events.map((e) => ({
      schoolId: ctx.school.id,
      classId,
      date: e.date,
      endDate: e.endDate && e.endDate > e.date ? e.endDate : null,
      title: e.title,
      kind: e.kind,
      visibleToFamilies: e.visibleToFamilies,
      source: d.source,
      createdById: ctx.user.id,
    })),
  );
  await db.insert(schema.calendarEvents).values(rows);
  await audit(ctx, "calendar.save", "school", ctx.school.id, { count: rows.length, scope: d.scope });
  revalidatePath("/calendario");
  revalidatePath("/hoje");
  return { ok: true as const, count: d.events.length };
}

export async function deleteCalendarEventAction(id: string) {
  const ctx = await requireRole("teacher", "coordinator", "admin");
  if (!isUuid(id)) return { ok: false as const };
  const db = await getDb();
  const [ev] = await db.select().from(schema.calendarEvents).where(and(eq(schema.calendarEvents.id, id), eq(schema.calendarEvents.schoolId, ctx.school.id)));
  if (!ev) return { ok: false as const };
  const mine = ev.createdById === ctx.user.id;
  if (!mine && !(await canManageTeam(ctx))) return { ok: false as const };
  await db.delete(schema.calendarEvents).where(eq(schema.calendarEvents.id, id));
  await audit(ctx, "calendar.delete", "calendar_event", id);
  revalidatePath("/calendario");
  return { ok: true as const };
}
