import type { Metadata } from "next";
import { CalendarRange, EyeOff } from "lucide-react";
import { requireRole } from "@/server/session";
import { canManageTeam } from "@/server/team";
import { getCalendar } from "@/server/queries/calendar";
import { getClasses } from "@/server/queries/common";
import { isTeacher } from "@/server/access";
import { Page } from "@/components/ui/page";
import { EmptyState } from "@/components/ui/misc";
import { calendarKindLabel, calendarKindTint } from "@/lib/calendar-parse";
import { todayISO } from "@/lib/format";
import { ImportCalendarButton, DeleteEventButton } from "./calendar-ui";

export const metadata: Metadata = { title: "Calendário" };

const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const WEEK = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const dayOf = (iso: string) => new Date(`${iso}T12:00:00-03:00`);

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ passadas?: string }> }) {
  const ctx = await requireRole("teacher", "coordinator", "admin");
  const sp = await searchParams;
  const manager = await canManageTeam(ctx);
  const today = todayISO();
  const showPast = sp.passadas === "1";
  const events = await getCalendar(ctx, { from: showPast ? undefined : today });
  const classes = isTeacher(ctx) ? (await getClasses(ctx)).filter((c) => !c.archived).map((c) => ({ id: c.id, name: c.name })) : [];
  const byMonth = new Map<string, typeof events>();
  for (const e of events) byMonth.set(e.date.slice(0, 7), [...(byMonth.get(e.date.slice(0, 7)) ?? []), e]);

  return (
    <Page
      title="Calendário"
      subtitle={ctx.school.name}
      actions={<ImportCalendarButton scope={manager ? "school" : "classes"} classes={classes} />}
      width="narrow"
    >
      {events.length === 0 ? (
        <EmptyState
          icon={CalendarRange}
          title="Nenhuma data ainda"
          message={manager ? "Envie o calendário escolar em PDF, foto ou texto: o Trilha encontra feriados, reuniões e o fim de cada bimestre." : "Envie o calendário das suas turmas, ou aguarde a gestão publicar o da escola."}
          action={<ImportCalendarButton scope={manager ? "school" : "classes"} classes={classes} variant="filled" />}
        />
      ) : (
        <div className="space-y-8">
          {[...byMonth.entries()].map(([month, list]) => (
            <section key={month} aria-labelledby={`m-${month}`}>
              <h2 id={`m-${month}`} className="mb-2 text-title-3">
                {MONTHS[Number(month.slice(5)) - 1]} <span className="text-label-3">{month.slice(0, 4)}</span>
              </h2>
              <ul className="-mx-5 md:mx-0">
                {list.map((e, i) => {
                  const d = dayOf(e.date);
                  const past = (e.endDate ?? e.date) < today;
                  return (
                    <li key={e.id} className={`flex items-center gap-3.5 pl-5 md:pl-0 ${past ? "opacity-55" : ""}`}>
                      <span className="flex w-11 shrink-0 flex-col items-center">
                        <span className="text-caption-2 font-semibold text-label-2 uppercase">{WEEK[d.getDay()]}</span>
                        <span className="font-rounded text-title-2 leading-none tabular-nums">{d.getDate()}</span>
                      </span>
                      <span className={`flex min-w-0 flex-1 items-center gap-2 py-3 pr-5 md:pr-0 ${i < list.length - 1 ? "shadow-[inset_0_-0.5px_0_var(--separator)]" : ""}`}>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-body">{e.title}</span>
                          <span className="flex flex-wrap items-center gap-x-2 text-subhead text-label-2">
                            <span className="flex items-center gap-1.5">
                              <span className="size-2 rounded-full" style={{ background: calendarKindTint[e.kind] }} />
                              {calendarKindLabel[e.kind]}
                            </span>
                            {e.endDate && <span>até {dayOf(e.endDate).getDate()}/{e.endDate.slice(5, 7)}</span>}
                            <span>{e.className ?? "Toda a escola"}</span>
                            {!e.visibleToFamilies && (
                              <span className="flex items-center gap-1">
                                <EyeOff aria-hidden className="size-3.5" strokeWidth={2.2} /> só a escola
                              </span>
                            )}
                          </span>
                        </span>
                        {(manager || e.createdById === ctx.user.id) && <DeleteEventButton id={e.id} title={e.title} />}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
      <p className="mt-10 text-center text-subhead">
        <a href={showPast ? "/calendario" : "/calendario?passadas=1"} className="font-medium text-accent">
          {showPast ? "Mostrar só as próximas datas" : "Mostrar também as datas que já passaram"}
        </a>
      </p>
    </Page>
  );
}
