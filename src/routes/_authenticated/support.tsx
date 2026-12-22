import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { AppShell } from "@/components/app-shell";
import { EmptyState, ErrorState, ListSkeleton, Panel, StatusBadge } from "@/components/states";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/lib/backend";
import { errMsg, formatDateTime } from "@/lib/money";
import { meQuery } from "@/lib/wallet-queries";

export const Route = createFileRoute("/_authenticated/support")({
  validateSearch: (s: Record<string, unknown>): { txn?: string } => {
    const txn = s["txn"];
    return typeof txn === "string" && /^MW[A-Z0-9]{6,20}$/.test(txn) ? { txn } : {};
  },
  head: () => ({
    meta: [{ title: "Help and support — Mini Wallet" }, { name: "robots", content: "noindex" }],
  }),
  component: SupportPage,
});

const faqs = [
  [
    "How do I send money?",
    "Open Send, enter the person's Pay ID (or scan their QR code), type the amount and confirm. You always see the fee and total before you pay.",
  ],
  [
    "What is my Pay ID?",
    "It's your unique @name in Mini Wallet. Share it or your QR code from the Receive screen so people can pay you.",
  ],
  [
    "Is the money in my wallet real?",
    "Not right now. Mini Wallet is running in demo mode, so balances are demo credits used to try the app. Real-money top-ups open only after an authorised payment provider is connected.",
  ],
  [
    "A payment failed. What happened?",
    "A payment fails when the balance is too low or a limit is reached. Nothing is deducted for a failed payment. Open it in History to see the reason.",
  ],
  [
    "I think a transaction is wrong.",
    "Open the transaction in History, tap Get help, and send us the details. We'll review it and reply here.",
  ],
];

function SupportPage() {
  const search = Route.useSearch();
  const queryClient = useQueryClient();
  const me = useQuery(meQuery);
  const userId = me.data?.userId ?? "";
  const [category, setCategory] = useState(search.txn ? "dispute" : "general");
  const [subject, setSubject] = useState(search.txn ? `Problem with ${search.txn}` : "");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);

  const tickets = useQuery({
    queryKey: ["tickets", userId],
    enabled: userId !== "",
    queryFn: async () => {
      const { data, error: err } = await supabase
        .from("support_tickets")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(30);
      if (err) throw err;
      return data;
    },
  });

  const create = useMutation({
    mutationFn: async () => {
      let transactionId: string | null = null;
      if (search.txn) {
        const { data } = await supabase
          .from("transactions")
          .select("id")
          .eq("reference", search.txn)
          .maybeSingle();
        transactionId = data?.id ?? null;
      }
      const { error: err } = await supabase.from("support_tickets").insert({
        user_id: userId,
        category,
        subject: subject.trim(),
        message: message.trim(),
        transaction_id: transactionId,
      });
      if (err) throw err;
    },
    onSuccess: () => {
      setSubject("");
      setMessage("");
      toast.success("Request sent. We'll reply here.");
      void queryClient.invalidateQueries({ queryKey: ["tickets"] });
    },
    onError: (e) => setError(errMsg(e)),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (subject.trim().length < 3) return setError("Add a short subject");
    if (message.trim().length < 10)
      return setError("Describe the problem in at least 10 characters");
    create.mutate();
  }

  return (
    <AppShell title="Help & support" back>
      <Panel>
        <h2 className="text-sm font-semibold">Common questions</h2>
        <Accordion type="single" collapsible className="mt-1">
          {faqs.map(([q, a]) => (
            <AccordionItem key={q} value={q ?? ""}>
              <AccordionTrigger className="text-left text-sm">{q}</AccordionTrigger>
              <AccordionContent className="text-sm text-muted-foreground">{a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </Panel>

      <Panel className="mt-5">
        <h2 className="text-sm font-semibold">Contact support</h2>
        <form onSubmit={submit} noValidate className="mt-3 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="s-cat">Topic</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger id="s-cat">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="general">General question</SelectItem>
                <SelectItem value="payment">Adding money</SelectItem>
                <SelectItem value="dispute">Problem with a transaction</SelectItem>
                <SelectItem value="account">My account</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="s-subject">Subject</Label>
            <Input
              id="s-subject"
              maxLength={120}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="s-message">Message</Label>
            <Textarea
              id="s-message"
              rows={4}
              maxLength={2000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button
            type="submit"
            disabled={create.isPending || userId === ""}
            className="bg-gradient-primary text-white hover:opacity-90"
          >
            {create.isPending ? "Sending…" : "Send request"}
          </Button>
        </form>
      </Panel>

      <Panel className="mt-5">
        <h2 className="mb-2 text-sm font-semibold">Your requests</h2>
        {tickets.isPending ? (
          <ListSkeleton rows={2} />
        ) : tickets.isError ? (
          <ErrorState error={tickets.error} onRetry={() => void tickets.refetch()} />
        ) : tickets.data.length === 0 ? (
          <EmptyState title="No requests yet" />
        ) : (
          <ul className="divide-y">
            {tickets.data.map((t) => (
              <li key={t.id} className="py-3">
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 break-words text-sm font-medium">{t.subject}</p>
                  <StatusBadge status={t.status} className="shrink-0" />
                </div>
                <p className="mt-1 break-words text-sm text-muted-foreground">{t.message}</p>
                {t.admin_reply && (
                  <p className="mt-2 break-words rounded-xl bg-secondary/60 p-3 text-sm">
                    <span className="font-medium">Support: </span>
                    {t.admin_reply}
                  </p>
                )}
                <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(t.created_at)}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </AppShell>
  );
}
