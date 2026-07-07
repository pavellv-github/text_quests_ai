import React, { useRef, useEffect } from 'react';
import {
  View, Text, ScrollView, StyleSheet,
  SafeAreaView, Animated, TouchableOpacity,
} from 'react-native';
import { router } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import { useQuestStore } from '@/store/useQuestStore';
import { makeStep, ApiError } from '@/services/api';
import { ChoiceButton } from '@/components/ChoiceButton';
import { Toast, useToast } from '@/components/Toast';
import { COLORS, FONTS } from '@/constants';

/**
 * Игровой экран — основной экран взаимодействия.
 *
 * ## Анимация переходов между сценами
 * При нажатии кнопки выбора текущая сцена плавно затемняется (opacity 1→0.3),
 * а после получения ответа от сервера снова появляется (0.3→1).
 * `useNativeDriver: true` — анимация работает на нативном потоке, не блокирует JS.
 *
 * ## Retry-механизм
 * `lastChoice` — ref (не state!), чтобы сохранять выбор без ре-рендера.
 * Кнопка «Повторить» появляется только при retryable-ошибках (таймаут, сетевой сбой).
 * Не-retryable ошибки (rate limit, auth) — только Toast без кнопки повтора.
 *
 * ## Автопереход на Completion
 * Когда `data.finished = true`, ждём 4 секунды (игрок читает финальную сцену),
 * затем router.replace('/completion'). replace вместо push — нельзя вернуться назад.
 */
export default function GameScreen() {
  const {
    sessionId, title, scene, choices,
    currentStep, totalSteps, finished,
    setCurrentStep,
  } = useQuestStore();

  /** Управляет прозрачностью сцены во время загрузки следующего шага */
  const sceneOpacity = useRef(new Animated.Value(1)).current;
  const scrollRef    = useRef<ScrollView>(null);
  /**
   * Сохраняем последний выбор чтобы кнопка retry могла его повторить.
   * Ref (не state) — изменение не вызывает ре-рендер.
   */
  const lastChoice   = useRef<string | null>(null);

  const { toast, showToast, hideToast } = useToast();

  const mutation = useMutation({
    // currentStep уходит на сервер как «шаг, на который отвечаю» —
    // дубль запроса (даблтап/повтор) получит 409 вместо второй генерации
    mutationFn: (choice: string) => makeStep(sessionId!, choice, currentStep),

    onMutate: (choice) => {
      lastChoice.current = choice;
      // Затемняем текущую сцену перед загрузкой следующей
      Animated.timing(sceneOpacity, {
        toValue: 0.3,
        duration: 200,
        useNativeDriver: true,
      }).start();
    },

    onSuccess: (data) => {
      setCurrentStep(data);
      scrollRef.current?.scrollTo({ y: 0, animated: false });
      Animated.timing(sceneOpacity, {
        toValue: 1, duration: 400, useNativeDriver: true,
      }).start();
      if (data.finished) {
        setTimeout(() => router.replace('/completion'), 4000);
      }
    },

    onError: (error: Error) => {
      // Восстанавливаем сцену — игрок должен видеть варианты выбора
      Animated.timing(sceneOpacity, {
        toValue: 1, duration: 200, useNativeDriver: true,
      }).start();

      // Лимит токенов исчерпан — прогресс квеста уже не спасти повтором,
      // уводим игрока на отдельный экран вместо тоста поверх игры.
      if (error instanceof ApiError && error.isTokenLimitReached) {
        router.push({
          pathname: '/limit-reached',
          params: {
            variant: error.isDailyBudgetExceeded ? 'daily' : 'quota',
            message: error.message,
            resetAt: error.details?.resetAt ?? '',
          },
        });
        return;
      }

      // Дубль шага (409): сервер уже обработал этот выбор — например,
      // ответ первого запроса потерялся в сети, а повтор пришёл вторым.
      // Повторять бессмысленно, просто сообщаем без кнопки retry.
      if (error instanceof ApiError && error.isDuplicateStep) {
        showToast(error.message, 'error');
        return;
      }

      // ApiError содержит читаемое сообщение от сервера
      const msg = error instanceof ApiError
        ? error.message
        : 'Ошибка соединения. Попробуйте ещё раз.';

      showToast(msg, error instanceof ApiError && error.isRetryable ? 'retry' : 'error');
    },
  });

  useEffect(() => {
    if (!sessionId) router.replace('/quest-setup');
  }, [sessionId]);

  if (!sessionId) return null;

  const progress   = Math.round((currentStep / totalSteps) * 100);
  const isRetrying = toast.visible && toast.type === 'retry';

  return (
    <SafeAreaView style={styles.safe}>

      {/* ── Шапка ── */}
      <View style={styles.header}>
        <Text style={styles.title} numberOfLines={2}>{title}</Text>
        <View style={styles.progressBar}>
          <View style={[styles.progressFill, { width: `${progress}%` }]} />
        </View>
        <Text style={styles.stepLabel}>{currentStep} / {totalSteps}</Text>
      </View>

      {/* ── Сцена ── */}
      <ScrollView
        ref={scrollRef}
        style={styles.sceneScroll}
        contentContainerStyle={styles.sceneContent}
        showsVerticalScrollIndicator={false}
      >
        <Animated.Text style={[styles.sceneText, { opacity: sceneOpacity }]}>
          {scene}
        </Animated.Text>
      </ScrollView>

      {/* ── Варианты выбора ── */}
      <View style={styles.choices}>
        {finished ? (
          <Text style={styles.finishedHint}>История подходит к концу...</Text>
        ) : (
          choices.map((choice, index) => (
            <ChoiceButton
              key={`${currentStep}-${index}`}
              label={choice}
              onPress={() => mutation.mutate(choice)}
              loading={mutation.isPending && mutation.variables === choice}
              disabled={mutation.isPending}
            />
          ))
        )}

        {/* Кнопка повтора — появляется только на retryable ошибках */}
        {mutation.isError && isRetrying && lastChoice.current && (
          <TouchableOpacity
            style={styles.retryButton}
            onPress={() => {
              hideToast();
              mutation.mutate(lastChoice.current!);
            }}
          >
            <Text style={styles.retryText}>↻ Повторить попытку</Text>
          </TouchableOpacity>
        )}
      </View>

      <Toast
        message={toast.message}
        visible={toast.visible}
        type="error"
        onHide={hideToast}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },

  header: { paddingHorizontal: 24, paddingTop: 16, paddingBottom: 12 },
  title: { fontSize: FONTS.heading, fontWeight: '700', color: COLORS.text, marginBottom: 10 },
  progressBar: { height: 3, backgroundColor: COLORS.border, borderRadius: 2, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: COLORS.text, borderRadius: 2 },
  stepLabel: { fontSize: FONTS.caption, color: COLORS.textSecondary, marginTop: 6, textAlign: 'right' },

  sceneScroll: { flex: 1 },
  sceneContent: { paddingHorizontal: 24, paddingVertical: 16 },
  sceneText: { fontSize: FONTS.body, color: COLORS.text, lineHeight: 26 },

  choices: {
    paddingHorizontal: 24,
    paddingBottom: 24,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  finishedHint: {
    textAlign: 'center',
    color: COLORS.textSecondary,
    fontSize: FONTS.body,
    paddingVertical: 16,
    fontStyle: 'italic',
  },
  retryButton: {
    marginTop: 8,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
  },
  retryText: { color: COLORS.text, fontSize: FONTS.button, fontWeight: '500' },
});
