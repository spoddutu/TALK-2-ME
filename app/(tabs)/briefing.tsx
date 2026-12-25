import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  View as RNView,
} from 'react-native';

import { Text, View } from '@/components/Themed';
import { getActiveAIClient } from '@/src/ai/client';
import { listRoutines } from '@/src/db/repositories/routines';
import type { Routine } from '@/src/types/models';
import {
  loadMergedScheduleForRange,
  type BusyBlock,
} from '@/src/services/calendars/slotFinder';
import { formatInterval } from '@/src/utils/dateTimeDisplay';
import {
  getMorningBriefingEnabled,
  setMorningBriefingEnabled,
} from '@/src/services/notifications';

function startOfLocalDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function endOfLocalDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}

function formatBlockTime(block: BusyBlock): string {
  return formatInterval(block.start, block.end);
}

function localPriorityFallback(
  schedule: BusyBlock[],
  urgent: Routine[],
): string {
  const count = schedule.length;
  const urgentTitles = urgent.map((u) => u.title).slice(0, 5);
  if (count === 0 && urgent.length === 0) {
    return 'Your day looks clear. Good time to plan shopping or reminders.';
  }
  const parts = [
    count > 0
      ? `You have ${count} scheduled block${count === 1 ? '' : 's'} today.`
      : 'No timed events on today’s merged calendar.',
  ];
  if (urgent.length > 0) {
    parts.push(
      `Urgent next 48h: ${urgentTitles.join(', ')}${urgent.length > 5 ? '…' : ''}.`,
    );
  }
  return parts.join(' ');
}

