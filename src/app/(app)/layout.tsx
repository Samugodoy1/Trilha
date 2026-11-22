import { redirect } from "next/navigation";
import { AppShell } from "@/components/shell/app-shell";
import { getAuthUser, requireSession } from "@/server/session";
import { buildShell } from "@/server/queries/shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireSession();
  // Conta criada pela gestão: a senha temporária é trocada antes de qualquer outra coisa.
  if ((await getAuthUser())?.user.mustChangePassword) redirect("/definir-senha");
  if (!ctx.membership.onboardedAt && ctx.membership.role !== "student") redirect("/boas-vindas");
  const shell = await buildShell(ctx);
  return <AppShell {...shell}>{children}</AppShell>;
}
