"use client";

import { Printer } from "lucide-react";

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="press flex h-8 items-center gap-1.5 rounded-full bg-accent px-3.5 text-subhead font-semibold text-on-accent">
      <Printer aria-hidden className="size-4" strokeWidth={2.2} />
      Imprimir ou salvar PDF
    </button>
  );
}
