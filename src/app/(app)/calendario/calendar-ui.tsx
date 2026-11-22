"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileUp, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { CalendarImport } from "@/components/calendar/calendar-import";
import { deleteCalendarEventAction } from "@/server/actions/calendar";

export function ImportCalendarButton({ scope, classes, variant = "tinted" }: { scope: "school" | "classes"; classes: { id: string; name: string }[]; variant?: "tinted" | "filled" }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size={variant === "filled" ? "md" : "sm"} variant={variant} icon={FileUp} onClick={() => setOpen(true)}>
        Enviar calendário
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Enviar calendário" description={scope === "school" ? "Para a escola toda" : "Para as suas turmas"}>
        <CalendarImport scope={scope} classes={classes} />
      </Sheet>
    </>
  );
}

export function DeleteEventButton({ id, title }: { id: string; title: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();
  return (
    <button
      type="button"
      aria-label={`Remover ${title}`}
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await deleteCalendarEventAction(id);
          if (!r.ok) return toast({ title: "Não foi possível remover", tone: "error" });
          router.refresh();
        })
      }
      className="rounded-full p-2 text-label-3 hover:bg-fill hover:text-critical-ink disabled:opacity-40"
    >
      <Trash2 className="size-4" />
    </button>
  );
}
