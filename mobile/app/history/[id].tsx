import React from 'react';
import {
  View, Text, ScrollView, StyleSheet,
  SafeAreaView, ActivityIndicator, TouchableOpacity,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { getQuestHistory } from '@/src/entities/quest';
import { COLORS, FONTS } from '@/src/shared/config';

/**
 * Экран полного прочтения квеста — все сцены и выборы по порядку.
 *
 * ID берётся из URL-параметра (`/history/[id]`), передаётся в `useQuery`.
 * `enabled: !!id` — не делает запрос пока id не определён (защита от undefined).
 *
 * Отображение шагов:
 * - Номер шага / «Финал» (для последнего)
 * - Текст сцены
 * - Выбор игрока (если `choiceMade !== null`)
 *
 * Последний шаг (финал) не имеет выбора — квест завершён.
 */
export default function QuestDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  const { data, isLoading, isError } = useQuery({
    queryKey: ['history', id],
    queryFn: () => getQuestHistory(id),
    enabled: !!id,
  });

  if (isLoading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator color={COLORS.text} />
        </View>
      </SafeAreaView>
    );
  }

  if (isError || !data) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Text style={styles.errorText}>Не удалось загрузить квест</Text>
          <TouchableOpacity onPress={() => router.back()}>
            <Text style={styles.back}>← Назад</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      {/* Кнопка назад */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.back}>← Назад</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Название и метаданные */}
        <Text style={styles.title}>{data.title}</Text>
        <Text style={styles.meta}>
          {data.genre} · {data.difficulty} · Герой: {data.heroName}
        </Text>

        <View style={styles.divider} />

        {/* Все шаги истории */}
        {data.steps.map((step, index) => (
          <View key={step.stepNumber} style={styles.stepBlock}>
            {/* Номер шага */}
            <Text style={styles.stepNumber}>
              {index === data.steps.length - 1 ? 'Финал' : `Шаг ${step.stepNumber}`}
            </Text>

            {/* Текст сцены */}
            <Text style={styles.sceneText}>{step.sceneText}</Text>

            {/* Выбор игрока (если есть) */}
            {step.choiceMade && (
              <View style={styles.choiceBlock}>
                <Text style={styles.choiceArrow}>→</Text>
                <Text style={styles.choiceText}>{step.choiceMade}</Text>
              </View>
            )}
          </View>
        ))}

        <View style={styles.divider} />
        <Text style={styles.finEnd}>~ Конец ~</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  header: { paddingHorizontal: 24, paddingTop: 16, paddingBottom: 8 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
  errorText: { color: COLORS.error, fontSize: FONTS.body },
  back: { color: COLORS.textSecondary, fontSize: FONTS.body },
  scroll: { paddingHorizontal: 24, paddingBottom: 48 },
  title: { fontSize: FONTS.title, fontWeight: '700', color: COLORS.text, marginBottom: 8 },
  meta: { fontSize: FONTS.caption, color: COLORS.textSecondary, marginBottom: 4 },
  divider: { height: 1, backgroundColor: COLORS.border, marginVertical: 24 },
  stepBlock: { marginBottom: 32 },
  stepNumber: {
    fontSize: FONTS.caption,
    fontWeight: '700',
    color: COLORS.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 10,
  },
  sceneText: { fontSize: FONTS.body, color: COLORS.text, lineHeight: 26 },
  choiceBlock: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 14,
    paddingLeft: 4,
    gap: 8,
  },
  choiceArrow: { fontSize: FONTS.body, color: COLORS.textSecondary, marginTop: 1 },
  choiceText: {
    flex: 1,
    fontSize: FONTS.body,
    color: COLORS.textSecondary,
    fontStyle: 'italic',
    lineHeight: 24,
  },
  finEnd: { textAlign: 'center', color: COLORS.textSecondary, fontSize: FONTS.body, fontStyle: 'italic' },
});
