import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireRole } from "@/server/session";
import { isUuid, pageGuard } from "@/server/access";
import { getStudentProfile } from "@/server/queries/student";
import { PrintSection, PrintShell, PrintTable } from "@/components/print/print-shell";
import { formatDay, formatScore } from "@/lib/format";

export const metadata: Metadata = { title: "Imprimir ficha do aluno" };

/** Ficha para conselho de classe: sondagens, notas por bimestre e frequência. Sem registros privados. */
export default async function PrintStudent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const ctx = await requireRole("teacher", "coordinator", "admin");
  const p = await pageGuard(() => getStudentProfile(ctx, id));
  const { student, current } = p;
  const terms = [...new Map(p.grades.map((g) => [g.termId, { id: g.termId, name: g.termName }])).values()];
  const subjects = [...new Set(p.grades.map((g) => g.subject))];
  const avg = (subject: string, termId: string) => {
    const list = p.grades.filter((g) => g.subject === subject && g.termId === termId && g.kind === "numeric" && g.score !== null);
    const regular = list.filter((g) => !g.isRecovery);
    if (!regular.length) return null;
    const w = regular.reduce((a, g) => a + g.weight, 0);
    const a = regular.reduce((s, g) => s + (g.score! / (g.maxScore ?? 10)) * 10 * g.weight, 0) / w;
    const rec = list.find((g) => g.isRecovery);
    return rec ? Math.max(a, (rec.score! / (rec.maxScore ?? 10)) * 10) : a;
  };

  return (
    <PrintShell
      school={ctx.school.name}
      title={student.name}
      subtitle={[current?.name, current?.number ? `nº ${current.number}` : null, student.birthDate ? `nascimento ${formatDay(student.birthDate)}` : null].filter(Boolean).join(" · ")}
      back={`/alunos/${id}`}
    >
      {p.series.length > 0 && (
        <PrintSection title="Sondagens">
          <PrintTable
            head={["Modelo", "Sondagem", "Data", "Nível"]}
            rows={p.series.flatMap((s) => s.points.map((pt) => [s.name, pt.termName, formatDay(pt.appliedOn), pt.absent ? "Ausente" : pt.levelKey ? `${s.scale[pt.levelIndex]?.short ?? pt.levelKey} — ${pt.levelLabel}` : "—"]))}
          />
        </PrintSection>
      )}

      {subjects.length > 0 && (
        <PrintSection title="Notas por bimestre (0 a 10)">
          <PrintTable
            head={["Componente", ...terms.map((t) => t.name)]}
            align={["left", ...terms.map(() => "center" as const)]}
            rows={subjects.map((s) => [s, ...terms.map((t) => formatScore(avg(s, t.id)))])}
          />
        </PrintSection>
      )}

      {p.attendance.length > 0 && (
        <PrintSection title="Frequência">
          <PrintTable
            head={["Período", "Dias registrados", "Faltas", "Justificadas", "Presença"]}
            align={["left", "center", "center", "center", "center"]}
            rows={p.attendance.map((a) => [a.termName, a.total, a.absences, a.justified, a.rate !== null ? `${Math.round(a.rate * 100)}%` : "—"])}
          />
        </PrintSection>
      )}

      <PrintSection title="Observações do conselho">
        <div className="h-[38mm] rounded-[6px] border border-black/20" />
      </PrintSection>
    </PrintShell>
  );
}
