import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { lazy, Suspense, useState, type FormEvent } from "react";

import { AppShell } from "@/components/app-shell";
import { Panel } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { parsePayLink } from "@/lib/money";

const Scanner = lazy(() =>
  import("@yudiel/react-qr-scanner").then((m) => ({ default: m.Scanner })),
);

export const Route = createFileRoute("/_authenticated/scan")({
  head: () => ({
    meta: [{ title: "Scan QR — Mini Wallet" }, { name: "robots", content: "noindex" }],
  }),
  component: ScanPage,
});

function ScanPage() {
  const navigate = useNavigate();
  const [manual, setManual] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState(false);

  function go(value: string) {
    const parsed = parsePayLink(value);
    if (!parsed) {
      setError("That isn't a Mini Wallet QR code or Pay ID.");
      return;
    }
    void navigate({
      to: "/send",
      search: parsed.amountPaise
        ? { to: parsed.handle, amount: parsed.amountPaise }
        : { to: parsed.handle },
    });
  }

  return (
    <AppShell title="Scan QR" back>
      <Panel>
        <div className="relative mx-auto aspect-square w-full max-w-sm overflow-hidden rounded-2xl bg-black">
          {cameraError ? (
            <div className="grid h-full place-items-center p-6 text-center text-sm text-muted-foreground">
              The camera isn't available. Allow camera access in your browser, or enter the Pay ID
              below.
            </div>
          ) : (
            <Suspense fallback={<Skeleton className="h-full w-full" />}>
              <Scanner
                onScan={(codes) => {
                  const value = codes[0]?.rawValue;
                  if (value) go(value);
                }}
                onError={() => setCameraError(true)}
                constraints={{ facingMode: "environment" }}
                scanDelay={400}
              />
            </Suspense>
          )}
        </div>
        <p className="mt-3 text-center text-sm text-muted-foreground">
          Point the camera at a Mini Wallet QR code.
        </p>
      </Panel>

      <Panel className="mt-5">
        <form
          noValidate
          className="space-y-3"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            setError(null);
            go(manual);
          }}
        >
          <Label htmlFor="manual">Or enter a Pay ID or payment link</Label>
          <div className="flex gap-2">
            <Input
              id="manual"
              placeholder="@name"
              autoCapitalize="none"
              maxLength={300}
              value={manual}
              onChange={(e) => setManual(e.target.value)}
            />
            <Button type="submit" variant="secondary">
              Continue
            </Button>
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </form>
      </Panel>
    </AppShell>
  );
}
