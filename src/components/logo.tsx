import { Wallet } from "lucide-react";

import { cn } from "@/lib/utils";

export function Logo({ className, showName = true }: { className?: string; showName?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span className="bg-gradient-primary grid size-9 shrink-0 place-items-center rounded-xl text-white shadow-glow">
        <Wallet className="size-5" aria-hidden="true" />
      </span>
      {showName && (
        <span className="font-heading text-lg font-bold tracking-tight">Mini Wallet</span>
      )}
    </span>
  );
}
