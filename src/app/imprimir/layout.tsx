import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAuthUser, requireSession } from "@/server/session";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Relatórios para imprimir: mesma sessão e mesmas permissões do app, sem a navegação. */
export default async function PrintLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireSession();
  if ((await getAuthUser())?.user.mustChangePassword) redirect("/definir-senha");
  if (ctx.membership.role === "guardian" || ctx.membership.role === "student") redirect("/familia");
  return children;
}
