import React, { useEffect, useRef } from 'react';
import { View, Text, Animated, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { useUserStore } from '@/store/useUserStore';
import { COLORS, FONTS } from '@/constants';

/**
 * Экран Splash — логотип с плавным появлением и исчезновением.
 * После анимации редиректит на онбординг или настройку квеста.
 */
export default function SplashScreen() {
  const opacity = useRef(new Animated.Value(0)).current;
  const { isOnboardingDone } = useUserStore();

  useEffect(() => {
    // Плавное появление за 800ms, пауза, исчезновение за 600ms
    Animated.sequence([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 800,
        useNativeDriver: true,
      }),
      Animated.delay(1500),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 600,
        useNativeDriver: true,
      }),
    ]).start(() => {
      // После анимации — переход на нужный экран
      if (isOnboardingDone) {
        router.replace('/quest-setup');
      } else {
        router.replace('/onboarding');
      }
    });
  }, []);

  return (
    <View style={styles.container}>
      <Animated.View style={{ opacity }}>
        {/* Логотип — текст. В будущем заменить на Image */}
        <Text style={styles.logo}>AI Quest</Text>
        <Text style={styles.tagline}>Твоя история, твои решения</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  logo: {
    fontSize: 42,
    fontWeight: '700',
    color: COLORS.text,
    textAlign: 'center',
    letterSpacing: -1,
  },
  tagline: {
    fontSize: FONTS.body,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 8,
  },
});
