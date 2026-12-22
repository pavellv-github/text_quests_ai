import React from 'react';
import {
  View, Text, FlatList, TouchableOpacity,
  StyleSheet, SafeAreaView, ActivityIndicator,
} from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { getQuestSessions, QuestSession } from '@/src/entities/quest';
import { COLORS, FONTS } from '@/src/shared/config';

/**
 * Экран «История прохождений» — список всех квестов.
 *
 * Загружает сессии через `GET /quest/sessions` (TanStack Query `useQuery`).
 * Показывает три состояния: loading / error с кнопкой повтора / список карточек.
 *
 * Тап по карточке переходит на `/history/[id]` — полный текст конкретного квеста.
 */
export default function HistoryScreen() {
  const { data: sessions, isLoading, isError, refetch } = useQuery({
    queryKey: ['sessions'],
    queryFn: getQuestSessions,
  });

  function formatDate(dateStr: string) {
    return new Date(dateStr).toLocaleDateString('ru-RU', {
      day: 'numeric', month: 'long', year: 'numeric',
    });
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.back}>← Назад</Text>
        </TouchableOpacity>
        <Text style={styles.heading}>История прохождений</Text>
      </View>

      {isLoading && (
        <View style={styles.center}>
          <ActivityIndicator color={COLORS.text} />
        </View>
      )}

      {isError && (
        <View style={styles.center}>
          <Text style={styles.errorText}>Ошибка загрузки</Text>
          <TouchableOpacity onPress={() => refetch()}>
            <Text style={styles.retry}>Повторить</Text>
          </TouchableOpacity>
        </View>
      )}

      {sessions && sessions.length === 0 && (
        <View style={styles.center}>
          <Text style={styles.empty}>Нет завершённых квестов</Text>
        </View>
      )}

      <FlatList
        data={sessions}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <QuestCard
            session={item}
            date={formatDate(item.createdAt)}
            onPress={() => router.push(`/history/${item.id}`)}
          />
        )}
      />
    </SafeAreaView>
  );
}

function QuestCard({
  session, date, onPress,
}: { session: QuestSession; date: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.75}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardTitle} numberOfLines={1}>{session.title || 'Без названия'}</Text>
        {session.finished && <View style={styles.finishedBadge}><Text style={styles.finishedBadgeText}>✓</Text></View>}
      </View>
      <Text style={styles.cardMeta}>{session.genre} · {session.difficulty} · {session.currentStep} шагов</Text>
      <Text style={styles.cardDate}>{date}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  header: { padding: 24, paddingBottom: 8 },
  back: { color: COLORS.textSecondary, fontSize: FONTS.body, marginBottom: 12 },
  heading: { fontSize: FONTS.title, fontWeight: '700', color: COLORS.text },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
  errorText: { color: COLORS.error, fontSize: FONTS.body },
  retry: { color: COLORS.text, fontSize: FONTS.body, textDecorationLine: 'underline' },
  empty: { color: COLORS.textSecondary, fontSize: FONTS.body },
  list: { padding: 24, paddingTop: 12, gap: 12 },
  card: {
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 16,
    gap: 4,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitle: { flex: 1, fontSize: FONTS.body, fontWeight: '600', color: COLORS.text },
  finishedBadge: {
    backgroundColor: COLORS.text,
    borderRadius: 10,
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  finishedBadgeText: { color: COLORS.background, fontSize: 11 },
  cardMeta: { fontSize: FONTS.caption, color: COLORS.textSecondary },
  cardDate: { fontSize: FONTS.caption, color: COLORS.textSecondary },
});
