import { Image } from "expo-image";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { formatDateTime, formatINR } from "@/lib/money";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { isCredit, isSenderCredit, type Txn, txnTitle, typeLabel } from "@/lib/wallet";

const amazonMark = require("../../assets/amazon-mark.svg");

/** One payment: who, what kind, when, and the amount as a badge (neon green when money came in). */
export function TxnRow({ t, userId }: { t: Txn; userId: string }) {
  const colors = useThemeColors();
  const credit = isCredit(t, userId);
  const received = credit && t.status === "success";
  const failed = t.status === "failed";
  const amazon = credit && /^amazon\b/i.test(t.sender_name.trim());
  const amount = formatINR(t.amount_paise);
  const title = txnTitle(t, userId, amount);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${typeLabel(t)}, ${formatDateTime(t.created_at)}`}
      onPress={() => router.push({ pathname: "/txn/[id]", params: { id: t.id } })}
      className="min-h-[64px] flex-row items-center gap-item rounded-control py-stack active:bg-secondary"
    >
      <View
        className={cn(
          "h-[44px] w-[44px] items-center justify-center rounded-full",
          amazon ? "bg-success" : failed ? "bg-destructive/15" : credit ? "bg-success/15" : "bg-primary/20",
        )}
      >
        {amazon ? (
          <Image source={amazonMark} style={{ width: 24, height: 24 }} contentFit="contain" accessibilityLabel="Amazon logo" />
        ) : (
          <SymbolView
            {...symbolProps(credit ? "arrow.down.left" : "arrow.up.right", { android: credit ? "south_west" : "north_east" })}
            size={20}
            tintColor={failed ? colors.destructive : credit ? colors.success : colors.foreground}
          />
        )}
      </View>
      <View className="flex-1">
        <Text className="text-[15px] font-medium leading-5">{title}</Text>
        <Text variant="caption" className="mt-[2px] text-[13px]">
          {typeLabel(t)} · {formatDateTime(t.created_at)}
        </Text>
      </View>
      <View className="items-end gap-inline">
        <View
          className={cn(
            "flex-row items-center gap-inline rounded-full border px-[10px] py-[6px]",
            received ? "border-neon/70 bg-neon/10" : "border-border bg-secondary",
          )}
          style={received ? { shadowColor: colors.neon, shadowOpacity: 0.35, shadowRadius: 8, shadowOffset: { width: 0, height: 0 } } : undefined}
        >
          {received ? (
            <SymbolView
              {...symbolProps(isSenderCredit(t) ? "gift" : "arrow.down.left", { android: isSenderCredit(t) ? "featured_seasonal_and_gifts" : "south_west" })}
              size={14}
              tintColor={colors.neon}
            />
          ) : null}
          <Text
            className={cn(
              "text-[13px] font-bold",
              received ? "text-neon" : failed ? "text-muted-foreground line-through" : "text-foreground",
            )}
            style={{ fontVariant: ["tabular-nums"] }}
          >
            {credit ? "+" : "−"}
            {amount}
          </Text>
        </View>
        {t.status !== "success" ? (
          <Text className={cn("text-[13px] capitalize", failed ? "text-destructive" : "text-muted-foreground")}>{t.status}</Text>
        ) : null}
      </View>
    </Pressable>
  );
}

export function RowsSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <View accessibilityLabel="Loading" className="gap-item">
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} className="flex-row items-center gap-item">
          <View className="h-[44px] w-[44px] rounded-full bg-muted" />
          <View className="flex-1 gap-stack">
            <View className="h-[14px] w-3/5 rounded-full bg-muted" />
            <View className="h-[12px] w-2/5 rounded-full bg-muted" />
          </View>
          <View className="h-[28px] w-[84px] rounded-full bg-muted" />
        </View>
      ))}
    </View>
  );
}

export function LoadFailed({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <View className="items-center gap-item py-group">
      <Text className="text-center text-muted-foreground">Couldn't load {what}. Check your connection.</Text>
      <Pressable accessibilityRole="button" onPress={onRetry} className="min-h-[44px] items-center justify-center rounded-control bg-secondary px-margin active:opacity-80">
        <Text className="font-semibold">Try again</Text>
      </Pressable>
    </View>
  );
}
