import type { AndroidSymbol, SFSymbol } from "expo-symbols";

import { palette } from "./theme";

export const accent = palette.dark.primary;
export const accentTint = "#2a2c55";

export const tabs: { name: string; title: string; sf: { default: SFSymbol; selected: SFSymbol }; md: AndroidSymbol }[] = [
  { name: "index", title: "Wallet", sf: { default: "house", selected: "house.fill" }, md: "home" },
  { name: "history", title: "History", sf: { default: "clock", selected: "clock.fill" }, md: "history" },
  { name: "profile", title: "Profile", sf: { default: "person", selected: "person.fill" }, md: "person" },
];
