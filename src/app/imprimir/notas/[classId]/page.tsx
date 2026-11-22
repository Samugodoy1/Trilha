import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq, inArray, isNotNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireRole } from "@/server/session";
import { assertClass, isUuid, pageGuard } from "@/server/access";
import { displayName, getClassStudents, getCurrentTerm, getTerms } from "@/server/queries/common";
import { PrintSection, PrintShell, PrintTable } from "@/components/print/print-shell";
import { formatScore } from "@/lib/format";

export const metadata: Metadata = { title: "Imprimir mapa de notas" };

/** Média do bimestre: ponderada, na escala de 0 a 10; a recuperação substitui se for maior. */
function average(list: { score: number | null; max: number; weight: number; recovery: boolean }[]) {
  const regular = list.filter((g) => g.score !== null && !g.recovery);
  if (!regular.length) return null;
  const w = regular.reduce((a, g) => a + g.weight, 0);
  const avg = regular.reduce((a, g) => a + (g.score! / g.max) * 10 * g.weight, 0) / w;
  const rec = list.find((g) => g.recovery && g.score !== null);
  return rec ? Math.max(avg, (rec.score! / rec.max) * 10) : avg;
}

export default async function PrintGrades({ params, searchParams }: { params: Promise<{ classId: string }>; searchParams: Promise<{ bimestre?: string }> }) {
  const [{ classId }, sp] = await Promise.all([params, searchParams]);
  if (!isUuid(classId)) notFound();
  const ctx = await requireRole("teacher", "coordinator", "admin");
  const cls = await pageGuard(() => assertClass(ctx, classId));
  const db = await getDb();
  const terms = await getTerms(ctx.school.id, cls.academicYearId);
  const current = await getCurrentTerm(ctx.school.id);
  // Sem bimestre escolhido: o último que já tem notas lançadas (o atual pode ainda estar vazio)
  const graded = await db
    .selectDistinct({ termId: schema.gradeItems.termId })
    .from(schema.gradeItems)
    .innerJoin(schema.grades, eq(schema.grades.gradeItemId, schema.gradeItems.id))
    .where(and(eq(schema.gradeItems.classId, classId), isNotNull(schema.grades.score)));
  const lastGraded = [...terms].reverse().find((t) => graded.some((g) => g.termId === t.id));
  const term = terms.find((t) => t.id === sp.bimestre) ?? lastGraded ?? terms.find((t) => t.id === current?.id) ?? terms.at(-1);
  if (!term) notFound();

  const items = await db
    .select({ g: schema.gradeItems, subject: schema.subjects.name })
    .from(schema.gradeItems)
    .leftJoin(schema.subjects, eq(schema.subjects.id, schema.gradeItems.subjectId))
    .where(and(eq(schema.gradeItems.classId, classId), eq(schema.gradeItems.termId, term.id)))
    .orderBy(asc(schema.subjects.name), asc(schema.gradeItems.date));
  const numeric = items.filter((i) => i.g.kind === "numeric");
  const grades = numeric.length ? await db.select().from(schema.grades).where(inArray(schema.grades.gradeItemId, numeric.map((i) => i.g.id))) : [];
  const students = await getClassStudents(classId);
  const subjects = [...new Set(numeric.map((i) => i.subject ?? "Geral"))];
  const single = subjects.length === 1;
  const scoreOf = (itemId: string, studentId: string) => {
    const g = grades.find((x) => x.gradeItemId === itemId && x.studentId === studentId);
    return g?.score !== null && g?.score !== undefined ? Number(g.score) : null;
  };
  const avgOf = (studentId: string, subject: string) =>
    average(numeric.filter((i) => (i.subject ?? "Geral") === subject).map((i) => ({ score: scoreOf(i.g.id, studentId), max: Number(i.g.maxScore ?? 10), weight: Number(i.g.weight), recovery: i.g.isRecovery })));

  const head = single ? ["Nº", "Aluno", ...numeric.map((i) => `${i.g.title}${Number(i.g.weight) !== 1 ? ` (peso ${Number(i.g.weight)})` : ""}`), "Média"] : ["Nº", "Aluno", ...subjects, "Média geral"];
  const rows = students.map((s, n) => {
    if (single) {
      const avg = avgOf(s.id, subjects[0]);
      return [n + 1, displayName(s), ...numeric.map((i) => formatScore(scoreOf(i.g.id, s.id))), <strong key="m" className={avg !== null && avg < 6 ? "underline" : undefined}>{avg !== null ? formatScore(avg) : "—"}</strong>];
    }
    const avgs = subjects.map((sub) => avgOf(s.id, sub));
    const valid = avgs.filter((a): a is number => a !== null);
    const overall = valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : null;
    return [n + 1, displayName(s), ...avgs.map((a, j) => (a !== null ? <span key={j} className={a < 6 ? "underline" : undefined}>{formatScore(a)}</span> : "—")), <strong key="g">{overall !== null ? formatScore(overall) : "—"}</strong>];
  });
  const classAvgs = subjects.map((sub) => {
    const v = students.map((s) => avgOf(s.id, sub)).filter((a): a is number => a !== null);
    return { sub, avg: v.length ? v.reduce((a, b) => a + b, 0) / v.length : null, below: v.filter((a) => a < 6).length };
  });

  return (
    <PrintShell school={ctx.school.name} title={`Mapa de notas — ${term.name}`} subtitle={`${cls.name} · ${students.length} alunos · notas de 0 a 10`} back={`/turmas/${classId}?aba=avaliacoes`}>
      <nav className="no-print mb-4 flex flex-wrap gap-2 text-[10pt]">
        {terms.map((t) => (
          <Link key={t.id} href={`/imprimir/notas/${classId}?bimestre=${t.id}`} className={`rounded-full px-3 py-1 ${t.id === term.id ? "bg-black text-white" : "bg-black/5"}`}>
            {t.name}
          </Link>
        ))}
      </nav>
      {numeric.length === 0 ? (
        <p className="text-[10pt] text-black/60">Nenhuma avaliação com nota lançada neste bimestre.</p>
      ) : (
        <>
          <PrintSection title="Notas por aluno">
            <PrintTable head={head} rows={rows} align={["right", "left", ...head.slice(2).map(() => "center" as const)]} />
            <p className="mt-2 text-[8.5pt] text-black/60">Médias abaixo de 6,0 aparecem sublinhadas. Média ponderada pelo peso de cada avaliação; a recuperação substitui a média quando é maior.</p>
          </PrintSection>
          <PrintSection title="Resumo da turma">
            <PrintTable
              head={["Componente", "Média da turma", "Abaixo de 6,0"]}
              align={["left", "center", "center"]}
              rows={classAvgs.map((c) => [c.sub, c.avg !== null ? formatScore(c.avg) : "—", c.below])}
            />
          </PrintSection>
        </>
      )}
    </PrintShell>
  );
}
