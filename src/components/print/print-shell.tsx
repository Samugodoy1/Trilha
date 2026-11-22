import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { BrandMark } from "@/components/brand";
import { PrintButton } from "./print-button";

/**
 * Folha A4 para imprimir ou salvar em PDF: cabeçalho da escola, título, data de emissão
 * e, só na tela, a barra com Voltar e Imprimir.
 */
export function PrintShell({
  school,
  title,
  subtitle,
  back,
  confidential = true,
  children,
}: {
  school: string;
  title: string;
  subtitle?: string;
  back: string;
  confidential?: boolean;
  children: React.ReactNode;
}) {
  const issued = new Date().toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });
  return (
    <div className="min-h-dvh bg-surface-2 print:bg-white">
      <div className="no-print sticky top-0 z-10 material-chrome pt-safe shadow-[inset_0_-0.5px_0_var(--separator)]">
        <div className="mx-auto flex h-12 max-w-[210mm] items-center justify-between px-4">
          <Link href={back} className="flex items-center gap-0.5 text-body text-accent">
            <ChevronLeft aria-hidden className="size-5" strokeWidth={2.4} />
            Voltar
          </Link>
          <PrintButton />
        </div>
      </div>
      <article className="print-sheet mx-auto my-6 max-w-[210mm] bg-white px-[14mm] py-[12mm] text-[11pt] leading-[1.4] text-black shadow-e2 print:my-0 print:max-w-none print:px-0 print:py-0 print:shadow-none">
        <header className="mb-6 flex items-start justify-between gap-6 border-b border-black/15 pb-4">
          <div className="min-w-0">
            <p className="text-[9pt] font-semibold tracking-[0.04em] text-black/60 uppercase">{school}</p>
            <h1 className="mt-1 text-[17pt] leading-tight font-bold tracking-[-0.01em]">{title}</h1>
            {subtitle && <p className="mt-0.5 text-[10pt] text-black/70">{subtitle}</p>}
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1 text-right text-[8.5pt] text-black/55">
            <span className="flex items-center gap-1.5 font-semibold text-black/70">
              <BrandMark className="size-4" /> Trilha
            </span>
            <span>Emitido em {issued}</span>
          </div>
        </header>
        {children}
        {confidential && (
          <footer className="mt-8 border-t border-black/10 pt-3 text-[8pt] text-black/50">
            Documento escolar com dados de crianças e adolescentes. Uso interno da escola, conforme a LGPD — não compartilhe fora da equipe e das famílias responsáveis.
          </footer>
        )}
      </article>
    </div>
  );
}

/** Tabela de impressão: linhas finas, cabeçalho repetido em cada página. */
export function PrintTable({ head, rows, align }: { head: React.ReactNode[]; rows: React.ReactNode[][]; align?: ("left" | "center" | "right")[] }) {
  return (
    <table className="w-full border-collapse text-[9.5pt]">
      <thead className="[display:table-header-group]">
        <tr>
          {head.map((h, i) => (
            <th key={i} className="border-b border-black/40 px-1.5 py-1.5 text-left text-[8.5pt] font-semibold text-black/70" style={{ textAlign: align?.[i] ?? "left" }}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="break-inside-avoid border-b border-black/10">
            {r.map((c, j) => (
              <td key={j} className="px-1.5 py-1 align-top tabular-nums" style={{ textAlign: align?.[j] ?? "left" }}>
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function PrintSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-6 break-inside-avoid-page first:mt-0">
      <h2 className="mb-2 text-[12pt] font-bold">{title}</h2>
      {children}
    </section>
  );
}
