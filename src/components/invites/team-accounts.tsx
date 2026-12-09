"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Copy, KeyRound, Send, Share, ShieldCheck, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { SegmentedControl, TextArea, TextField } from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import { createMemberAccountAction, declineRequestAction, requestAccessAction } from "@/server/actions/team";
import { TeamInviteSheet } from "./invite-ui";

type Created = { name: string; email: string; tempPassword: string | null; existingAccount: boolean; school: string };
type TeamRole = "teacher" | "coordinator" | "admin";

/**
 * A gestão cria a conta individual de alguém da equipe. A senha temporária aparece uma
 * única vez, pronta para entregar; a pessoa troca no primeiro acesso.
 */
export function AddPersonSheet({
  open,
  onClose,
  prefill,
  onCreated,
  canGrantLeadership,
}: {
  open: boolean;
  onClose: () => void;
  prefill?: { name: string; email: string; requestId: string };
  onCreated?: (p: { name: string; role: TeamRole }) => void;
  canGrantLeadership: boolean;
}) {
  const [role, setRole] = useState<TeamRole>("teacher");
  const [name, setName] = useState(prefill?.name ?? "");
  const [email, setEmail] = useState(prefill?.email ?? "");
  const [created, setCreated] = useState<Created | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const first = (created?.name ?? name).split(" ")[0];
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const accessText = created
    ? created.tempPassword
      ? `Olá, ${first}! Sua conta no Trilha (${created.school}) está pronta.\nAcesse ${origin}/entrar\nE-mail: ${created.email}\nSenha temporária: ${created.tempPassword}\nNo primeiro acesso você cria a sua própria senha.`
      : `Olá, ${first}! Você agora faz parte da equipe da ${created.school} no Trilha. Entre em ${origin}/entrar com o e-mail e a senha que você já usa.`
    : "";

  const close = () => {
    if (created) router.refresh();
    onClose();
    setTimeout(() => {
      setCreated(null);
      setName(prefill?.name ?? "");
      setEmail(prefill?.email ?? "");
    }, 300);
  };

  return (
    <>
      <Sheet open={open} onClose={close} title={created ? "Conta criada" : "Adicionar à equipe"} size="sm">
        {!created ? (
          <div className="space-y-5">
            <SegmentedControl
              label="Função"
              value={role}
              onChange={setRole}
              options={[
                { value: "teacher", label: "Professor(a)" },
                ...(canGrantLeadership ? [{ value: "coordinator", label: "Coordenação" }, { value: "admin", label: "Direção" }] : []),
              ]}
            />
            <TextField label="Nome completo" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
            <TextField label="E-mail" type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" hint="De preferência o e-mail institucional." />
            <p className="text-footnote text-label-2">
              A conta é individual: cada pessoa entra com o próprio e-mail, e você pode desativá-la a qualquer momento — por exemplo, quando alguém sai da escola.
            </p>
            <Button
              size="lg"
              icon={UserPlus}
              loading={pending}
              disabled={name.trim().length < 3 || !email.includes("@")}
              onClick={() =>
                start(async () => {
                  const r = await createMemberAccountAction({ name, email, role, requestId: prefill?.requestId });
                  if (!r.ok) return toast({ title: r.error, tone: "error" });
                  setCreated({ name: r.name, email: r.email, tempPassword: r.tempPassword, existingAccount: r.existingAccount, school: r.school });
                  onCreated?.({ name: r.name, role });
                  // A lista só atualiza ao fechar: a linha da indicação aprovada sumiria e levaria
                  // junto esta janela, com a senha temporária que a gestão ainda precisa entregar.
                })
              }
            >
              Criar conta
            </Button>
            {!prefill && role !== "admin" && (
              <button type="button" onClick={() => setInviteOpen(true)} className="flex h-11 w-full items-center justify-center gap-1.5 text-subhead font-medium text-accent">
                <KeyRound aria-hidden className="size-4" strokeWidth={2.2} />
                Prefiro mandar um código de convite
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            {created.tempPassword ? (
              <>
                <p className="text-center text-callout text-label-2">Entregue este acesso a {first}. A senha temporária aparece só agora e precisa ser trocada no primeiro acesso.</p>
                <dl className="overflow-hidden rounded-xl bg-surface-2 dark:bg-surface">
                  <div className="px-4 py-3 shadow-[inset_0_-0.5px_0_var(--separator)]">
                    <dt className="text-footnote text-label-2">E-mail</dt>
                    <dd className="text-body break-all select-all">{created.email}</dd>
                  </div>
                  <div className="px-4 py-3">
                    <dt className="text-footnote text-label-2">Senha temporária</dt>
                    <dd data-temp-password className="font-mono text-title-3 tracking-[0.06em] select-all">{created.tempPassword}</dd>
                  </div>
                </dl>
              </>
            ) : (
              <p className="text-center text-callout text-label-2">
                {first} já tinha conta no Trilha. A partir de agora, a {created.school} aparece para ela ao entrar — com a mesma senha de sempre.
              </p>
            )}
            <div className="flex gap-2">
              <Button
                variant="gray"
                icon={Copy}
                className="min-w-0 flex-1"
                onClick={async () => {
                  await navigator.clipboard?.writeText(accessText);
                  toast({ title: "Acesso copiado" });
                }}
              >
                Copiar
              </Button>
              {typeof navigator !== "undefined" && "share" in navigator && (
                <Button variant="gray" icon={Share} className="min-w-0 flex-1" onClick={() => navigator.share({ title: "Acesso ao Trilha", text: accessText }).catch(() => undefined)}>
                  Compartilhar
                </Button>
              )}
            </div>
            <p className="flex items-start gap-2 text-footnote text-label-2">
              <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-positive-ink" />
              Prefira entregar pessoalmente ou por uma conversa privada. Se a senha se perder, gere outra em Ajustes.
            </p>
          </div>
        )}
      </Sheet>
      <TeamInviteSheet open={inviteOpen} onClose={() => setInviteOpen(false)} defaultRole={role === "coordinator" ? "coordinator" : "teacher"} allowCoordinator={canGrantLeadership} />
    </>
  );
}

export function AddPersonButton({ label = "Adicionar", variant = "tinted", prefill, canGrantLeadership = false }: { label?: string; variant?: "tinted" | "row" | "inline"; prefill?: { name: string; email: string; requestId: string }; canGrantLeadership?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {variant === "row" ? (
        <button type="button" onClick={() => setOpen(true)} className="flex w-full items-center gap-3 px-4 py-3 text-left text-body text-accent outline-none hover:bg-fill/50 focus-visible:bg-fill">
          <span className="flex size-[30px] shrink-0 items-center justify-center rounded-full bg-accent text-white">
            <UserPlus aria-hidden className="size-[16px]" strokeWidth={2.4} />
          </span>
          {label}
        </button>
      ) : variant === "inline" ? (
        <button type="button" onClick={() => setOpen(true)} className="rounded-full bg-accent px-3.5 py-1.5 text-subhead font-semibold text-on-accent">
          {label}
        </button>
      ) : (
        <Button size="sm" variant="tinted" icon={UserPlus} onClick={() => setOpen(true)}>
          {label}
        </Button>
      )}
      <AddPersonSheet open={open} onClose={() => setOpen(false)} prefill={prefill} canGrantLeadership={canGrantLeadership} />
    </>
  );
}

/** Professor indica um colega; a conta só existe depois que a gestão aprova. */
export function ReferButton({ variant = "tinted", label = "Indicar" }: { variant?: "tinted" | "row"; label?: string }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  return (
    <>
      {variant === "row" ? (
        <button type="button" onClick={() => setOpen(true)} className="flex w-full items-center gap-3 px-4 py-3 text-left text-body text-accent outline-none hover:bg-fill/50 focus-visible:bg-fill">
          <span className="flex size-[30px] shrink-0 items-center justify-center rounded-full bg-accent text-white">
            <Send aria-hidden className="size-[15px]" strokeWidth={2.4} />
          </span>
          {label}
        </button>
      ) : (
        <Button size="sm" variant="tinted" icon={Send} onClick={() => setOpen(true)}>
          {label}
        </Button>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} title="Indicar um colega" size="sm">
        <div className="space-y-5">
          <p className="text-callout text-label-2">A gestão da escola recebe a indicação e cria a conta do seu colega. Assim, só quem é da escola tem acesso aos dados dos alunos.</p>
          <TextField label="Nome do colega" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
          <TextField label="E-mail" type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
          <TextArea label="Recado para a gestão (opcional)" value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Ex.: professora de Arte do 6º ano" />
          <Button
            size="lg"
            loading={pending}
            disabled={name.trim().length < 3 || !email.includes("@")}
            onClick={() =>
              start(async () => {
                const r = await requestAccessAction({ name, email, note });
                if (!r.ok) return toast({ title: r.error, tone: "error" });
                toast({ title: "Indicação enviada", description: "A gestão vai analisar e criar a conta." });
                setName("");
                setEmail("");
                setNote("");
                setOpen(false);
                router.refresh();
              })
            }
          >
            Enviar indicação
          </Button>
        </div>
      </Sheet>
    </>
  );
}

export function DeclineRequestButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        start(async () => {
          await declineRequestAction(id);
          router.refresh();
        })
      }
      className="rounded-full px-3 py-1.5 text-subhead font-medium text-label-2 hover:bg-fill disabled:opacity-40"
    >
      Recusar
    </button>
  );
}
