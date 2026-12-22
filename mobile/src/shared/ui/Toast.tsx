import { COLORS } from '@/src/shared/config';
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Animated, Text, StyleSheet, Dimensions } from 'react-native';

const SCREEN_WIDTH = Dimensions.get('window').width;

interface Props {
  message: string;
  visible: boolean;
  type?: 'error' | 'info' | 'retry';
  onHide: () => void;
  duration?: number; // мс, по умолчанию 3500
}

/**
 * Всплывающее уведомление снизу экрана.
 * Появляется снизу вверх, автоматически скрывается через duration мс.
 */
export function Toast({ message, visible, type = 'error', onHide, duration = 3500 }: Props) {
  const translateY = useRef(new Animated.Value(100)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;

    // Появление
    Animated.parallel([
      Animated.timing(translateY, { toValue: 0, duration: 250, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: 250, useNativeDriver: true }),
    ]).start();

    // Автоскрытие
    const timer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(translateY, { toValue: 100, duration: 250, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0, duration: 250, useNativeDriver: true }),
      ]).start(onHide);
    }, duration);

    return () => clearTimeout(timer);
  }, [visible, message]);

  if (!visible) return null;

  return (
    <Animated.View style={[
      styles.container,
      type === 'error' ? styles.error : styles.info,
      { opacity, transform: [{ translateY }] },
    ]}>
      <Text style={styles.text}>{message}</Text>
    </Animated.View>
  );
}

// ─── Хук для удобного использования ─────────────────────────────────────────


interface ToastState {
  visible: boolean;
  message: string;
  type: 'error' | 'info' | 'retry';
}

export function useToast() {
  const [toast, setToast] = useState<ToastState>({
    visible: false,
    message: '',
    type: 'error',
  });

  const showToast = useCallback((message: string, type: 'error' | 'info' | 'retry' = 'error') => {
    setToast({ visible: true, message, type });
  }, []);

  const hideToast = useCallback(() => {
    setToast((prev) => ({ ...prev, visible: false }));
  }, []);

  return { toast, showToast, hideToast };
}

// ─── Стили ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: 40,
    left: 20,
    right: 20,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 18,
    zIndex: 999,
    shadowColor: COLORS.text,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 8,
  },
  error: {
    backgroundColor: COLORS.toastBackground,
  },
  info: {
    backgroundColor: COLORS.toastSecondary,
  },
  text: {
    color: COLORS.background,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
});
