import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '@/ui/theme';

// Learn joins these tabs when there is approved content for it.
const TABS = [
  { name: 'index', title: 'tabs.home', icon: 'home-outline' },
  { name: 'program', title: 'tabs.program', icon: 'list-outline' },
  { name: 'progress', title: 'tabs.progress', icon: 'calendar-outline' },
  { name: 'profile', title: 'tabs.profile', icon: 'person-outline' },
] as const;

export default function TabsLayout() {
  const { t } = useTranslation();
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.quiet,
        tabBarLabelStyle: { fontSize: 14, lineHeight: 20 },
        // Taller than the default, so the larger labels are not cut off.
        tabBarStyle: { height: 68 + bottom },
      }}
    >
      {TABS.map(({ name, title, icon }) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title: t(title),
            tabBarIcon: ({ focused, size }) => (
              <Ionicons name={icon} color={focused ? colors.accent : colors.quiet} size={size} />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
