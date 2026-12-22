import React from 'react';
import {
  TouchableOpacity, Text, StyleSheet, ActivityIndicator, ViewStyle,
} from 'react-native';
import { COLORS, FONTS } from '@/src/shared/config';

interface Props {
  label: string;
  onPress: () => void;
  loading?: boolean;    // Показывает спиннер и блокирует повторное нажатие
  disabled?: boolean;
  style?: ViewStyle;
}

/**
 * Кнопка выбора в игровом экране.
 * Крупная, минималистичная, с состоянием загрузки.
 */
export function ChoiceButton({ label, onPress, loading, disabled, style }: Props) {
  const isDisabled = loading || disabled;

  return (
    <TouchableOpacity
      style={[styles.button, isDisabled && styles.disabled, style]}
      onPress={onPress}
      disabled={isDisabled}
      activeOpacity={0.7}
    >
      {loading ? (
        <ActivityIndicator color={COLORS.buttonText} size="small" />
      ) : (
        <Text style={styles.label}>{label}</Text>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    backgroundColor: COLORS.buttonBg,
    borderRadius: 12,
    paddingVertical: 16,
    paddingHorizontal: 20,
    marginVertical: 6,
    alignItems: 'center',
    minHeight: 56, // Достаточно большая зона нажатия
  },
  disabled: {
    opacity: 0.4,
  },
  label: {
    color: COLORS.buttonText,
    fontSize: FONTS.button,
    fontWeight: '500',
    textAlign: 'center',
    lineHeight: 22,
  },
});
