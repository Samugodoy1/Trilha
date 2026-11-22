import "server-only";
import { and, asc, eq, gte, inArray, isNull, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { SessionContext } from "../session";
import { accessibleClassIds, isStaff } from "../access";

/** Datas do calendário que esta pessoa vê: escola toda + turmas dela (gestão vê todas). */
export async function getCalendar(ctx: SessionContext, opts: { from?: string; limit?: number } = {}) {
  const db = await getDb();
  const staff = isStaff(ctx);
  const classIds = staff ? [] : await accessibleClassIds(ctx);
  const rows = await db
    .select({ e: schema.calendarEvents, className: schema.classes.name, author: schema.users.name })
    .from(schema.calendarEvents)
    .leftJoin(schema.classes, eq(schema.classes.id, schema.calendarEvents.classId))
    .innerJoin(schema.users, eq(schema.users.id, schema.calendarEvents.createdById))
    .where(
      and(
        eq(schema.calendarEvents.schoolId, ctx.school.id),
        staff ? undefined : classIds.length ? or(isNull(schema.calendarEvents.classId), inArray(schema.calendarEvents.classId, classIds)) : isNull(schema.calendarEvents.classId),
        opts.from ? or(gte(schema.calendarEvents.date, opts.from), gte(schema.calendarEvents.endDate, opts.from)) : undefined,
      ),
    )
    .orderBy(asc(schema.calendarEvents.date))
    .limit(opts.limit ?? 500);
  return rows.map(({ e, className, author }) => ({ ...e, className, author }));
}
