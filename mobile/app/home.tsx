import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useUserStore } from '@/store/useUserStore';
import { COLORS, FONTS } from '@/constants';

/**
 * Экран навигации (домашний) — показывается после онбординга/сплэша.
 *
 * Отсюда два пути:
 * - «Новый квест» → /quest-setup (настройка и старт)
 * - «Мои истории» → /history (список сохранённых прохождений, максимум 5 — лимит на бэке)
 */
export default function HomeScreen() {
  const { userName } = useUserStore();

  return (
    <View style={styles.container}>
      {/* Шапка: логотип-глаз и приветствие по имени */}
      <View style={styles.header}>
        <Ionicons name="eye" size={48} color={COLORS.text} />
        <Text style={styles.title}>Zыrk</Text>
        {userName && <Text style={styles.greeting}>Привет, {userName}!</Text>}
      </View>

      <View style={styles.actions}>
        {/* Основное действие — начать новый квест */}
        <TouchableOpacity
          style={styles.primaryButton}
          onPress={() => router.push('/quest-setup')}
          activeOpacity={0.8}
        >
          <Ionicons name="play" size={20} color={COLORS.buttonText} />
          <Text style={styles.primaryButtonText}>Новый квест</Text>
        </TouchableOpacity>

        {/* Вторичное действие — читать прошлые истории */}
        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() => router.push('/history')}
          activeOpacity={0.8}
        >
          <Ionicons name="book-outline" size={20} color={COLORS.text} />
          <Text style={styles.secondaryButtonText}>Мои истории</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  header: {
    alignItems: 'center',
    marginBottom: 48,
  },
  title: {
    fontSize: 36,
    fontWeight: '700',
    color: COLORS.text,
    letterSpacing: -1,
    marginTop: 8,
  },
  greeting: {
    fontSize: FONTS.body,
    color: COLORS.textSecondary,
    marginTop: 8,
  },
  actions: {
    gap: 12,
  },
  primaryButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.buttonBg,
    borderRadius: 12,
    paddingVertical: 16,
  },
  primaryButtonText: {
    color: COLORS.buttonText,
    fontSize: FONTS.button,
    fontWeight: '600',
  },
  secondaryButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingVertical: 16,
  },
  secondaryButtonText: {
    color: COLORS.text,
    fontSize: FONTS.button,
    fontWeight: '600',
  },
});
