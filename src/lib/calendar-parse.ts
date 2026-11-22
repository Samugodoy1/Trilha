/**
 * Leitor de calendário escolar em português, sem IA.
 * Entende os formatos mais comuns das secretarias:
 *   "21/04 – Tiradentes", "21/04/2026 Tiradentes", "15 a 19/07 – Recesso",
 *   "12 e 13/03 Avaliações", "7 de setembro – Independência", "de 15 a 26 de julho: férias",
 *   e listas por mês ("MARÇO" numa linha, "08 – Dia da Mulher" nas seguintes).
 */

export type CalendarKind = "feriado" | "recesso" | "inicio_aulas" | "fim_aulas" | "inicio_bimestre" | "fim_bimestre" | "reuniao" | "conselho" | "avaliacao" | "evento" | "outro";

export type DetectedEvent = { date: string; endDate: string | null; title: string; kind: CalendarKind };

const MONTHS: Record<string, number> = {
  janeiro: 1, jan: 1, fevereiro: 2, fev: 2, marco: 3, mar: 3, abril: 4, abr: 4, maio: 5, mai: 5, junho: 6, jun: 6,
  julho: 7, jul: 7, agosto: 8, ago: 8, setembro: 9, set: 9, outubro: 10, out: 10, novembro: 11, nov: 11, dezembro: 12, dez: 12,
};

