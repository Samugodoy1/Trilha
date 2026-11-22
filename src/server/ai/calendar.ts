import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import * as z from "zod/v4";
import type { DetectedEvent } from "@/lib/calendar-parse";

/**
 * Leitura de calendário escolar com Claude — para fotos e PDFs escaneados, que o leitor
 * local não alcança. O calendário é um documento público da escola: não leva dados de alunos.
 */

const MODEL = "claude-opus-5-5";

const KINDS = ["feriado", "recesso", "inicio_aulas", "fim_aulas", "inicio_bimestre", "fim_bimestre", "reuniao", "conselho", "avaliacao", "evento", "outro"] as const;

const Schema = z.object({
  events: z.array(
    z.object({
      date: z.string().describe("AAAA-MM-DD"),
      endDate: z.string().nullable().describe("AAAA-MM-DD, só quando é um período"),
      title: z.string(),
      kind: z.enum(KINDS),
    }),
  ),
});

const SYSTEM = `Você lê calendários escolares brasileiros e lista as datas importantes.
- Inclua: início e fim das aulas, início e fim de bimestres/trimestres, feriados e pontos facultativos, recessos e férias, reuniões de pais, conselhos de classe, semanas de provas/avaliações, sábados letivos e eventos da escola.
- Não liste dias letivos comuns nem contagens de dias.
- Datas sem ano pertencem ao ano letivo informado.
- Títulos curtos, em português do Brasil, como estão no documento (ex.: "Reunião de pais", "Término do 1º bimestre").
- Períodos (ex.: férias de 13 a 24/07) viram um único item com endDate.
- Se não houver datas legíveis, devolva uma lista vazia. Não invente datas.`;

export async function claudeReadCalendar(input: { kind: "text"; text: string } | { kind: "image"; mime: string; base64: string } | { kind: "pdf"; base64: string }, year: number): Promise<DetectedEvent[] | null> {
  const client = new Anthropic({ timeout: 90_000, maxRetries: 1 });
  const doc: Anthropic.Beta.BetaContentBlockParam =
    input.kind === "text"
      ? { type: "text", text: `Calendário (texto extraído):\n${input.text.slice(0, 60_000)}` }
      : input.kind === "pdf"
        ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: input.base64 } }
        : { type: "image", source: { type: "base64", media_type: input.mime as "image/png" | "image/jpeg" | "image/webp" | "image/gif", data: input.base64 } };
  try {
    const res = await client.beta.messages.parse({
      model: MODEL,
      max_tokens: 12000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: betaZodOutputFormat(Schema) },
      system: SYSTEM,
      messages: [{ role: "user", content: [doc, { type: "text", text: `Ano letivo: ${year}. Liste as datas importantes deste calendário.` }] }],
    });
    if (res.stop_reason === "refusal" || !res.parsed_output) return null;
    const ok = (d: string | null) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null);
    return res.parsed_output.events
      .map((e) => ({ date: ok(e.date)!, endDate: ok(e.endDate), title: e.title.trim(), kind: e.kind }))
      .filter((e) => e.date && e.title.length >= 3)
      .sort((a, b) => a.date.localeCompare(b.date));
  } catch (err) {
    if (err instanceof Anthropic.APIError) console.warn("[ai] calendário: erro da API", err.status);
    else console.warn("[ai] calendário: falha inesperada", err);
    return null;
  }
}
