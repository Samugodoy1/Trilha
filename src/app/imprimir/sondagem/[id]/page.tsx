import type { Metadata } from "next";
import { requireRole } from "@/server/session";
import { pageGuard } from "@/server/access";
import { getRoundForEntry } from "@/server/queries/assessments";
import { PrintSection, PrintShell, PrintTable } from "@/components/print/print-shell";
import { formatDay } from "@/lib/format";

export const metadata: Metadata = { title: "Imprimir sondagem" };

export default async function PrintRound({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireRole("teacher", "coordinator", "admin");
  const d = await pageGuard(() => getRoundForEntry(ctx, id));
  const scale = d.template.scale;
  const idx = (k: string | null | undefined) => (k ? scale.findIndex((l) => l.key === k) : -1);
  const done = d.students.filter((s) => d.results[s.id]?.levelKey || d.results[s.id]?.absent);
  const total = d.students.length;
  const counts = scale.map((l) => d.students.filter((s) => d.results[s.id]?.levelKey === l.key).length);
  const assessed = counts.reduce((a, b) => a + b, 0);
  const advanced = d.students.filter((s) => idx(d.results[s.id]?.levelKey) > idx(d.previous[s.id]) && idx(d.previous[s.id]) >= 0).length;

  return (
    <PrintShell
      school={ctx.school.name}
      title={`${d.template.name} — ${d.term.name}`}
      subtitle={`${d.cls.name} · aplicada em ${formatDay(d.round.appliedOn)} · ${done.length} de ${total} crianças registradas`}
      back={`/sondagens/${d.round.id}`}
    >
      <PrintSection title="Distribuição da turma">
        <PrintTable
          head={["Nível", "Crianças", "%"]}
          align={["left", "right", "right"]}
          rows={[
            ...scale.map((l, i) => [`${l.short ?? l.key} — ${l.label}`, counts[i], assessed ? `${Math.round((counts[i] / assessed) * 100)}%` : "—"]),
            [<strong key="t">Total avaliado</strong>, <strong key="n">{assessed}</strong>, ""],
          ]}
        />
        {advanced > 0 && <p className="mt-2 text-[9.5pt] text-black/70">{advanced} {advanced === 1 ? "criança avançou" : "crianças avançaram"} em relação à sondagem anterior do mesmo modelo.</p>}
      </PrintSection>

      <PrintSection title="Resultado por criança">
        <PrintTable
          head={["Nº", "Criança", "Antes", "Agora", "Observação"]}
          align={["right", "left", "center", "center", "left"]}
          rows={d.students.map((s, i) => {
            const r = d.results[s.id];
            const now = r?.absent ? "Ausente" : r?.levelKey ? (scale[idx(r.levelKey)]?.short ?? r.levelKey) : "—";
            const before = d.previous[s.id] ? (scale[idx(d.previous[s.id])]?.short ?? d.previous[s.id]) : "—";
            const up = idx(r?.levelKey) > idx(d.previous[s.id]) && idx(d.previous[s.id]) >= 0;
            return [i + 1, s.name, before, <span key="n" className={up ? "font-semibold" : undefined}>{now}{up ? " ↑" : ""}</span>, r?.note ?? ""];
          })}
        />
      </PrintSection>

      <PrintSection title="Legenda">
        <dl className="grid grid-cols-1 gap-1 text-[9pt] text-black/75">
          {scale.map((l) => (
            <div key={l.key}>
              <dt className="inline font-semibold">{l.short ?? l.key}</dt> <dd className="inline">— {l.label}: {l.description}</dd>
            </div>
          ))}
        </dl>
      </PrintSection>
    </PrintShell>
  );
}
