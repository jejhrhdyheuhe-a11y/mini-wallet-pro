import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";

import { one, PageHeader, useAdminAction } from "@/components/admin";
import {
  EmptyState,
  ErrorState,
  ListSkeleton,
  Pager,
  Panel,
  StatusBadge,
} from "@/components/states";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import type { Tables } from "@/lib/database.types";
import { formatDateTime } from "@/lib/money";

export const Route = createFileRoute("/_authenticated/admin/support")({ component: AdminSupport });
const PAGE_SIZE = 20;
type Ticket = Tables<"support_tickets">;

function AdminSupport() {
  const [status, setStatus] = useState("open_any");
  const [category, setCategory] = useState("all");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<Ticket | null>(null);
  const [reply, setReply] = useState("");
  const [next, setNext] = useState("resolved");

  const tickets = useQuery({
    queryKey: ["admin", "tickets", status, category, page],
    queryFn: async () => {
      let q = supabase
        .from("support_tickets")
        .select("*, profiles(full_name, handle)", { count: "exact" });
      if (status === "open_any") q = q.in("status", ["open", "in_progress"]);
      else if (status !== "all") q = q.eq("status", status);
      if (category !== "all") q = q.eq("category", category);
      const { data, error, count } = await q
        .order("created_at", { ascending: false })
        .order("id")
        .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
      if (error) throw error;
      return { rows: data, total: count ?? 0 };
    },
  });
  const save = useAdminAction(
    (v: { id: string }) =>
      supabase.rpc("admin_reply_ticket", { _id: v.id, _reply: reply.trim(), _status: next }),
    "Ticket updated and user notified",
    () => {
      setOpen(null);
      setReply("");
    },
  );

  return (
    <>
      <PageHeader title="Support" description="Support requests and transaction disputes.">
        <div className="flex gap-2">
          <Select
            value={category}
            onValueChange={(v) => {
              setCategory(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-40" aria-label="Topic">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All topics</SelectItem>
              <SelectItem value="dispute">Disputes</SelectItem>
              <SelectItem value="payment">Adding money</SelectItem>
              <SelectItem value="account">Account</SelectItem>
              <SelectItem value="general">General</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={status}
            onValueChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-40" aria-label="Ticket status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="open_any">Needs attention</SelectItem>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="resolved">Resolved</SelectItem>
              <SelectItem value="closed">Closed</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </PageHeader>
      <Panel>
        {tickets.isPending ? (
          <ListSkeleton />
        ) : tickets.isError ? (
          <ErrorState error={tickets.error} onRetry={() => void tickets.refetch()} />
        ) : tickets.data.rows.length === 0 ? (
          <EmptyState title="No requests here" />
        ) : (
          <>
            <ul className="divide-y">
              {tickets.data.rows.map((t) => {
                const p = one(t.profiles);
                return (
                  <li
                    key={t.id}
                    className="grid gap-2 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="break-words font-medium">{t.subject}</p>
                        <StatusBadge status={t.status} />
                        <span className="rounded-full bg-secondary px-2 py-0.5 text-xs capitalize text-muted-foreground">
                          {t.category}
                        </span>
                      </div>
                      <p className="mt-1 break-words text-sm text-muted-foreground">{t.message}</p>
                      {t.admin_reply && (
                        <p className="mt-2 break-words rounded-xl bg-secondary/60 p-3 text-sm">
                          Reply: {t.admin_reply}
                        </p>
                      )}
                      <p className="mt-1 text-xs text-muted-foreground">
                        <Link
                          to="/admin/users/$userId"
                          params={{ userId: t.user_id }}
                          className="underline underline-offset-4"
                        >
                          {p?.full_name || "User"} @{p?.handle}
                        </Link>{" "}
                        · {formatDateTime(t.created_at)}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setOpen(t);
                        setReply(t.admin_reply ?? "");
                        setNext(t.status === "open" ? "resolved" : t.status);
                      }}
                    >
                      Reply
                    </Button>
                  </li>
                );
              })}
            </ul>
            <Pager page={page} pageSize={PAGE_SIZE} total={tickets.data.total} onPage={setPage} />
          </>
        )}
      </Panel>

      <Dialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Reply to request</DialogTitle>
            <DialogDescription>{open?.subject}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="r-reply">Reply</Label>
              <Textarea
                id="r-reply"
                rows={4}
                maxLength={2000}
                value={reply}
                onChange={(e) => setReply(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="r-status">Status</Label>
              <Select value={next} onValueChange={setNext}>
                <SelectTrigger id="r-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="open">Open</SelectItem>
                  <SelectItem value="in_progress">In progress</SelectItem>
                  <SelectItem value="resolved">Resolved</SelectItem>
                  <SelectItem value="closed">Closed</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setOpen(null)}>
              Cancel
            </Button>
            <Button disabled={save.isPending} onClick={() => open && save.mutate({ id: open.id })}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
