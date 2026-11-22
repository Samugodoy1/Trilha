import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuthUser, getSession, homeFor } from "@/server/session";
import { familyStudents } from "@/server/queries/shell";
import { BrandMark } from "@/components/brand";
import { FamilyWelcome, SchoolWelcome, Wizard } from "./wizard";

export const metadata: Metadata = { title: "Boas-vindas" };

export default async function WelcomePage() {
  const auth = await getAuthUser();
  if (!auth) redirect("/entrar");
  if (auth.user.mustChangePassword) redirect("/definir-senha");
  const s = await getSession();
  const firstName = auth.user.name.split(" ")[0];
  if (!s)
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
        <BrandMark className="mb-6 size-14" />
        <h1 className="text-title-1">Sua conta não está ligada a uma escola</h1>
        <p className="mt-3 max-w-sm text-callout text-label-2">As contas de professores são criadas pela gestão da escola. Se você recebeu um código de convite, use-o abaixo.</p>
        <Link href="/convite" className="mt-8 inline-flex h-[50px] items-center rounded-full bg-accent px-6 text-headline text-on-accent">
          Tenho um código
        </Link>
      </main>
    );
  if (s.membership.onboardedAt) redirect(homeFor(s.membership.role));
  if (s.membership.role === "guardian") {
    const kids = await familyStudents(s);
    const child = kids.find((k) => k.id === s.activeStudentId) ?? kids[0];
    return <FamilyWelcome firstName={firstName} childName={child ? (child.preferredName ?? child.fullName) : "seu filho"} schoolName={s.school.name} />;
  }
  if (s.membership.role === "admin" || s.membership.role === "coordinator") return <SchoolWelcome firstName={firstName} schoolName={s.school.name} />;
  return <Wizard firstName={firstName} schoolName={s.school.name} />;
}
