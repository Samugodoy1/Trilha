"use client";

import { useActionState } from "react";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/fields";
import { setInitialPasswordAction } from "@/server/actions/session";

export function SetPasswordForm() {
  const [state, action, pending] = useActionState(setInitialPasswordAction, undefined);
  return (
    <form action={action} className="space-y-4" noValidate>
      <TextField name="password" type="password" label="Nova senha" autoComplete="new-password" hint="Pelo menos 10 caracteres, com letras e números." error={state?.fieldErrors?.password} />
      <TextField name="confirm" type="password" label="Repita a nova senha" autoComplete="new-password" error={state?.fieldErrors?.confirm} />
      {state?.error && (
        <p role="alert" className="rounded-[12px] bg-[color-mix(in_oklab,var(--critical)_10%,transparent)] px-4 py-3 text-subhead text-critical-ink">
          {state.error}
        </p>
      )}
      <Button type="submit" size="lg" loading={pending} className="mt-2">
        Salvar e continuar
      </Button>
      <p className="flex items-start gap-2 pt-2 text-footnote text-label-2">
        <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-positive-ink" />
        Ao salvar, a senha temporária deixa de funcionar e outros aparelhos conectados com ela são desconectados.
      </p>
    </form>
  );
}
