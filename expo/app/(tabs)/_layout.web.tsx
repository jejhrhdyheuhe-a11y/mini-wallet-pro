import { Redirect } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { SymbolView } from "expo-symbols";
import { View } from "react-native";

import { FloatingTabBar } from "@/components/floating-tab-bar";
import { accent, tabs } from "@/lib/tabs";
import { useSession } from "@/lib/wallet";

export default function TabsLayout() {
  const session = useSession();
  if (session === undefined) return <View className="flex-1 bg-background" />;
  if (session === null) return <Redirect href="/sign-in" />;
  return (
    <Tabs
      screenOptions={{ headerShown: false, tabBarActiveTintColor: accent }}
      tabBar={(props) => <FloatingTabBar {...props} />}
    >
      {tabs.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            tabBarIcon: ({ color, size }) => <SymbolView name={{ web: tab.md }} tintColor={color} size={size} />,
          }}
        />
      ))}
    </Tabs>
  );
}
