import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  ScrollView, StyleSheet, SafeAreaView,
} from 'react-native';
import { router } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import { useUserStore } from '@/store/useUserStore';
import { useQuestStore } from '@/store/useQuestStore';
import { createQuest, ApiError } from '@/services/api';
import { Toast, useToast } from '@/components/Toast';
import { GENRES, STORY_SIZES, DIFFICULTIES, COLORS, FONTS } from '@/constants';

/**
 * Экран настройки квеста — выбор жанра, сложности, размера истории.
 *
 * После нажатия «Начать» вызывает `POST /quest/create` через `useMutation`.
 * Пока мутация в состоянии pending — кнопка заблокирована, показывается текст «Создаём историю...».
 *
 * ## Chip-паттерн выбора
 * Каждая секция (жанр, размер, сложность) рендерит набор `<Chip>` компонентов.
 * Выбранный чип хранится в локальном state; стиль выбранного чипа инвертирован (тёмный фон).
 *
 * ## Компоненты Section и Chip
 * Вынесены в конец файла — локальные вспомогательные компоненты, не нужны в других экранах.
 */
export default function QuestSetupScreen() {
  const { userName } = useUserStore();
  const { setQuestSetup, setCurrentStep } = useQuestStore();

  const [heroName, setHeroName] = useState(userName || '');
  const [genre, setGenre] = useState<string>(GENRES[0]);
  const [difficulty, setDifficulty] = useState<string>(DIFFICULTIES[1]); // По умолчанию «Средняя»
  const [totalSteps, setTotalSteps] = useState<number>(STORY_SIZES[1]);   // По умолчанию 50

  // Мутация TanStack Query — управляет состоянием запроса (loading, error)
  const { toast, showToast, hideToast } = useToast();

  const mutation = useMutation({
    mutationFn: () => createQuest({ heroName, genre, difficulty, totalSteps }),
    onSuccess: (data) => {
      setQuestSetup({ heroName, genre, difficulty, totalSteps });
      setCurrentStep(data);
      router.push('/game');
    },
    onError: (error: Error) => {
      // Лимит токенов исчерпан (свой суточный бюджет или баланс провайдера) —
      // это не временный сбой, тостом не отделаться, ведём на отдельный экран.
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

      // ApiError уже содержит читаемое сообщение от сервера
      const msg = error instanceof ApiError
        ? error.message
        : 'Ошибка создания квеста. Попробуйте ещё раз.';
      showToast(msg);
    },
  });

  function handleStart() {
    if (!heroName.trim()) return;
    mutation.mutate();
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.screenTitle}>Новое приключение</Text>

        {/* Имя героя */}
        <Section title="Имя героя">
          <TextInput
            style={styles.input}
            value={heroName}
            onChangeText={setHeroName}
            placeholder="Введите имя героя..."
            placeholderTextColor={COLORS.textSecondary}
            maxLength={50}
          />
        </Section>

        {/* Жанр */}
        <Section title="Жанр">
          <View style={styles.chips}>
            {GENRES.map((g) => (
              <Chip key={g} label={g} selected={genre === g} onPress={() => setGenre(g)} />
            ))}
          </View>
        </Section>

        {/* Размер истории */}
        <Section title="Размер истории" hint="количество решений">
          <View style={styles.chips}>
            {STORY_SIZES.map((s) => (
              <Chip
                key={s}
                label={String(s)}
                selected={totalSteps === s}
                onPress={() => setTotalSteps(s)}
              />
            ))}
          </View>
        </Section>

        {/* Сложность */}
        <Section title="Сложность">
          <View style={styles.chips}>
            {DIFFICULTIES.map((d) => (
              <Chip
                key={d}
                label={d}
                selected={difficulty === d}
                onPress={() => setDifficulty(d)}
              />
            ))}
          </View>
        </Section>

        {/* Кнопка старта */}
        <TouchableOpacity
          style={[styles.startButton, mutation.isPending && styles.buttonDisabled]}
          onPress={handleStart}
          disabled={mutation.isPending || !heroName.trim()}
          activeOpacity={0.8}
        >
          <Text style={styles.startButtonText}>
            {mutation.isPending ? 'Создаём историю...' : 'Начать приключение'}
          </Text>
        </TouchableOpacity>

        {/* Ссылка на историю прохождений */}
        <TouchableOpacity
          style={styles.historyLink}
          onPress={() => router.push('/history')}
        >
          <Text style={styles.historyLinkText}>История прохождений</Text>
        </TouchableOpacity>
      </ScrollView>

      <Toast
        message={toast.message}
        visible={toast.visible}
        type={toast.type}
        onHide={hideToast}
      />
    </SafeAreaView>
  );
}

// ─── Вспомогательные компоненты ──────────────────────────────────────────────

function Section({
  title, hint, children,
}: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {hint && <Text style={styles.sectionHint}>{hint}</Text>}
      </View>
      {children}
    </View>
  );
}

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity
      style={[styles.chip, selected && styles.chipSelected]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </TouchableOpacity>
  );
}

// ─── Стили ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  scroll: { padding: 24, paddingBottom: 48 },
  screenTitle: {
    fontSize: FONTS.title,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 32,
  },
  section: { marginBottom: 28 },
  sectionHeader: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginBottom: 12 },
  sectionTitle: { fontSize: FONTS.heading, fontWeight: '600', color: COLORS.text },
  sectionHint: { fontSize: FONTS.caption, color: COLORS.textSecondary },
  input: {
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: FONTS.body,
    color: COLORS.text,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  chipSelected: {
    backgroundColor: COLORS.buttonBg,
    borderColor: COLORS.buttonBg,
  },
  chipText: { fontSize: FONTS.caption, color: COLORS.text, fontWeight: '500' },
  chipTextSelected: { color: COLORS.buttonText },
  startButton: {
    backgroundColor: COLORS.buttonBg,
    borderRadius: 14,
    paddingVertical: 18,
    alignItems: 'center',
    marginTop: 16,
  },
  buttonDisabled: { opacity: 0.5 },
  startButtonText: { color: COLORS.buttonText, fontSize: FONTS.button, fontWeight: '600' },
  error: { color: '#cc0000', fontSize: FONTS.caption, marginTop: 12, textAlign: 'center' },
  historyLink: { marginTop: 24, alignItems: 'center' },
  historyLinkText: { color: COLORS.textSecondary, fontSize: FONTS.body, textDecorationLine: 'underline' },
});
