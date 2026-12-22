// Installable-app plumbing: the offline worker's only registrar, and the browser's install prompt.

const SW_PATH = "/sw.js";

/** True where the offline worker must never run: dev, embedded previews and Lovable preview hosts. */
function registrationRefused(): boolean {
  if (!import.meta.env.PROD) return true;
  try {
    if (window.self !== window.top) return true;
  } catch {
    return true;
  }
  const host = window.location.hostname.toLowerCase();
  const label = host.split(".")[0] ?? "";
  const lovableZone = [".lovable.app", ".gpt-eng.com", ".gptengineer.run"].some((z) =>
    host.endsWith(z),
  );
  if (lovableZone && /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/.test(label)) return true;
  if (lovableZone && /^project--[0-9a-f-]+-dev$/.test(label)) return true;
  if (host === "lovableproject.com" || host.endsWith(".lovableproject.com")) return true;
  if (host === "lovableproject-dev.com" || host.endsWith(".lovableproject-dev.com")) return true;
  if (host === "beta.lovable.dev" || host.endsWith(".beta.lovable.dev")) return true;
  return new URLSearchParams(window.location.search).get("sw") === "off";
}

async function unregisterAppWorkers(): Promise<void> {
  const registrations = await navigator.serviceWorker.getRegistrations();
  await Promise.all(
    registrations
      .filter((r) => {
        const url = (r.active ?? r.waiting ?? r.installing)?.scriptURL ?? "";
        return url !== "" && new URL(url).pathname === SW_PATH;
      })
      .map((r) => r.unregister()),
  );
}

/** Call once after the page has loaded. Safe to call anywhere; it does nothing where it must not. */
export async function registerOfflineSupport(): Promise<void> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  try {
    if (registrationRefused()) {
      await unregisterAppWorkers();
      return;
    }
    const registration = await navigator.serviceWorker.register(SW_PATH, { scope: "/" });
    // The worker only keeps pages loaded after it took control, so keep the first page too.
    try {
      const cache = await caches.open(`workbox-runtime-${registration.scope}`);
      const here = window.location.pathname;
      if (!(await cache.match(here))) await cache.add(here);
    } catch {
      /* the page still works online */
    }
  } catch {
    /* offline support is optional */
  }
}

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let deferredPrompt: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

// The browser may offer installation before any component has mounted, so listen from the start.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e as InstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    notify();
  });
}

export function subscribeInstall(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function canInstall(): boolean {
  return deferredPrompt !== null;
}

/** Shows the browser's own install dialog. Resolves to whether the person accepted. */
export async function promptInstall(): Promise<boolean> {
  const event = deferredPrompt;
  if (!event) return false;
  await event.prompt();
  const { outcome } = await event.userChoice;
  deferredPrompt = null;
  notify();
  return outcome === "accepted";
}

export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}
