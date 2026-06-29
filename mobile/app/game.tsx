import React, { useRef, useEffect } from 'react';
import {
  View, Text, ScrollView, StyleSheet,
  SafeAreaView, Animated,
} from 'react-native';
import { router } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import { useQuestStore } from '@/store/useQuestStore';
import { makeStep } from '@/services/api';
import { ChoiceButton } from '@/components/ChoiceButton';
import { Toast, useToast } from '@/components/Toast';
import { COLORS, FONTS } from '@/constants';

/**
 * Игровой экран — основной экран приложения.
 *
 * Структура:
 * - Верхняя часть: название истории + прогресс
 * - Центральная часть: текст текущей сцены (скролл)
 * - Нижняя часть: три кнопки выбора
 */
export default function GameScreen() {
  const {
    sessionId, title, scene, choices,
    currentStep, totalSteps, finished,
    setCurrentStep,
  } = useQuestStore();

  // Анимация появления текста при смене сцены
  const sceneOpacity = useRef(new Animated.Value(1)).current;
  const scrollRef = useRef<ScrollView>(null);
  const { toast, showToast, hideToast } = useToast();

  // Мутация для отправки выбора игрока
  const mutation = useMutation({
    mutationFn: (choice: string) => makeStep(sessionId!, choice),
    onMutate: () => {
      // Плавно скрываем старую сцену
      Animated.timing(sceneOpacity, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }).start();
    },
    onError: (error: Error) => {
      // Показываем понятное сообщение вместо сырой ошибки
      const msg = error.message.includes('429')
        ? 'Лимит API исчерпан. Проверьте баланс OpenAI.'
        : error.message.includes('Network') || error.message.includes('timeout')
        ? 'Нет соединения с сервером. Проверьте интернет.'
        : 'Ошибка сервера. Попробуйте ещё раз.';
      showToast(msg);
      // Восстанавливаем opacity сцены
      Animated.timing(sceneOpacity, { toValue: 1, duration: 200, useNativeDriver: true }).start();
    },
    onSuccess: (data) => {
      setCurrentStep(data);
      // Показываем новую сцену и скроллим вверх
      scrollRef.current?.scrollTo({ y: 0, animated: false });
      Animated.timing(sceneOpacity, {
        toValue: 1,
        duration: 400,
        useNativeDriver: true,
      }).start();

      if (data.finished) {
        // Небольшая задержка чтобы прочитать финальную сцену
        setTimeout(() => router.replace('/completion'), 4000);
      }
    },
  });

  // Если нет активной сессии — редирект на настройку
  useEffect(() => {
    if (!sessionId) router.replace('/quest-setup');
  }, [sessionId]);

  if (!sessionId) return null;

  const progress = Math.round((currentStep / totalSteps) * 100);

  return (
    <SafeAreaView style={styles.safe}>
      {/* ── Шапка: название и прогресс ── */}
      <View style={styles.header}>
        <Text style={styles.title} numberOfLines={2}>{title}</Text>
        <View style={styles.progressBar}>
          <View style={[styles.progressFill, { width: `${progress}%` }]} />
        </View>
        <Text style={styles.stepLabel}>{currentStep} / {totalSteps}</Text>
      </View>

      {/* ── Центр: текст сцены ── */}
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
          // Финальная сцена — нет вариантов, только надпись
          <Text style={styles.finishedHint}>История подходит к концу...</Text>
        ) : (
          choices.map((choice, index) => (
            <ChoiceButton
              key={`${currentStep}-${index}`}
              label={choice}
              onPress={() => mutation.mutate(choice)}
              loading={mutation.isPending}
              disabled={mutation.isPending}
            />
          ))
        )}

      </View>

      {/* Всплывающее уведомление об ошибке */}
      <Toast
        message={toast.message}
        visible={toast.visible}
        type={toast.type}
        onHide={hideToast}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },

  // Шапка
  header: { paddingHorizontal: 24, paddingTop: 16, paddingBottom: 12 },
  title: { fontSize: FONTS.heading, fontWeight: '700', color: COLORS.text, marginBottom: 10 },
  progressBar: {
    height: 3,
    backgroundColor: COLORS.border,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', backgroundColor: COLORS.text, borderRadius: 2 },
  stepLabel: {
    fontSize: FONTS.caption,
    color: COLORS.textSecondary,
    marginTop: 6,
    textAlign: 'right',
  },

  // Текст сцены
  sceneScroll: { flex: 1 },
  sceneContent: { paddingHorizontal: 24, paddingVertical: 16 },
  sceneText: {
    fontSize: FONTS.body,
    color: COLORS.text,
    lineHeight: 26,
  },

  // Варианты
  choices: {
    paddingHorizontal: 24,
    paddingBottom: 24,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 0, // ChoiceButton имеет собственный marginVertical
  },
  finishedHint: {
    textAlign: 'center',
    color: COLORS.textSecondary,
    fontSize: FONTS.body,
    paddingVertical: 16,
    fontStyle: 'italic',
  },
  error: {
    color: '#cc0000',
    fontSize: FONTS.caption,
    textAlign: 'center',
    marginTop: 8,
  },
});
