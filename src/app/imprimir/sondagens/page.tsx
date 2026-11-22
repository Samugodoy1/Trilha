import type { Metadata } from "next";
import { requireRole } from "@/server/session";
import { getCoordinationOverview } from "@/server/queries/coordination";
import { PrintSection, PrintShell, PrintTable } from "@/components/print/print-shell";
import { formatDay } from "@/lib/format";

export const metadata: Metadata = { title: "Imprimir panorama de sondagens" };

/** Panorama da escola: a última sondagem de cada modelo, por turma — sem nomes e sem ranking. */
export default async function PrintOverview() {
  const ctx = await requireRole("teacher", "coordinator", "admin");
  const d = await getCoordinationOverview(ctx);
  const byTemplate = new Map<string, { className: string; appliedOn: string; levels: { key: string; short: string; label: string; count: number }[] }[]>();
  for (const c of d.distributions)
    for (const it of c.items) byTemplate.set(it.templateName, [...(byTemplate.get(it.templateName) ?? []), { className: c.className, appliedOn: it.appliedOn, levels: it.levels }]);

  return (
    <PrintShell
      school={ctx.school.name}
      title="Panorama das sondagens"
      subtitle={`Última sondagem de cada modelo, por turma${d.term ? ` · ${d.term.name}` : ""}. Turmas em ordem de ano, sem identificação de crianças.`}
      back={ctx.membership.role === "teacher" ? "/sondagens" : "/coordenacao"}
      confidential={false}
    >
      {byTemplate.size === 0 && <p className="text-[10pt] text-black/60">Ainda não há sondagens registradas.</p>}
      {[...byTemplate.entries()].map(([name, rows]) => {
        const levels = rows[0].levels;
        return (
          <PrintSection key={name} title={name}>
            <PrintTable
              head={["Turma", "Aplicada em", ...levels.map((l) => l.short ?? l.key), "Total"]}
              align={["left", "left", ...levels.map(() => "center" as const), "center"]}
              rows={rows.map((r) => {
                const total = r.levels.reduce((a, l) => a + l.count, 0);
                return [r.className, formatDay(r.appliedOn), ...r.levels.map((l) => (total ? `${l.count} (${Math.round((l.count / total) * 100)}%)` : "—")), total];
              })}
            />
            <p className="mt-1.5 text-[8.5pt] text-black/60">{levels.map((l) => `${l.short ?? l.key}: ${l.label}`).join(" · ")}</p>
          </PrintSection>
        );
      })}
    </PrintShell>
  );
}
