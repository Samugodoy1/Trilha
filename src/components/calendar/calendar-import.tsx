"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarRange, Check, Eye, EyeOff, FileUp, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TextArea } from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/cn";
import { extractCalendarAction, saveCalendarEventsAction } from "@/server/actions/calendar";
import { calendarKindLabel, calendarKindTint, type CalendarKind, type DetectedEvent } from "@/lib/calendar-parse";

type Row = DetectedEvent & { keep: boolean; visibleToFamilies: boolean };

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const short = (iso: string) => {
  const [, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1].slice(0, 3)}`;
};

/**
 * Envio do calendário escolar: o Trilha lê o arquivo, encontra as datas e mostra para
 * conferir — como uma lista do Lembretes — antes de qualquer coisa ser salva.
 */
export function CalendarImport({
  scope,
  classes = [],
  compact,
  onSaved,
}: {
  scope: "school" | "classes";
  classes?: { id: string; name: string }[];
  compact?: boolean;
  onSaved?: (count: number) => void;
}) {
  const [stage, setStage] = useState<"pick" | "review" | "saved">("pick");
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("");
  const [pasting, setPasting] = useState(false);
  const year = new Date().getFullYear();
  const [rows, setRows] = useState<Row[]>([]);
  const [method, setMethod] = useState<"ai" | "local">("local");
  const [targets, setTargets] = useState<string[]>(classes.map((c) => c.id));
  const [saved, setSaved] = useState(0);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const router = useRouter();
  const chosen = rows.filter((r) => r.keep);

  const byMonth = useMemo(() => {
    const m = new Map<string, { row: Row; i: number }[]>();
    rows.forEach((row, i) => {
      const k = row.date.slice(0, 7);
      m.set(k, [...(m.get(k) ?? []), { row, i }]);
    });
    return [...m.entries()];
  }, [rows]);

  const update = (i: number, patch: Partial<Row>) => setRows((l) => l.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  if (stage === "saved")
    return (
      <div className="flex flex-col items-center rounded-[20px] bg-surface-2 px-5 py-8 text-center dark:bg-surface">
        <span className="flex size-12 items-center justify-center rounded-full bg-[var(--positive)] text-white">
          <Check aria-hidden className="size-6" strokeWidth={3} />
        </span>
        <p className="mt-3 text-headline">{saved === 1 ? "1 data adicionada" : `${saved} datas adicionadas`}</p>
        <p className="mt-1 text-subhead text-label-2">Já aparecem no calendário, no Hoje e — quando marcadas — na agenda das famílias.</p>
        <button type="button" onClick={() => { setStage("pick"); setFile(null); setText(""); setRows([]); }} className="mt-4 text-subhead font-semibold text-accent">
          Enviar outro arquivo
        </button>
      </div>
    );

  if (stage === "review")
    return (
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-headline">{rows.length === 1 ? "1 data encontrada" : `${rows.length} datas encontradas`}</p>
            <p className="flex items-center gap-1 text-footnote text-label-2">
              {method === "ai" && <Sparkles aria-hidden className="size-3.5 text-[var(--notes)]" strokeWidth={2.4} />}
              {method === "ai" ? "Lidas com a leitura assistida. Confira antes de salvar." : "Confira antes de salvar. Desmarque o que não for importante."}
            </p>
          </div>
          <button type="button" onClick={() => setStage("pick")} className="shrink-0 text-subhead font-medium text-accent">
            Trocar arquivo
          </button>
        </div>

        <div className={cn("overflow-y-auto rounded-xl bg-surface shadow-e1 dark:bg-surface", compact ? "max-h-[46vh]" : "max-h-[60vh]")}>
          {byMonth.map(([month, list]) => (
            <section key={month}>
              <h4 className="sticky top-0 z-[1] bg-surface/95 px-4 pt-3 pb-1 text-footnote font-semibold text-label-2 uppercase backdrop-blur">
                {MONTHS[Number(month.slice(5)) - 1]} {month.slice(0, 4)}
              </h4>
              <ul>
                {list.map(({ row, i }, k) => (
                  <li key={i} className="flex items-start gap-3 pl-4">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={row.keep}
                      aria-label={`Incluir ${row.title}`}
                      onClick={() => update(i, { keep: !row.keep })}
                      className={cn("mt-3 flex size-[22px] shrink-0 items-center justify-center rounded-full border-[1.5px] transition-colors", row.keep ? "border-transparent bg-accent text-white" : "border-label-3")}
                    >
                      {row.keep && <Check aria-hidden className="size-3.5" strokeWidth={3.2} />}
                    </button>
                    <div className={cn("min-w-0 flex-1 py-2.5 pr-3", k < list.length - 1 && "shadow-[inset_0_-0.5px_0_var(--separator)]", !row.keep && "opacity-45")}>
                      <input
                        value={row.title}
                        onChange={(e) => update(i, { title: e.target.value })}
                        aria-label="Título"
                        className="w-full bg-transparent text-body outline-none"
                      />
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-footnote text-label-2">
                        <span className="tabular-nums">
                          {short(row.date)}
                          {row.endDate ? ` a ${short(row.endDate)}` : ""}
                        </span>
                        <label className="relative flex items-center gap-1.5">
                          <span className="size-2 rounded-full" style={{ background: calendarKindTint[row.kind] }} />
                          <select
                            value={row.kind}
                            onChange={(e) => update(i, { kind: e.target.value as CalendarKind })}
                            aria-label="Tipo"
                            className="appearance-none bg-transparent pr-1 font-medium text-label outline-none"
                          >
                            {Object.entries(calendarKindLabel).map(([k, v]) => (
                              <option key={k} value={k}>
                                {v}
                              </option>
                            ))}
                          </select>
                        </label>
                        <button
                          type="button"
                          onClick={() => update(i, { visibleToFamilies: !row.visibleToFamilies })}
                          aria-pressed={row.visibleToFamilies}
                          className={cn("flex items-center gap-1 font-medium", row.visibleToFamilies ? "text-family-ink" : "text-label-3")}
                        >
                          {row.visibleToFamilies ? <Eye aria-hidden className="size-3.5" strokeWidth={2.4} /> : <EyeOff aria-hidden className="size-3.5" strokeWidth={2.4} />}
                          {row.visibleToFamilies ? "Famílias veem" : "Só a escola"}
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        {scope === "classes" && classes.length > 1 && (
          <div>
            <p className="mb-1.5 text-footnote font-medium text-label-2">Para quais turmas</p>
            <div className="flex flex-wrap gap-2">
              {classes.map((c) => {
                const on = targets.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setTargets((t) => (on ? t.filter((x) => x !== c.id) : [...t, c.id]))}
                    className={cn("h-8 rounded-full px-3 text-subhead font-semibold", on ? "bg-accent text-on-accent" : "bg-fill text-label")}
                  >
                    {c.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <Button
          size="lg"
          loading={pending}
          disabled={!chosen.length || (scope === "classes" && !targets.length)}
          onClick={() =>
            start(async () => {
              const r = await saveCalendarEventsAction({
                scope,
                classIds: scope === "classes" ? targets : undefined,
                events: chosen.map(({ date, endDate, title, kind, visibleToFamilies }) => ({ date, endDate, title, kind, visibleToFamilies })),
              });
              if (!r.ok) return toast({ title: r.error, tone: "error" });
              setSaved(r.count);
              setStage("saved");
              onSaved?.(r.count);
              router.refresh();
            })
          }
        >
          {chosen.length === 1 ? "Adicionar 1 data" : `Adicionar ${chosen.length} datas`}
        </Button>
      </div>
    );

  return (
    <div className="space-y-3">
      {!pasting ? (
        <button
          type="button"
          onClick={() => input.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) setFile(f);
          }}
          className="flex w-full flex-col items-center rounded-[20px] border-[1.5px] border-dashed border-separator-strong bg-surface-2/60 px-5 py-8 text-center outline-none hover:bg-fill/40 focus-visible:ring-2 focus-visible:ring-accent dark:bg-surface"
        >
          <span className="flex size-12 items-center justify-center rounded-[14px] bg-[linear-gradient(160deg,#FFB340,#FF8A00)] text-white">
            {file ? <CalendarRange aria-hidden className="size-6" strokeWidth={2} /> : <FileUp aria-hidden className="size-6" strokeWidth={2} />}
          </span>
          <span className="mt-3 max-w-full truncate text-headline">{file ? file.name : "Escolher o calendário"}</span>
          <span className="mt-0.5 text-footnote text-label-2">{file ? `${Math.round(file.size / 1024)} KB · toque para trocar` : "PDF, foto ou texto · até 10 MB"}</span>
        </button>
      ) : (
        <TextArea label="Texto do calendário" value={text} onChange={(e) => setText(e.target.value)} rows={6} placeholder={"02/02 – Início das aulas\n21/04 – Tiradentes\n13 a 24/07 – Férias"} />
      )}
      <input
        ref={input}
        type="file"
        accept="application/pdf,image/png,image/jpeg,image/webp,text/plain,text/csv,.txt,.csv"
        className="sr-only"
        aria-label="Arquivo do calendário"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) setFile(f);
          e.target.value = "";
        }}
      />
      <button type="button" onClick={() => setPasting((v) => !v)} className="text-subhead font-medium text-accent">
        {pasting ? "Enviar um arquivo" : "Prefiro colar o texto"}
      </button>
      <Button
        size="lg"
        loading={pending}
        disabled={pasting ? text.trim().length < 6 : !file}
        onClick={() =>
          start(async () => {
            const fd = new FormData();
            fd.set("year", String(year));
            if (pasting) fd.set("text", text);
            else if (file) fd.set("file", file);
            const r = await extractCalendarAction(fd);
            if (!r.ok) return toast({ title: r.error, tone: "error" });
            setRows(r.events.map((e) => ({ ...e, keep: true, visibleToFamilies: e.kind !== "conselho" })));
            setMethod(r.method);
            setStage("review");
          })
        }
      >
        {pending ? (
          <span className="flex items-center gap-2">
            <Spinner className="size-4" /> Lendo o calendário…
          </span>
        ) : (
          "Encontrar as datas"
        )}
      </Button>
    </div>
  );
}
