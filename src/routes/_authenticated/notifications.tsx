import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { ArrowDownLeft, ArrowUpRight, Bell, LifeBuoy, Megaphone, ShieldAlert } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { AppShell } from "@/components/app-shell";
import { EmptyState, ErrorState, ListSkeleton, Pager, Panel } from "@/components/states";
import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/backend";
import { errMsg, formatDateTime } from "@/lib/money";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/notifications")({
  head: () => ({
    meta: [{ title: "Notifications — Mini Wallet" }, { name: "robots", content: "noindex" }],
  }),
  component: NotificationsPage,
});

const icons = {
  credit: ArrowDownLeft,
  debit: ArrowUpRight,
  security: ShieldAlert,
  support: LifeBuoy,
  announcement: Megaphone,
  info: Bell,
};
const PAGE_SIZE = 20;

function NotificationsPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const list = useQuery({
    queryKey: ["notifications", "list", page],
    queryFn: async () => {
      const { data, error, count } = await supabase
        .from("notifications")
        .select("*", { count: "exact" })
        .order("created_at", { ascending: false })
        .order("id")
        .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
      if (error) throw error;
      return { rows: data, total: count ?? 0 };
    },
  });
  const markRead = useMutation({
    mutationFn: async (id: string | null) => {
      let q = supabase
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .is("read_at", null);
      if (id) q = q.eq("id", id);
      const { error } = await q;
      if (error) throw error;
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["notifications"] }),
    onError: (e) => toast.error(errMsg(e)),
  });
  const hasUnread = list.data?.rows.some((n) => !n.read_at) ?? false;

  return (
    <AppShell title="Notifications" back>
      <Panel>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Latest</h2>
          <Button
            variant="ghost"
            size="sm"
            disabled={!hasUnread || markRead.isPending}
            onClick={() => markRead.mutate(null)}
          >
            Mark all as read
          </Button>
        </div>
        {list.isPending ? (
          <ListSkeleton />
        ) : list.isError ? (
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        ) : list.data.rows.length === 0 ? (
          <EmptyState
            icon={Bell}
            title="No notifications"
            description="Payment and account updates will appear here."
          />
        ) : (
          <>
            <ul className="divide-y">
              {list.data.rows.map((n) => {
                const Icon = icons[n.kind as keyof typeof icons] ?? Bell;
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => !n.read_at && markRead.mutate(n.id)}
                      className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 py-3 text-left"
                    >
                      <span
                        className={cn(
                          "grid size-10 place-items-center rounded-full",
                          n.read_at
                            ? "bg-secondary text-muted-foreground"
                            : "bg-primary/20 text-primary-foreground",
                        )}
                      >
                        <Icon className="size-4.5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className={cn("block text-sm", !n.read_at && "font-semibold")}>
                          {n.title}
                        </span>
                        {n.body && (
                          <span className="block break-words text-sm text-muted-foreground">
                            {n.body}
                          </span>
                        )}
                        <span className="mt-0.5 block text-xs text-muted-foreground">
                          {formatDateTime(n.created_at)}
                        </span>
                      </span>
                      {!n.read_at && (
                        <span className="mt-2 size-2 rounded-full bg-primary" aria-label="Unread" />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
            <Pager page={page} pageSize={PAGE_SIZE} total={list.data.total} onPage={setPage} />
          </>
        )}
      </Panel>
    </AppShell>
  );
}
