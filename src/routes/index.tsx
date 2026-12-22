import { createFileRoute, Link } from "@tanstack/react-router";
import { ChartPie, History, QrCode, Send, ShieldCheck, Zap } from "lucide-react";

import { InstallAppButton } from "@/components/install-app";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Mini Wallet — send, receive and track money" },
      {
        name: "description",
        content:
          "Send money with a Pay ID or QR code, see every transaction, and understand your spending with Mini Wallet.",
      },
      { property: "og:title", content: "Mini Wallet — send, receive and track money" },
      {
        property: "og:description",
        content:
          "Send money with a Pay ID or QR code, see every transaction, and understand your spending.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

const features = [
  {
    icon: Send,
    title: "Send in seconds",
    text: "Pay anyone with their Pay ID. You confirm the amount and fee before anything moves.",
  },
  {
    icon: QrCode,
    title: "Your own QR code",
    text: "Share your personal QR to get paid, or scan someone else's to pay them.",
  },
  {
    icon: History,
    title: "Complete history",
    text: "Search, filter and export every transaction, each with its own receipt.",
  },
  {
    icon: ChartPie,
    title: "Spending insights",
    text: "See what you spend each month and split it into needs and wants.",
  },
  {
    icon: ShieldCheck,
    title: "Protected balance",
    text: "Your balance only changes through checked, recorded operations.",
  },
  {
    icon: Zap,
    title: "Live updates",
    text: "Your balance and notifications update the moment money arrives.",
  },
];

function Landing() {
  return (
    <div className="relative min-h-dvh overflow-hidden bg-background">
      <div className="bg-grid-pattern pointer-events-none absolute inset-0" aria-hidden="true" />
      <div
        className="pointer-events-none absolute -right-40 -top-40 size-[520px] rounded-full bg-primary/20 blur-[120px]"
        aria-hidden="true"
      />
      <div className="relative mx-auto max-w-5xl px-5">
        <header className="flex h-16 items-center justify-between">
          <Logo />
          <Button asChild variant="ghost" size="sm">
            <Link to="/auth">Sign in</Link>
          </Button>
        </header>

        <section className="grid items-center gap-10 py-12 md:grid-cols-2 md:py-20">
          <div>
            <h1 className="text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
              Your money, <span className="text-gradient">one tap away</span>
            </h1>
            <p className="mt-4 max-w-md text-base text-muted-foreground">
              A wallet for sending, receiving and tracking money, with a personal QR code and a
              clear view of where it goes.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button
                asChild
                size="lg"
                className="bg-gradient-primary text-white shadow-glow hover:opacity-90"
              >
                <Link to="/auth" search={{ mode: "signup" }}>
                  Create your wallet
                </Link>
              </Button>
              <Button asChild size="lg" variant="secondary">
                <Link to="/home">Open my wallet</Link>
              </Button>
              <InstallAppButton />
            </div>
            <p className="mt-5 text-xs text-muted-foreground">
              Mini Wallet currently runs in demo mode: balances are demo credits, not real money.
            </p>
          </div>

          <div className="mx-auto w-full max-w-sm" aria-hidden="true">
            <div className="bg-gradient-card relative aspect-[1.586] overflow-hidden rounded-3xl p-6 text-white shadow-glow">
              <div className="absolute -right-10 -top-10 size-40 rounded-full bg-white/10" />
              <div className="flex h-full flex-col justify-between">
                <Logo className="[&>span:first-child]:bg-white/15 [&>span:first-child]:shadow-none" />
                <div>
                  <p className="text-xs uppercase tracking-widest text-white/70">Wallet balance</p>
                  <p className="mt-1 font-heading text-3xl font-bold">₹ •••••</p>
                </div>
                <p className="font-mono text-sm tracking-widest text-white/80">@yourname</p>
              </div>
            </div>
          </div>
        </section>

        <section className="grid gap-4 pb-20 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => (
            <div key={f.title} className="rounded-2xl border bg-card p-5">
              <span className="grid size-10 place-items-center rounded-xl bg-primary/20 text-primary-foreground">
                <f.icon className="size-5" aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-base font-semibold">{f.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{f.text}</p>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