export default function BriefingScreen() {
  const [schedule, setSchedule] = useState<BusyBlock[]>([]);
  const [urgent, setUrgent] = useState<Routine[]>([]);
  const [summary, setSummary] = useState('');
  const [summarySource, setSummarySource] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [briefingOn, setBriefingOn] = useState(false);
  const [toggleMessage, setToggleMessage] = useState<string | null>(null);

  useEffect(() => {
    void getMorningBriefingEnabled().then(setBriefingOn);
  }, []);

  const loadBriefing = useCallback(async () => {
    const today = new Date();
    const dayStart = startOfLocalDay(today);
    const dayEnd = endOfLocalDay(today);
    const horizon = new Date(today.getTime() + 48 * 60 * 60 * 1000);

    const merged = await loadMergedScheduleForRange(dayStart, dayEnd, {
      refreshDeviceCalendars: true,
    });
    const todayBlocks = merged.filter(
      (b) =>
        b.end.getTime() >= dayStart.getTime() &&
        b.start.getTime() <= dayEnd.getTime(),
    );
    setSchedule(todayBlocks);

    const routines = await listRoutines({ status: 'active' });
    const urgentItems = routines.filter((r) => {
      if (r.category !== 'Doctor' && r.category !== 'Reminder') {
        return false;
      }
      if (!r.start_time) {
        return r.category === 'Reminder';
      }
      const start = new Date(r.start_time);
      return start.getTime() <= horizon.getTime();
    });
    urgentItems.sort((a, b) => {
      const ta = a.start_time ? new Date(a.start_time).getTime() : 0;
      const tb = b.start_time ? new Date(b.start_time).getTime() : 0;
      return ta - tb;
    });
    setUrgent(urgentItems);

    const scheduleLines = todayBlocks
      .slice(0, 20)
      .map(
        (b) =>
          `- ${formatBlockTime(b)} ${b.title} (${b.source === 'routine' ? 'app' : 'calendar'})`,
      );
    const urgentLines = urgentItems
      .slice(0, 10)
      .map(
        (u) =>
          `- [${u.category}] ${u.title}${u.start_time ? ` at ${new Date(u.start_time).toLocaleString()}` : ''}`,
      );

    const prompt = [
      'You are a concise morning briefing assistant.',
      'Summarize priorities in 2–4 short sentences for the user.',
      'Today schedule:',
      scheduleLines.length > 0 ? scheduleLines.join('\n') : '- (none)',
      'Urgent next 48 hours:',
      urgentLines.length > 0 ? urgentLines.join('\n') : '- (none)',
    ].join('\n');

    const ai = getActiveAIClient();
    const result = await ai.completeChat([
      {
        role: 'system',
        content:
          'Be direct and actionable. Do not invent events not listed. Under 80 words.',
      },
      { role: 'user', content: prompt },
    ]);

    if (result.ok) {
      setSummary(result.text);
      setSummarySource(result.source);
    } else {
      setSummary(localPriorityFallback(todayBlocks, urgentItems));
      setSummarySource('local');
    }
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') {
      setLoading(false);
      setSummary(localPriorityFallback([], []));
      return;
    }
    void loadBriefing()
      .catch(() => {
        setSummary('Could not load briefing. Pull to refresh.');
      })
      .finally(() => setLoading(false));
  }, [loadBriefing]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await loadBriefing();
    } finally {
      setRefreshing(false);
    }
  };

  const onToggleBriefing = async (value: boolean) => {
    setToggleMessage(null);
    const result = await setMorningBriefingEnabled(value);
    if (result.ok) {
      setBriefingOn(value);
    } else {
      setToggleMessage(result.message ?? 'Could not update notification.');
    }
  };

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={
        Platform.OS === 'web' ? undefined : (
          <RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} />
        )
      }>
      <Text style={styles.heading}>Morning briefing</Text>
      <Text style={styles.subheading}>
        {new Date().toLocaleDateString(undefined, {
          weekday: 'long',
          month: 'long',
          day: 'numeric',
        })}
      </Text>

      <RNView style={styles.toggleRow}>
        <Text style={styles.toggleLabel}>7:00 AM daily notification</Text>
        <Switch
          value={briefingOn}
          disabled={Platform.OS === 'web'}
          onValueChange={(v) => void onToggleBriefing(v)}
        />
      </RNView>
      {toggleMessage ? (
        <Text style={styles.toggleError}>{toggleMessage}</Text>
      ) : null}

      <Text style={styles.sectionTitle}>Priority summary</Text>
      {loading ? (
        <ActivityIndicator />
      ) : (
        <>
          <Text style={styles.summary}>{summary}</Text>
          {summarySource ? (
            <Text style={styles.source}>via {summarySource}</Text>
          ) : null}
        </>
      )}

      <Text style={styles.sectionTitle}>Today&apos;s schedule</Text>
      {Platform.OS === 'web' ? (
        <Text style={styles.webNote}>
          Open on a device for merged calendar sync.
        </Text>
      ) : schedule.length === 0 ? (
        <Text style={styles.muted}>Nothing scheduled for today.</Text>
      ) : (
        schedule.map((block) => (
          <View key={`${block.source}-${block.id}`} style={styles.row}>
            <Text style={styles.rowTime}>{formatBlockTime(block)}</Text>
            <Text style={styles.rowTitle}>{block.title}</Text>
            <Text style={styles.rowMeta}>
              {block.source === 'routine' ? 'Routine' : 'Calendar'}
            </Text>
          </View>
        ))
      )}

      <Text style={styles.sectionTitle}>Urgent — next 48 hours</Text>
      {urgent.length === 0 ? (
        <Text style={styles.muted}>No doctor visits or reminders flagged.</Text>
      ) : (
        urgent.map((item) => (
          <View key={item.id} style={styles.row}>
            <Text style={styles.rowTitle}>
              [{item.category}] {item.title}
            </Text>
            <Text style={styles.rowMeta}>
              {item.start_time
                ? new Date(item.start_time).toLocaleString()
                : 'No time set'}
            </Text>
          </View>
        ))
      )}

      {Platform.OS !== 'web' ? (
        <Pressable style={styles.refreshBtn} onPress={() => void onRefresh()}>
          <Text style={styles.refreshBtnText}>Refresh briefing</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 40, gap: 8 },
  heading: { fontSize: 22, fontWeight: '700' },
  subheading: { opacity: 0.75, marginBottom: 8 },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  toggleLabel: { flex: 1, marginRight: 8, fontWeight: '600' },
  toggleError: { color: '#c62828', fontSize: 13 },
  sectionTitle: { fontSize: 17, fontWeight: '700', marginTop: 16 },
  summary: { fontSize: 15, lineHeight: 22 },
  source: { fontSize: 12, opacity: 0.55, marginTop: 4 },
  muted: { opacity: 0.7 },
  webNote: { opacity: 0.7 },
  row: {
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(120,120,120,0.35)',
    gap: 2,
  },
  rowTime: { fontSize: 13, opacity: 0.8 },
  rowTitle: { fontSize: 15, fontWeight: '600' },
  rowMeta: { fontSize: 12, opacity: 0.65 },
  refreshBtn: {
    marginTop: 20,
    alignSelf: 'center',
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  refreshBtnText: { color: '#2f6feb', fontWeight: '600' },
});