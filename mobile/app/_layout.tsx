import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { View, ActivityIndicator } from 'react-native';
import * as Sentry from '@sentry/react-native';
import { useUserStore } from '@/src/entities/user';
import { getDeviceId } from '@/src/shared/api/device';
import { COLORS } from '@/src/shared/config';

/**
 * Crash-репорты для бета-теста: без них «у меня не работает» от тестера
 * не воспроизвести. DSN задаётся через EXPO_PUBLIC_SENTRY_DSN (eas.json / .env);
 * без DSN Sentry просто выключен (enabled: false) — локальная разработка
 * не шлёт ничего и не падает.
 *
 * Инициализация на уровне модуля (до первого рендера) — чтобы поймать
 * и ошибки самого старта приложения.
 */
Sentry.init({
  dsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
  enabled: !!process.env.EXPO_PUBLIC_SENTRY_DSN,
  // Для маленькой группы тестеров шлём 100% трейсов — данных мало, каждый ценен
  tracesSampleRate: 1.0,
});

// Привязываем события к анонимному deviceId — тестер из письма фидбека
// сможет назвать свой ID, и мы найдём его крэши в Sentry.
getDeviceId()
  .then((id) => Sentry.setUser({ id }))
  .catch(() => { /* нет id — события останутся анонимными, не критично */ });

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

function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <StatusBar style="dark" />
      <RootLayoutInner />
    </QueryClientProvider>
  );
}

// Sentry.wrap оборачивает корневой компонент в ErrorBoundary —
// ловит ошибки рендера React, а не только нативные крэши и JS-исключения.
export default Sentry.wrap(RootLayout);
