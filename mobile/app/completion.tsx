import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, SafeAreaView } from 'react-native';
import { router } from 'expo-router';
import { useQuestStore } from '@/src/entities/quest';
import { COLORS, FONTS } from '@/src/shared/config';

/**
 * Экран завершения квеста.
 *
 * Показывает название истории и статистику (жанр, количество шагов).
 * Две кнопки:
 * - «Читать историю» — переходит на `/history/[sessionId]`
 * - «Новый квест» — вызывает `resetQuest()` (очищает стейт) и переходит на setup
 *
 * На этот экран попадают автоматически через `setTimeout` из `game.tsx`
 * когда AI возвращает `finished: true`.
 */
export default function CompletionScreen() {
  const { sessionId, title, genre, currentStep, resetQuest } = useQuestStore();

  function handleReadHistory() {
    if (sessionId) router.push(`/history/${sessionId}`);
  }

  function handleNewQuest() {
    resetQuest();
    router.replace('/quest-setup');
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        {/* Иконка завершения */}
        <Text style={styles.icon}>✦</Text>

        <Text style={styles.heading}>Приключение завершено</Text>
        <Text style={styles.title}>{title}</Text>

        <View style={styles.meta}>
          <MetaItem label="Жанр" value={genre} />
          <MetaItem label="Шагов пройдено" value={String(currentStep)} />
        </View>

        <View style={styles.buttons}>
          <TouchableOpacity style={styles.primaryButton} onPress={handleReadHistory} activeOpacity={0.8}>
            <Text style={styles.primaryButtonText}>Читать историю</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.secondaryButton} onPress={handleNewQuest} activeOpacity={0.8}>
            <Text style={styles.secondaryButtonText}>Новый квест</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

function MetaItem({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metaItem}>
      <Text style={styles.metaLabel}>{label}</Text>
      <Text style={styles.metaValue}>{value}</Text>
    </View>
  );
}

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
  title: {
    fontSize: FONTS.body,
    color: COLORS.textSecondary,
    textAlign: 'center',
    fontStyle: 'italic',
  },
  meta: {
    flexDirection: 'row',
    gap: 32,
    marginVertical: 16,
    paddingVertical: 16,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: COLORS.border,
    width: '100%',
    justifyContent: 'center',
  },
  metaItem: { alignItems: 'center', gap: 4 },
  metaLabel: { fontSize: FONTS.caption, color: COLORS.textSecondary },
  metaValue: { fontSize: FONTS.body, fontWeight: '600', color: COLORS.text },
  buttons: { width: '100%', gap: 12, marginTop: 8 },
  primaryButton: {
    backgroundColor: COLORS.buttonBg,
    borderRadius: 14,
    paddingVertical: 18,
    alignItems: 'center',
  },
  primaryButtonText: { color: COLORS.buttonText, fontSize: FONTS.button, fontWeight: '600' },
  secondaryButton: {
    backgroundColor: COLORS.buttonSecondaryBg,
    borderRadius: 14,
    paddingVertical: 18,
    alignItems: 'center',
  },
  secondaryButtonText: { color: COLORS.buttonSecondaryText, fontSize: FONTS.button, fontWeight: '500' },
});
