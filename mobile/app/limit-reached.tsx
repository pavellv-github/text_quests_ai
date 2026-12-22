import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, SafeAreaView } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuestStore } from '@/src/entities/quest';
import { COLORS, FONTS } from '@/src/shared/config';

/**
 * Экран «лимит токенов исчерпан».
 *
 * Два возможных сценария (различаются параметром `variant`):
 * 1. `daily` — сработал НАШ суточный бюджет (DAILY_TOKEN_BUDGET_EXCEEDED).
 *    Известно время сброса (`resetAt`) — показываем обратный отсчёт до полуночи UTC,
 *    по истечении которого кнопка меняется на «Попробовать снова».
 * 2. `quota` — у AI-провайдера реально закончился баланс (AI_QUOTA_EXCEEDED).
 *    Момент восстановления неизвестен — таймера нет, только пояснение и кнопка «Назад».
 *
 * Параметры передаются через router.push({ pathname: '/limit-reached', params }) —
 * см. onError в quest-setup.tsx и game.tsx.
 */
export default function LimitReachedScreen() {
  const { variant, message, resetAt } = useLocalSearchParams<{
    variant?: string;
    message?: string;
    resetAt?: string;
  }>();

  const isDaily = variant === 'daily';
  const { resetQuest } = useQuestStore();

  // ── Таймер обратного отсчёта (только для варианта `daily`) ──
  const [remainingMs, setRemainingMs] = useState<number>(() => msUntil(resetAt));

  useEffect(() => {
    if (!isDaily || !resetAt) return;

    // Обновляем остаток раз в секунду — этого достаточно для читаемого таймера
    const interval = setInterval(() => {
      setRemainingMs(msUntil(resetAt));
    }, 1000);

    return () => clearInterval(interval);
  }, [isDaily, resetAt]);

  const timerExpired = isDaily && remainingMs <= 0;

  function handlePrimaryAction() {
    // Если таймер истёк — пробуем снова (сбрасываем застрявший квест и возвращаемся к настройке).
    // Если ещё ждём или это quota-ошибка — просто уходим на главный экран (навигация).
    resetQuest();
    router.replace(timerExpired ? '/quest-setup' : '/home');
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <Text style={styles.icon}>⏳</Text>

        <Text style={styles.heading}>
          {isDaily ? 'Дневной лимит токенов исчерпан' : 'Токены AI закончились'}
        </Text>

        <Text style={styles.message}>
          {message || (isDaily
            ? 'Приложение израсходовало суточный бюджет запросов к AI.'
            : 'У AI-провайдера закончился баланс — квесты временно недоступны.')}
        </Text>

        {/* Таймер показываем только когда знаем момент сброса и он ещё не наступил */}
        {isDaily && resetAt && !timerExpired && (
          <View style={styles.timerBox}>
            <Text style={styles.timerLabel}>Обновится через</Text>
            <Text style={styles.timerValue}>{formatDuration(remainingMs)}</Text>
          </View>
        )}

        {/* Для quota-ошибки таймера нет — поясняем что делать вместо него */}
        {!isDaily && (
          <Text style={styles.hint}>
            Пополните баланс у провайдера или смените его в настройках сервера (AI_PROVIDER в .env).
          </Text>
        )}

        <View style={styles.buttons}>
          <TouchableOpacity style={styles.primaryButton} onPress={handlePrimaryAction} activeOpacity={0.8}>
            <Text style={styles.primaryButtonText}>
              {timerExpired ? 'Попробовать снова' : 'На главный экран'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

// ─── Вспомогательные функции ─────────────────────────────────────────────────

/** Сколько миллисекунд осталось до resetAt. Если resetAt не задан — 0 (таймер не показываем). */
function msUntil(resetAt?: string): number {
  if (!resetAt) return 0;
  return new Date(resetAt).getTime() - Date.now();
}

/** Форматирует миллисекунды в ЧЧ:ММ:СС для отображения в таймере. */
function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours   = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

// ─── Стили ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
    gap: 16,
  },
  icon: { fontSize: 48, marginBottom: 8 },
  heading: { fontSize: FONTS.title, fontWeight: '700', color: COLORS.text, textAlign: 'center' },
  message: {
    fontSize: FONTS.body,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
  },
  hint: {
    fontSize: FONTS.caption,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: -4,
  },
  timerBox: {
    alignItems: 'center',
    gap: 4,
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: COLORS.border,
    marginVertical: 8,
  },
  timerLabel: { fontSize: FONTS.caption, color: COLORS.textSecondary },
  timerValue: { fontSize: 32, fontWeight: '700', color: COLORS.text, fontVariant: ['tabular-nums'] },
  buttons: { width: '100%', gap: 12, marginTop: 8 },
  primaryButton: {
    backgroundColor: COLORS.buttonBg,
    borderRadius: 14,
    paddingVertical: 18,
    alignItems: 'center',
  },
  primaryButtonText: { color: COLORS.buttonText, fontSize: FONTS.button, fontWeight: '600' },
});
