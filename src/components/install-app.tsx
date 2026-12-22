import { Download, Smartphone, WifiOff } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { canInstall, isStandalone, promptInstall, subscribeInstall } from "@/lib/pwa";
import { cn } from "@/lib/utils";

function useCanInstall(): boolean {
  return useSyncExternalStore(subscribeInstall, canInstall, () => false);
}

async function install() {
  try {
    if (await promptInstall()) toast.success("Mini Wallet is being installed");
  } catch {
    toast.error("Your browser couldn't start the installation");
  }
}

/** A button that appears only when the browser is ready to install the app. */
export function InstallAppButton({ className }: { className?: string }) {
  const ready = useCanInstall();
  if (!ready) return null;
  return (
    <Button variant="secondary" size="lg" className={className} onClick={() => void install()}>
      <Download aria-hidden="true" /> Install app
    </Button>
  );
}

/** The install row for the settings page: a button when possible, plain steps otherwise. */
export function InstallAppCard({ className }: { className?: string }) {
  const ready = useCanInstall();
  const [standalone, setStandalone] = useState(false);
  useEffect(() => setStandalone(isStandalone()), []);
  if (standalone) return null;
  return (
    <div className={cn("grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3", className)}>
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/20 text-primary-foreground">
        <Smartphone className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <h2 className="text-sm font-semibold">Install Mini Wallet</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {ready
            ? "Add Mini Wallet to your home screen and open it like any other app."
            : "Open your browser's menu and choose “Install app” or “Add to Home screen”."}
        </p>
        {ready && (
          <Button
            size="sm"
            className="bg-gradient-primary mt-3 text-white hover:opacity-90"
            onClick={() => void install()}
          >
            <Download aria-hidden="true" /> Install app
          </Button>
        )}
      </div>
    </div>
  );
}

/** A thin bar shown while the device has no connection. */
export function OfflineBanner() {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  if (!offline) return null;
  return (
    <div
      role="status"
      className="sticky top-0 z-40 flex items-center justify-center gap-2 bg-warning px-4 py-1.5 pt-[calc(env(safe-area-inset-top)+0.375rem)] text-center text-xs font-medium text-black"
    >
      <WifiOff className="size-3.5 shrink-0" aria-hidden="true" />
      You're offline. Balances and payments need a connection.
    </div>
  );
}
