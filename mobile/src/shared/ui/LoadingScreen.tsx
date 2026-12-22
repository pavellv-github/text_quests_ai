import React from 'react';
import { View, ActivityIndicator, Text, StyleSheet } from 'react-native';
import { COLORS, FONTS } from '@/src/shared/config';

interface Props {
  message?: string;
}

/**
 * Полноэкранный индикатор загрузки — показывается
 * пока идёт запрос к OpenAI через backend.
 */
export function LoadingScreen({ message = 'История создаётся...' }: Props) {
  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color={COLORS.text} />
      <Text style={styles.message}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 20,
  },
  message: {
    color: COLORS.textSecondary,
    fontSize: FONTS.body,
    textAlign: 'center',
  },
});