const strip = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => (m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${y}-${pad(m)}-${pad(d)}` : null);
const fullYear = (y: string | undefined, fallback: number) => (!y ? fallback : y.length === 2 ? 2000 + Number(y) : Number(y));

/** Classifica pelo texto. A ordem importa: o mais específico primeiro. */
export function classify(title: string): CalendarKind {
  const t = strip(title);
  if (/conselho de classe|conselho/.test(t)) return "conselho";
  if (/(inicio|comeco|abertura)\s+(das aulas|do ano letivo|do semestre letivo|letivo)/.test(t)) return "inicio_aulas";
  if (/(termino|fim|encerramento|ultimo dia)\s+(das aulas|do ano letivo|letivo)/.test(t)) return "fim_aulas";
  if (/(inicio|comeco)\s+do\s+\d?\s*º?\s*(bimestre|trimestre)|(inicio|comeco)\s+do\s+(primeiro|segundo|terceiro|quarto)\s+(bimestre|trimestre)/.test(t)) return "inicio_bimestre";
  if (/(termino|fim|encerramento)\s+do\s+\d?\s*º?\s*(bimestre|trimestre)|(termino|fim|encerramento)\s+do\s+(primeiro|segundo|terceiro|quarto)\s+(bimestre|trimestre)/.test(t)) return "fim_bimestre";
  if (/recesso|ferias/.test(t)) return "recesso";
  if (/feriado|ponto facultativo|carnaval|cinzas|paixao|sexta-feira santa|pascoa|tiradentes|dia do trabalho|trabalhador|corpus christi|independencia|aparecida|finados|proclamacao|republica|consciencia negra|natal|confraternizacao|aniversario da cidade/.test(t)) return "feriado";
  if (/reuniao|plantao|entrega de boletins|atendimento aos pais|pais e mestres/.test(t)) return "reuniao";
  if (/prova|avaliac|simulado|recuperac|exame|sarau de leitura|olimpiada/.test(t)) return "avaliacao";
  if (/festa|feira|mostra|passeio|excursao|formatura|apresentac|gincana|jogos|semana d|dia d|dia das|dia do|dia da|aula aberta|culminancia|sabado letivo|reposicao/.test(t)) return "evento";
  return "evento";
}

function cleanTitle(s: string) {
  return s
    .replace(/^[\s\-–—:|•·,.;)(]+|[\s\-–—:|•·,.;(]+$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * Extrai as datas de um texto. `year` é o ano letivo; datas sem ano usam esse.
 * Datas de janeiro de um calendário que começa em fevereiro continuam no mesmo ano.
 */
export function parseCalendarText(text: string, year: number): DetectedEvent[] {
  const out: DetectedEvent[] = [];
  let monthCtx: number | null = null;
  const lines = text
    .replace(/ /g, " ")
    .split(/\r?\n/)
    .flatMap((l) => l.split(/\s{3,}|\t/)) // colunas de tabela viram linhas
    .map((l) => l.trim())
    .filter(Boolean);

  const monthNames = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join("|");
  const reRangeSlash = /(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\s*(?:a|até|ate|-|–|—)\s*(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/i;
  const reRangeShort = /(\d{1,2})\s*(?:a|até|ate|-|–|—|e)\s*(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/i;
  const reSlash = /(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/;
  const reRangeWords = new RegExp(`(\\d{1,2})\\s*(?:de\\s+(${monthNames}))?\\s*(?:a|até|ate|-|–|—|e)\\s*(\\d{1,2})\\s+de\\s+(${monthNames})(?:\\s+de\\s+(\\d{4}))?`, "i");
  const reWords = new RegExp(`(\\d{1,2})(?:º)?\\s+de\\s+(${monthNames})(?:\\s+de\\s+(\\d{4}))?`, "i");
  const reMonthHeader = new RegExp(`^(${monthNames})(?:\\s*(?:de\\s*)?(\\d{4}))?\\s*:?$`, "i");
  const reDayLead = /^(\d{1,2})(?:\s*(?:a|até|ate|-|–|—|e)\s*(\d{1,2}))?\s*(?:[-–—:|•·.)]|\s)\s*(.+)$/i;

  for (const raw of lines) {
    const line = raw.replace(/\s+/g, " ");
    const norm = strip(line);

    const header = norm.match(reMonthHeader);
    if (header) {
      monthCtx = MONTHS[header[1]];
      continue;
    }

    let m: RegExpMatchArray | null;
    let start: string | null = null;
    let end: string | null = null;
    let rest = line;

    if ((m = line.match(reRangeSlash))) {
      start = iso(fullYear(m[3], year), Number(m[2]), Number(m[1]));
      end = iso(fullYear(m[6] ?? m[3], year), Number(m[5]), Number(m[4]));
      rest = line.replace(m[0], " ");
    } else if ((m = line.match(reRangeShort))) {
      const y = fullYear(m[4], year);
      start = iso(y, Number(m[3]), Number(m[1]));
      end = iso(y, Number(m[3]), Number(m[2]));
      rest = line.replace(m[0], " ");
    } else if ((m = line.match(reSlash))) {
      start = iso(fullYear(m[3], year), Number(m[2]), Number(m[1]));
      rest = line.replace(m[0], " ");
    } else if ((m = norm.match(reRangeWords))) {
      const y = m[5] ? Number(m[5]) : year;
      const m2 = MONTHS[m[4]];
      const m1 = m[2] ? MONTHS[m[2]] : m2;
      start = iso(y, m1, Number(m[1]));
      end = iso(y, m2, Number(m[3]));
      rest = line.slice(0, m.index) + " " + line.slice((m.index ?? 0) + m[0].length);
    } else if ((m = norm.match(reWords))) {
      start = iso(m[3] ? Number(m[3]) : year, MONTHS[m[2]], Number(m[1]));
      rest = line.slice(0, m.index) + " " + line.slice((m.index ?? 0) + m[0].length);
    } else if (monthCtx && (m = line.match(reDayLead))) {
      start = iso(year, monthCtx, Number(m[1]));
      end = m[2] ? iso(year, monthCtx, Number(m[2])) : null;
      rest = m[3];
    }

    if (!start) continue;
    // Dia da semana só sai quando é anotação da data — "(segunda)", "seg." —, nunca quando faz parte do nome ("Sexta-feira Santa")
    const title = cleanTitle(
      rest
        .replace(/\(\s*(segunda|terça|terca|quarta|quinta|sexta|sábado|sabado|domingo)(-feira)?\s*\)/gi, " ")
        .replace(/\b(seg|ter|qua|qui|sex|sáb|sab|dom)\.(?=\s|$)/gi, " ")
        .replace(/\(\s*\)/g, "")
        .replace(/^\s*(de|em|no|nos|na|nas)\b\s*[:\-–—]?/i, " "),
    );
    if ((title.match(/\p{L}/gu) ?? []).length < 3) continue;
    if (end && end <= start) end = null;
    out.push({ date: start, endDate: end, title: title.charAt(0).toUpperCase() + title.slice(1), kind: classify(title) });
  }

  // Sem repetições (mesma data e mesmo título)
  const seen = new Set<string>();
  return out
    .filter((e) => {
      const k = `${e.date}|${strip(e.title)}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

export const calendarKindLabel: Record<CalendarKind, string> = {
  feriado: "Feriado",
  recesso: "Recesso",
  inicio_aulas: "Início das aulas",
  fim_aulas: "Fim das aulas",
  inicio_bimestre: "Início de bimestre",
  fim_bimestre: "Fim de bimestre",
  reuniao: "Reunião",
  conselho: "Conselho de classe",
  avaliacao: "Avaliação",
  evento: "Evento",
  outro: "Outro",
};

/** Cor de sistema por tipo de data (pontos e etiquetas). */
export const calendarKindTint: Record<CalendarKind, string> = {
  feriado: "var(--critical)",
  recesso: "var(--warning)",
  inicio_aulas: "var(--positive)",
  fim_aulas: "var(--positive)",
  inicio_bimestre: "var(--accent)",
  fim_bimestre: "var(--accent)",
  reuniao: "var(--family)",
  conselho: "var(--notes)",
  avaliacao: "var(--writing)",
  evento: "var(--math)",
  outro: "#8e8e93",
};
