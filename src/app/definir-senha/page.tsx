import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAuthUser, getSession, homeFor } from "@/server/session";
import { BrandMark } from "@/components/brand";
import { SetPasswordForm } from "./form";

export const metadata: Metadata = { title: "Criar sua senha" };

export default async function SetPasswordPage() {
  const auth = await getAuthUser();
  if (!auth) redirect("/entrar");
  if (!auth.user.mustChangePassword) {
    const s = await getSession();
    redirect(s ? homeFor(s.membership.role) : "/entrar");
  }
  const s = await getSession();
  return (
    <main className="flex min-h-dvh flex-col items-center px-5 pt-[max(env(safe-area-inset-top),48px)] pb-12 md:justify-center md:pt-12">
      <div className="w-full max-w-[400px] animate-rise">
        <div className="mb-10 flex flex-col items-center text-center">
          <BrandMark className="mb-5 size-16 drop-shadow-[0_8px_20px_rgb(0_98_224/0.25)]" />
          <h1 className="text-title-1">Olá, {auth.user.name.split(" ")[0]}</h1>
          <p className="mt-2 text-callout text-label-2">
            {s ? `${s.school.name} criou sua conta. ` : ""}Troque a senha temporária por uma só sua — ninguém da escola fica sabendo dela.
          </p>
        </div>
        <SetPasswordForm />
      </div>
    </main>
  );
}
