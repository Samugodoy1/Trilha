"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { GraduationCap, KeyRound, School, Share } from "lucide-react";
import { BrandMark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { SegmentedControl, TextField } from "@/components/ui/fields";
import { signupAction } from "@/server/actions/session";

/**
 * Cadastro da escola, feito pela gestão. Professores não criam conta avulsa:
 * quem administra a escola cria a conta de cada um.
 */
export default function SignupPage() {
  const [state, action, pending] = useActionState(signupAction, undefined);
  const [who, setWho] = useState<"gestao" | "professor">("gestao");
  const [role, setRole] = useState<"direcao" | "coordenacao">("direcao");
  const canShare = typeof navigator !== "undefined" && "share" in navigator;

  return (
    <main className="flex min-h-dvh flex-col items-center px-5 pt-[max(env(safe-area-inset-top),40px)] pb-12 md:justify-center">
      <div className="w-full max-w-[420px] animate-rise">
        <BrandMark className="mx-auto mb-6 size-14" />
        <h1 className="text-center text-title-1">Cadastrar a escola</h1>
        <p className="mt-2 mb-7 text-center text-callout text-label-2">A gestão cadastra a escola e cria a conta de cada professor. Famílias entram com o convite da escola.</p>

        <SegmentedControl
          label="Quem é você"
          value={who}
          onChange={setWho}
          options={[
            { value: "gestao", label: "Sou da gestão" },
            { value: "professor", label: "Sou professor(a)" },
          ]}
        />

        {who === "professor" ? (
          <div className="mt-6 space-y-5">
            <div className="flex gap-3 rounded-xl bg-surface-2 p-4 dark:bg-surface">
              <GraduationCap aria-hidden className="mt-0.5 size-6 shrink-0 text-accent" strokeWidth={1.9} />
              <p className="text-callout">
                A conta de professor é criada pela <span className="font-semibold">gestão da sua escola</span>. Assim, só quem trabalha lá acessa os dados dos alunos — e o acesso termina quando alguém sai.
              </p>
            </div>
            <Button href="/convite" size="lg" variant="filled" icon={KeyRound}>
              Recebi um código da escola
            </Button>
            {canShare && (
              <Button
                size="lg"
                variant="gray"
                icon={Share}
                onClick={() => navigator.share({ title: "Trilha", text: "Conheça o Trilha: diário, sondagens e famílias no mesmo lugar. A gestão cadastra a escola e cria as contas da equipe.", url: window.location.origin }).catch(() => undefined)}
              >
                Mostrar o Trilha para a gestão
              </Button>
            )}
            <p className="text-center text-subhead">
              <Link href="/entrar" className="text-accent">
                Já tenho conta
              </Link>
            </p>
          </div>
        ) : role === "coordenacao" ? (
          <div className="mt-6 space-y-5">
            <div className="flex gap-3 rounded-xl bg-surface-2 p-4 dark:bg-surface">
              <KeyRound aria-hidden className="mt-0.5 size-6 shrink-0 text-accent" strokeWidth={1.9} />
              <p className="text-callout">
                O acesso da coordenação é autorizado pela direção da escola. Peça à gestão um convite do Trilha ou uma conta criada por ela.
              </p>
            </div>
            <Button href="/convite" size="lg" variant="filled" icon={KeyRound}>
              Tenho um código de acesso
            </Button>
            <p className="text-center text-subhead">
              <Link href="/entrar" className="text-accent">Já tenho conta</Link>
            </p>
          </div>
        ) : (
          <form action={action} className="mt-6 space-y-4" noValidate>
            <input type="hidden" name="role" value={role} />
            <div className="space-y-4 rounded-xl bg-surface-2 p-4 dark:bg-surface">
              <p className="flex items-center gap-2 text-subhead font-semibold text-label-2">
                <School aria-hidden className="size-4" strokeWidth={2.2} /> Escola
              </p>
              <TextField name="school" label="Nome da escola" placeholder="Ex.: EMEF Jardim das Flores" error={state?.fieldErrors?.school} />
              <div className="grid grid-cols-[minmax(0,1fr)_88px] gap-3">
                <TextField name="city" label="Cidade" error={state?.fieldErrors?.city} />
                <TextField name="state" label="UF" maxLength={2} defaultValue="SP" autoCapitalize="characters" error={state?.fieldErrors?.state} />
              </div>
            </div>
            <SegmentedControl
              label="Sua função"
              value={role}
              onChange={setRole}
              options={[
                { value: "direcao", label: "Direção" },
                { value: "coordenacao", label: "Coordenação" },
              ]}
            />
            <TextField name="name" label="Seu nome completo" autoComplete="name" error={state?.fieldErrors?.name} />
            <TextField name="email" type="email" label="E-mail" autoComplete="email" hint="De preferência o institucional." error={state?.fieldErrors?.email} />
            <TextField name="password" type="password" label="Senha" autoComplete="new-password" hint="Pelo menos 10 caracteres, com letras e números." error={state?.fieldErrors?.password} />
            {state?.error && (
              <p role="alert" className="rounded-[12px] bg-[color-mix(in_oklab,var(--critical)_10%,transparent)] px-4 py-3 text-subhead text-critical-ink">
                {state.error}
              </p>
            )}
            <Button type="submit" size="lg" loading={pending}>
              Cadastrar a escola
            </Button>
            <p className="text-center text-subhead">
              <Link href="/entrar" className="text-accent">
                Já tenho conta
              </Link>
            </p>
          </form>
        )}
      </div>
    </main>
  );
}
