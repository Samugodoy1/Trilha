"use server";

import { redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { getAuthUser, switchMembership, getSession, homeFor } from "../session";
import { audit } from "../audit";
import { canManageTeam } from "../team";

const LEVELS = (labels: [string, string, string][]) =>
  labels.map(([label, short, family], i) => ({ key: `${short}${i}`, short, label, description: label, familyDescription: family }));

/** Ajusta o período letivo: bimestres ou trimestres, com datas de início e fim do ano. */
export async function configureTermsAction(input: { structure: "bimestre" | "trimestre"; startsOn: string; endsOn: string }) {
  const ctx = await getSession();
  if (!ctx) redirect("/entrar");
  const parsed = z.object({ structure: z.enum(["bimestre", "trimestre"]), startsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), endsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).safeParse(input);
  if (!parsed.success || parsed.data.startsOn >= parsed.data.endsOn) return { ok: false, error: "Confira as datas." };
  // O calendário é da escola: só quem administra a equipe define.
  if (!(await canManageTeam(ctx))) return { ok: false, error: "Só a gestão define o período letivo." };
  const db = await getDb();
  const [ay] = await db.select().from(schema.academicYears).where(eq(schema.academicYears.schoolId, ctx.school.id));
  if (!ay) return { ok: false, error: "Ano letivo não encontrado." };
  const terms = await db.select().from(schema.terms).where(eq(schema.terms.academicYearId, ay.id));
  const used = terms.length
    ? await db.select({ id: schema.assessmentRounds.id }).from(schema.assessmentRounds).where(inArray(schema.assessmentRounds.termId, terms.map((t) => t.id))).limit(1)
    : [];
  if (used.length) return { ok: false, error: "Já existem registros neste calendário; ajuste com a gestão." };
  const n = parsed.data.structure === "bimestre" ? 4 : 3;
  const start = new Date(`${parsed.data.startsOn}T12:00:00Z`).getTime();
  const end = new Date(`${parsed.data.endsOn}T12:00:00Z`).getTime();
  const step = (end - start) / n;
  const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
  await db.transaction(async (tx) => {
    await tx.delete(schema.terms).where(eq(schema.terms.academicYearId, ay.id));
    await tx.update(schema.academicYears).set({ startsOn: parsed.data.startsOn, endsOn: parsed.data.endsOn }).where(eq(schema.academicYears.id, ay.id));
    await tx.insert(schema.terms).values(
      Array.from({ length: n }, (_, i) => ({
        schoolId: ctx.school.id,
        academicYearId: ay.id,
        ordinal: i + 1,
        name: `${i + 1}º ${parsed.data.structure}`,
        startsOn: iso(start + step * i + (i ? 86_400_000 : 0)),
        endsOn: iso(start + step * (i + 1)),
      })),
    );
  });
  return { ok: true };
}

export async function finishOnboardingAction() {
  const ctx = await getSession();
  if (!ctx) redirect("/entrar");
  const db = await getDb();
  await db.update(schema.memberships).set({ onboardedAt: new Date() }).where(and(eq(schema.memberships.userId, ctx.user.id), eq(schema.memberships.schoolId, ctx.school.id)));
  await audit(ctx, "onboarding.finish", "membership", ctx.membership.id);
  return { ok: true as const, href: homeFor(ctx.membership.role) };
}
