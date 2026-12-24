import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '@/ui/theme';

// My Program and Progress join these tabs when they are built. Learn waits for approved content.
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
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabs.home'),
          tabBarIcon: ({ focused, size }) => (
            <Ionicons name="home-outline" color={focused ? colors.accent : colors.quiet} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t('tabs.profile'),
          tabBarIcon: ({ focused, size }) => (
            <Ionicons name="person-outline" color={focused ? colors.accent : colors.quiet} size={size} />
          ),
        }}
      />
    </Tabs>
  );
}
