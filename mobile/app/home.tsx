import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Linking, Platform, Alert } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { useUserStore } from '@/src/entities/user';
import { getDeviceId } from '@/src/shared/api/device';
import { COLORS, FONTS, FEEDBACK_EMAIL } from '@/src/shared/config';

/**
 * Экран навигации (домашний) — показывается после онбординга/сплэша.
 *
 * Отсюда два пути:
 * - «Новый квест» → /quest-setup (настройка и старт)
 * - «Мои истории» → /history (список сохранённых прохождений, максимум 5 — лимит на бэке)
 * Плюс ссылка «Сообщить о проблеме» — фидбек тестеров на почту.
 */

/**
 * Открывает почтовый клиент с предзаполненным письмом фидбека.
 * В теле — версия приложения, платформа и deviceId: по этим данным
 * отчёт тестера можно сопоставить с его крэшами в Sentry.
 */
async function openFeedbackEmail() {
  const deviceId = await getDeviceId().catch(() => 'unknown');
  const version  = Constants.expoConfig?.version ?? '?';

  const subject = encodeURIComponent('Zыrk: отзыв о бета-версии');
  const body = encodeURIComponent(
    'Опишите проблему или идею:\n\n\n'
    + '— Служебная информация (не удаляйте) —\n'
    + `Версия: ${version} (${Platform.OS})\n`
    + `Устройство: ${deviceId}\n`,
  );

  const url = `mailto:${FEEDBACK_EMAIL}?subject=${subject}&body=${body}`;
  // canOpenURL на iOS без почтового клиента вернёт false — подскажем адрес вручную
  const canOpen = await Linking.canOpenURL(url).catch(() => false);
  if (canOpen) {
    await Linking.openURL(url);
  } else {
    Alert.alert('Почтовый клиент не найден', `Напишите нам на ${FEEDBACK_EMAIL}`);
  }
}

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

      {/* Фидбек тестеров: скромная ссылка внизу, не конкурирует с основными действиями */}
      <TouchableOpacity
        style={styles.feedbackLink}
        onPress={openFeedbackEmail}
        activeOpacity={0.6}
      >
        <Ionicons name="chatbubble-ellipses-outline" size={16} color={COLORS.textSecondary} />
        <Text style={styles.feedbackText}>Сообщить о проблеме</Text>
      </TouchableOpacity>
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
  feedbackLink: {
    position: 'absolute',
    bottom: 40,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 8, // увеличенная зона нажатия при мелком тексте
  },
  feedbackText: {
    color: COLORS.textSecondary,
    fontSize: FONTS.caption,
  },
});
