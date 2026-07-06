import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { View, ActivityIndicator } from 'react-native';
import { useUserStore } from '@/store/useUserStore';
import { COLORS } from '@/constants';

/**
 * QueryClient с минимальными настройками:
 * - retry: 1 — один автоматический повтор для запросов (не мутаций)
 * - staleTime: 0 — данные всегда «протухшие», refetch при каждом focus
 *
 * Создаётся вне компонента чтобы не пересоздаваться при ре-рендере.
 */
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 0 },
  },
});

/**
 * Внутренний layout, отделённый от QueryClientProvider.
 *
 * Зачем разделять RootLayout и RootLayoutInner?
 * QueryClientProvider должен быть снаружи, а хук useUserStore
 * нужен внутри — иначе нет доступа к QueryClient.
 * Разделение решает проблему порядка провайдеров.
 */
function RootLayoutInner() {
  const { isHydrated, hydrate } = useUserStore();

  // Читаем AsyncStorage один раз при монтировании приложения.
  // Пустой dep array — намеренно, `hydrate` — стабильная ссылка из Zustand.
  useEffect(() => {
    hydrate();
  }, []);

  // Гидратация-гейт: не рендерим Stack до чтения AsyncStorage.
  // Без этого Expo Router навигирует до того, как знает имя пользователя,
  // и может ошибочно направить на онбординг.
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
      <Stack.Screen name="home" />
      <Stack.Screen name="quest-setup" />
      <Stack.Screen name="game" />
      <Stack.Screen name="completion" />
      <Stack.Screen name="history/index" />
      <Stack.Screen name="history/[id]" />
      <Stack.Screen name="limit-reached" />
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
