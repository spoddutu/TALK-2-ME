import { SymbolView } from 'expo-symbols';
import { Link, Tabs } from 'expo-router';
import { Platform, Pressable } from 'react-native';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { useClientOnlyValue } from '@/components/useClientOnlyValue';

export default function TabLayout() {
  const colorScheme = useColorScheme();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: Colors[colorScheme].tint,
        headerShown: useClientOnlyValue(false, true),
      }}>
      <Tabs.Screen
        name="briefing"
        options={{
          title: 'Briefing',
          tabBarIcon: ({ color }) => (
            <SymbolView
              name={{
                ios: 'sun.horizon',
                android: 'wb_sunny',
                web: 'wb_sunny',
              }}
              tintColor={color}
              size={26}
            />
          ),
          headerRight: () => (
            <Link href="/settings" asChild>
              <Pressable
                style={{ marginRight: 15 }}
                accessibilityLabel="Open Settings">
                {({ pressed }) => (
                  <SymbolView
                    name={{
                      ios: 'gearshape',
                      android: 'settings',
                      web: 'settings',
                    }}
                    size={25}
                    tintColor={Colors[colorScheme].text}
                    style={{ opacity: pressed ? 0.5 : 1 }}
                  />
                )}
              </Pressable>
            </Link>
          ),
        }}
      />
      <Tabs.Screen
        name="routines"
        options={{
          title: 'Routines',
          tabBarIcon: ({ color }) => (
            <SymbolView
              name={{
                ios: 'list.bullet.rectangle',
                android: 'list',
                web: 'list',
              }}
              tintColor={color}
              size={26}
            />
          ),
        }}
      />
      <Tabs.Screen name="index" options={{ href: null }} />
      <Tabs.Screen name="two" options={{ href: null }} />
    </Tabs>
  );
}