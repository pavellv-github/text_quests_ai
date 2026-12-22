import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, KeyboardAvoidingView, Platform,
} from 'react-native';
import { router } from 'expo-router';
import { useUserStore } from '@/src/entities/user';
import { COLORS, FONTS } from '@/src/shared/config';

/**
 * Экран первого запуска — ввод имени пользователя.
 *
 * Показывается один раз; после сохранения `isOnboardingDone = true`
 * и Splash-экран больше никогда сюда не редиректит.
 * Имя сохраняется в AsyncStorage через `useUserStore.setUserName()`.
 */
export default function OnboardingScreen() {
  const [name, setName] = useState('');
  const { setUserName } = useUserStore();

  const canContinue = name.trim().length >= 1;

  async function handleContinue() {
    if (!canContinue) return;
    await setUserName(name.trim());
    router.replace('/home'); // после ввода имени — на экран навигации
  }

  return (
    // KeyboardAvoidingView поднимает контент при открытии клавиатуры
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={styles.content}>
        <Text style={styles.title}>Как вас зовут?</Text>
        <Text style={styles.subtitle}>Имя будет использоваться по умолчанию для героя</Text>

        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          placeholder="Введите имя..."
          placeholderTextColor={COLORS.textSecondary}
          maxLength={50}
          returnKeyType="done"
          onSubmitEditing={handleContinue}
          autoFocus
        />

        <TouchableOpacity
          style={[styles.button, !canContinue && styles.buttonDisabled]}
          onPress={handleContinue}
          disabled={!canContinue}
          activeOpacity={0.8}
        >
          <Text style={styles.buttonText}>Продолжить</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 16,
  },
  title: {
    fontSize: FONTS.title,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: FONTS.caption,
    color: COLORS.textSecondary,
    marginBottom: 8,
  },
  input: {
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: FONTS.body,
    color: COLORS.text,
    backgroundColor: COLORS.background,
  },
  button: {
    backgroundColor: COLORS.buttonBg,
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 8,
  },
  buttonDisabled: {
    opacity: 0.3,
  },
  buttonText: {
    color: COLORS.buttonText,
    fontSize: FONTS.button,
    fontWeight: '600',
  },
});
