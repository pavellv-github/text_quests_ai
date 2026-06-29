import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { View, ActivityIndicator } from 'react-native';
import { useUserStore } from '@/store/useUserStore';
import { COLORS } from '@/constants';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 0 },
  },
});

function RootLayoutInner() {
  const { isHydrated, hydrate } = useUserStore();

  // Читаем AsyncStorage один раз при монтировании
  useEffect(() => {
    hydrate();
  }, []);

  // Пока AsyncStorage не прочитан — белый экран с лоадером
  // (занимает <50ms, пользователь обычно не замечает)
  if (!isHydrated) {
    return (
      <View style={{ flex: 1, backgroundColor: COLORS.background, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator color={COLORS.text} />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="onboarding" />
      <Stack.Screen name="quest-setup" />
      <Stack.Screen name="game" />
      <Stack.Screen name="completion" />
      <Stack.Screen name="history/index" />
      <Stack.Screen name="history/[id]" />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <StatusBar style="dark" />
      <RootLayoutInner />
    </QueryClientProvider>
  );
}
