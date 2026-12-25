import DateTimePicker, {
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View as RNView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text, View } from '@/components/Themed';
import { useColorScheme } from '@/components/useColorScheme';
import Colors from '@/constants/Colors';
import {
  ROUTINE_CATEGORIES,
  type Routine,
  type RoutineCategory,
} from '@/src/types/models';
import {
  createRoutine,
  listRoutines,
  softDeleteRoutine,
  undoDeleteRoutine,
  updateRoutine,
} from '@/src/db/repositories/routines';
import {
  analyzeDaySlots,
  type BusyBlock,
  type TimeSlot,
} from '@/src/services/calendars/slotFinder';
import {
  formatDateTimeRange,
  formatInterval,
} from '@/src/utils/dateTimeDisplay';

type CategoryFilter = RoutineCategory | 'All';

const UNDO_MS = 5000;

const CATEGORY_META: Record<
  RoutineCategory,
  { short: string; tint: string }
> = {
  Shopping: { short: 'Shop', tint: '#0d9488' },
  Event: { short: 'Event', tint: '#2f6feb' },
  Wish: { short: 'Wish', tint: '#a855f7' },
  Class: { short: 'Class', tint: '#ea580c' },
  Doctor: { short: 'Doctor', tint: '#dc2626' },
  Reminder: { short: 'Remind', tint: '#ca8a04' },
};

function formatSlot(slot: TimeSlot): string {
  return formatInterval(slot.start, slot.end);
}

type CategoryGridProps = {
  selected: RoutineCategory | CategoryFilter;
  onSelect: (cat: RoutineCategory | CategoryFilter) => void;
  includeAll?: boolean;
  compact?: boolean;
};

function CategoryGrid({
  selected,
  onSelect,
  includeAll = false,
  compact = false,
}: CategoryGridProps) {
  const options: CategoryFilter[] = includeAll
    ? ['All', ...ROUTINE_CATEGORIES]
    : [...ROUTINE_CATEGORIES];

  return (
    <RNView style={[styles.categoryGrid, compact && styles.categoryGridCompact]}>
      {options.map((cat) => {
        const isAll = cat === 'All';
        const active = selected === cat;
        const tint = isAll
          ? '#2f6feb'
          : CATEGORY_META[cat as RoutineCategory].tint;
        const label = isAll
          ? 'All'
          : compact
            ? CATEGORY_META[cat as RoutineCategory].short
            : cat;

        return (
          <Pressable
            key={cat}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[
              styles.categoryCell,
              compact && styles.categoryCellCompact,
              active && { backgroundColor: tint, borderColor: tint },
            ]}
            onPress={() => onSelect(cat)}>
            <Text
              style={[
                styles.categoryCellText,
                compact && styles.categoryCellTextCompact,
                active && styles.categoryCellTextActive,
              ]}
              numberOfLines={1}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </RNView>
  );
}

export default function RoutinesScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const borderColor =
    colorScheme === 'dark' ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.12)';
  const sheetBg = Colors[colorScheme].background;

  const [items, setItems] = useState<Routine[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<CategoryFilter>('All');
  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState<Routine | null>(null);
  const [title, setTitle] = useState('');
  const [formCategory, setFormCategory] = useState<RoutineCategory>('Event');
  const [notes, setNotes] = useState('');
  const [start, setStart] = useState(new Date());
  const [end, setEnd] = useState(new Date(Date.now() + 60 * 60 * 1000));
  const [hasTimed, setHasTimed] = useState(true);
  const [travelBuffer, setTravelBuffer] = useState(15);
  const [conflicts, setConflicts] = useState<BusyBlock[]>([]);
  const [openSlots, setOpenSlots] = useState<TimeSlot[]>([]);
  const [guardLoading, setGuardLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [undoTarget, setUndoTarget] = useState<Routine | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const durationMinutes = useMemo(() => {
    const diff = Math.round((end.getTime() - start.getTime()) / 60000);
    return Math.max(15, diff || 60);
  }, [start, end]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await listRoutines({
        category,
        status: 'active',
      });
      setItems(rows);
    } finally {
      setLoading(false);
    }
  }, [category]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const runConflictGuard = useCallback(async () => {
    if (!hasTimed || Platform.OS === 'web') {
      setConflicts([]);
      setOpenSlots([]);
      return;
    }
    setGuardLoading(true);
    try {
      const day = new Date(start);
      const analysis = await analyzeDaySlots(
        day,
        durationMinutes,
        {
          travelBufferMinutes: travelBuffer,
          excludeRoutineId: editing?.id,
          refreshDeviceCalendars: true,
        },
        { start, end },
      );
      setConflicts(analysis.conflicts);
      setOpenSlots(analysis.openSlots);
    } finally {
      setGuardLoading(false);
    }
  }, [durationMinutes, editing?.id, end, hasTimed, start, travelBuffer]);

  useEffect(() => {
    if (!modalVisible) {
      return;
    }
    const handle = setTimeout(() => {
      void runConflictGuard();
    }, 300);
    return () => clearTimeout(handle);
  }, [modalVisible, runConflictGuard]);

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setFormCategory('Event');
    setNotes('');
    const now = new Date();
    now.setMinutes(0, 0, 0);
    now.setHours(now.getHours() + 1);
    setStart(now);
    setEnd(new Date(now.getTime() + 60 * 60 * 1000));
    setHasTimed(true);
    setModalVisible(true);
  };

  const openEdit = (routine: Routine) => {
    setEditing(routine);
    setTitle(routine.title);
    setFormCategory(routine.category);
    setNotes(routine.notes ?? '');
    if (routine.start_time) {
      setStart(new Date(routine.start_time));
      setEnd(
        routine.end_time
          ? new Date(routine.end_time)
          : new Date(new Date(routine.start_time).getTime() + 3600000),
      );
      setHasTimed(true);
    } else {
      setHasTimed(false);
    }
    setModalVisible(true);
  };

  const closeModal = () => {
    setModalVisible(false);
    setEditing(null);
  };

  const applyOpenSlot = (slot: TimeSlot) => {
    setStart(slot.start);
    setEnd(slot.end);
  };

  const saveRoutine = async () => {
    if (!title.trim()) {
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        category: formCategory,
        notes: notes.trim() || null,
        start_time: hasTimed ? start.toISOString() : null,
        end_time: hasTimed ? end.toISOString() : null,
      };
      if (editing) {
        await updateRoutine(editing.id, payload);
      } else {
        await createRoutine(payload);
      }
      closeModal();
      await refresh();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (routine: Routine) => {
    await softDeleteRoutine(routine.id);
    setUndoTarget(routine);
    if (undoTimer.current) {
      clearTimeout(undoTimer.current);
    }
    undoTimer.current = setTimeout(() => {
      setUndoTarget(null);
    }, UNDO_MS);
    await refresh();
  };

  const handleUndo = async () => {
    if (!undoTarget) {
      return;
    }
    await undoDeleteRoutine(undoTarget.id);
    setUndoTarget(null);
    if (undoTimer.current) {
      clearTimeout(undoTimer.current);
    }
    await refresh();
  };

  const onStartChange = (_: DateTimePickerEvent, date?: Date) => {
    if (date) {
      setStart(date);
      if (date >= end) {
        setEnd(new Date(date.getTime() + durationMinutes * 60000));
      }
    }
  };

  const onEndChange = (_: DateTimePickerEvent, date?: Date) => {
    if (date) {
      setEnd(date);
    }
  };

  const pickerDisplay =
    Platform.OS === 'ios' ? ('compact' as const) : ('default' as const);

  if (Platform.OS === 'web') {
    return (
      <View style={styles.centered}>
        <Text style={styles.webNote}>
          Routines and Conflict Guard run in Expo Go on iOS or Android (Phase 1).
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.flex}>
      <RNView style={[styles.filterSection, { borderBottomColor: borderColor }]}>
        <Text style={styles.filterLabel}>Category</Text>
        <CategoryGrid
          selected={category}
          onSelect={setCategory}
          includeAll
          compact
        />
      </RNView>

      {loading ? (
        <ActivityIndicator style={styles.loader} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <Text style={styles.empty}>
              No routines yet. Tap + to add one.
            </Text>
          }
          renderItem={({ item }) => {
            const tint = CATEGORY_META[item.category].tint;
            return (
              <Pressable
                style={[styles.card, { borderLeftColor: tint }]}
                onPress={() => openEdit(item)}>
                <RNView style={styles.cardHeader}>
                  <Text style={styles.cardTitle}>{item.title}</Text>
                  <RNView style={[styles.badge, { backgroundColor: `${tint}22` }]}>
                    <Text style={[styles.badgeText, { color: tint }]}>
                      {item.category}
                    </Text>
                  </RNView>
                </RNView>
                <Text style={styles.cardMeta}>
                  {formatDateTimeRange(item.start_time, item.end_time)}
                </Text>
                <Pressable
                  style={styles.deleteBtn}
                  hitSlop={8}
                  onPress={(e) => {
                    e.stopPropagation?.();
                    void handleDelete(item);
                  }}>
                  <Text style={styles.deleteBtnText}>Delete</Text>
                </Pressable>
              </Pressable>
            );
          }}
        />
      )}

      <Pressable style={styles.fab} onPress={openCreate}>
        <Text style={styles.fabText}>+</Text>
      </Pressable>

      {undoTarget ? (
        <RNView style={styles.undoBar}>
          <Text style={styles.undoText}>Deleted “{undoTarget.title}”</Text>
          <Pressable onPress={() => void handleUndo()}>
            <Text style={styles.undoAction}>Undo</Text>
          </Pressable>
        </RNView>
      ) : null}

      <Modal
        visible={modalVisible}
        animationType="slide"
        presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
        onRequestClose={closeModal}>
        <SafeAreaView
          style={[styles.modalSafe, { backgroundColor: sheetBg }]}
          edges={['top', 'bottom']}>
          <RNView style={[styles.modalHeader, { borderBottomColor: borderColor }]}>
            <Pressable
              style={styles.headerBtn}
              onPress={closeModal}
              hitSlop={8}>
              <Text style={styles.headerBtnTextCancel}>Cancel</Text>
            </Pressable>
            <Text style={styles.modalHeaderTitle}>
              {editing ? 'Edit routine' : 'New routine'}
            </Text>
            <Pressable
              style={styles.headerBtn}
              disabled={saving || !title.trim()}
              onPress={() => void saveRoutine()}
              hitSlop={8}>
              {saving ? (
                <ActivityIndicator size="small" />
              ) : (
                <Text
                  style={[
                    styles.headerBtnTextSave,
                    !title.trim() && styles.headerBtnTextDisabled,
                  ]}>
                  Save
                </Text>
              )}
            </Pressable>
          </RNView>

          <KeyboardAvoidingView
            style={styles.flex}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.modalScroll}
              showsVerticalScrollIndicator={false}>
              <Text style={styles.fieldLabel}>Title</Text>
              <TextInput
                style={[styles.input, { borderColor }]}
                placeholder="What do you need to do?"
                placeholderTextColor={
                  colorScheme === 'dark' ? '#888' : '#999'
                }
                value={title}
                onChangeText={setTitle}
              />

              <Text style={styles.fieldLabel}>Category</Text>
              <CategoryGrid
                selected={formCategory}
                onSelect={(cat) => {
                  if (cat !== 'All') {
                    setFormCategory(cat);
                  }
                }}
              />

              <RNView style={[styles.toggleCard, { borderColor }]}>
                <RNView style={styles.toggleCopy}>
                  <Text style={styles.toggleTitle}>Schedule time</Text>
                  <Text style={styles.toggleHint}>
                    Turn off for open-ended items (e.g. shopping lists).
                  </Text>
                </RNView>
                <Switch value={hasTimed} onValueChange={setHasTimed} />
              </RNView>

              {hasTimed ? (
                <RNView style={[styles.sectionCard, { borderColor }]}>
                  <Text style={styles.sectionTitle}>When</Text>
                  <RNView style={styles.dateRow}>
                    <Text style={styles.dateLabel}>Starts</Text>
                    <DateTimePicker
                      value={start}
                      mode="datetime"
                      display={pickerDisplay}
                      onChange={onStartChange}
                      style={styles.datePicker}
                    />
                  </RNView>
                  <RNView style={[styles.dateDivider, { backgroundColor: borderColor }]} />
                  <RNView style={styles.dateRow}>
                    <Text style={styles.dateLabel}>Ends</Text>
                    <DateTimePicker
                      value={end}
                      mode="datetime"
                      display={pickerDisplay}
                      minimumDate={start}
                      onChange={onEndChange}
                      style={styles.datePicker}
                    />
                  </RNView>

                  <Text style={[styles.fieldLabel, styles.fieldLabelSpaced]}>
                    Travel buffer
                  </Text>
                  <RNView style={styles.bufferRow}>
                    {[15, 20, 30].map((value) => (
                      <Pressable
                        key={value}
                        style={[
                          styles.bufferChip,
                          { borderColor },
                          travelBuffer === value && styles.bufferChipActive,
                        ]}
                        onPress={() => setTravelBuffer(value)}>
                        <Text
                          style={[
                            styles.bufferChipText,
                            travelBuffer === value && styles.bufferChipTextActive,
                          ]}>
                          {value} min
                        </Text>
                      </Pressable>
                    ))}
                  </RNView>

                  <Text style={styles.sectionTitle}>Conflict Guard</Text>
                  {guardLoading ? (
                    <ActivityIndicator style={styles.guardLoader} />
                  ) : (
                    <>
                      {conflicts.length > 0 ? (
                        <Text style={styles.conflict}>
                          Overlaps with {conflicts.length} item
                          {conflicts.length === 1 ? '' : 's'}:{' '}
                          {conflicts.map((c) => c.title).join(', ')}
                        </Text>
                      ) : (
                        <Text style={styles.ok}>No conflicts for this slot.</Text>
                      )}
                      {openSlots.length > 0 ? (
                        <>
                          <Text style={styles.guardSub}>Suggested open slots</Text>
                          {openSlots.map((slot) => (
                            <Pressable
                              key={slot.start.toISOString()}
                              style={styles.slotBtn}
                              onPress={() => applyOpenSlot(slot)}>
                              <Text style={styles.slotBtnText}>
                                {formatSlot(slot)}
                              </Text>
                            </Pressable>
                          ))}
                        </>
                      ) : null}
                    </>
                  )}
                </RNView>
              ) : null}

              <Text style={styles.fieldLabel}>Notes</Text>
              <TextInput
                style={[styles.input, styles.notes, { borderColor }]}
                placeholder="Optional details"
                placeholderTextColor={
                  colorScheme === 'dark' ? '#888' : '#999'
                }
                value={notes}
                multiline
                onChangeText={setNotes}
              />
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  centered: { flex: 1, padding: 24, justifyContent: 'center' },
  webNote: { textAlign: 'center', opacity: 0.8 },
  filterSection: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  filterLabel: {
    fontSize: 13,
    fontWeight: '600',
    opacity: 0.55,
    marginBottom: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  categoryGridCompact: {
    gap: 6,
  },
  categoryCell: {
    width: '31%',
    minWidth: 100,
    flexGrow: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(120,120,120,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(120,120,120,0.06)',
  },
  categoryCellCompact: {
    width: undefined,
    minWidth: undefined,
    flexGrow: 0,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
  },
  categoryCellText: {
    fontSize: 14,
    fontWeight: '500',
    textAlign: 'center',
  },
  categoryCellTextCompact: {
    fontSize: 13,
  },
  categoryCellTextActive: {
    color: '#fff',
    fontWeight: '600',
  },
  loader: { marginTop: 24 },
  list: { padding: 16, paddingBottom: 96, gap: 12 },
  empty: { textAlign: 'center', opacity: 0.7, marginTop: 40 },
  card: {
    borderRadius: 12,
    padding: 14,
    backgroundColor: 'rgba(120,120,120,0.08)',
    borderLeftWidth: 4,
    gap: 6,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitle: { fontSize: 16, fontWeight: '600', flex: 1 },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeText: { fontSize: 11, fontWeight: '700' },
  cardMeta: { fontSize: 13, opacity: 0.75 },
  deleteBtn: { alignSelf: 'flex-start', marginTop: 2 },
  deleteBtnText: { color: '#c62828', fontWeight: '600', fontSize: 14 },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 28,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#2f6feb',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
  fabText: { color: '#fff', fontSize: 28, lineHeight: 30 },
  undoBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#323232',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 8,
  },
  undoText: { color: '#fff', flex: 1 },
  undoAction: { color: '#8ab4ff', fontWeight: '700' },
  modalSafe: { flex: 1 },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  modalHeaderTitle: {
    fontSize: 17,
    fontWeight: '600',
    flex: 1,
    textAlign: 'center',
  },
  headerBtn: {
    minWidth: 72,
    paddingHorizontal: 8,
    paddingVertical: 6,
    alignItems: 'center',
  },
  headerBtnTextCancel: { fontSize: 17, color: '#2f6feb' },
  headerBtnTextSave: { fontSize: 17, fontWeight: '600', color: '#2f6feb' },
  headerBtnTextDisabled: { opacity: 0.35 },
  modalScroll: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 32,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    opacity: 0.55,
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  fieldLabelSpaced: { marginTop: 16 },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    fontSize: 16,
    marginBottom: 20,
  },
  notes: { minHeight: 88, textAlignVertical: 'top' },
  toggleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 16,
    gap: 12,
  },
  toggleCopy: { flex: 1 },
  toggleTitle: { fontSize: 16, fontWeight: '600' },
  toggleHint: { fontSize: 13, opacity: 0.6, marginTop: 4 },
  sectionCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 12,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  dateLabel: {
    fontSize: 16,
    fontWeight: '500',
    width: 56,
  },
  datePicker: {
    flex: 1,
    alignSelf: 'flex-end',
  },
  dateDivider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 8,
  },
  bufferRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  bufferChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    backgroundColor: 'rgba(120,120,120,0.06)',
  },
  bufferChipActive: {
    backgroundColor: '#2f6feb',
    borderColor: '#2f6feb',
  },
  bufferChipText: { fontSize: 14, fontWeight: '500' },
  bufferChipTextActive: { color: '#fff', fontWeight: '600' },
  guardLoader: { marginVertical: 8 },
  guardSub: { fontWeight: '600', opacity: 0.8, marginTop: 8, marginBottom: 6 },
  conflict: { color: '#c62828', lineHeight: 20 },
  ok: { color: '#2e7d32' },
  slotBtn: {
    padding: 10,
    borderRadius: 8,
    backgroundColor: 'rgba(47,111,235,0.12)',
    marginBottom: 6,
  },
  slotBtnText: { color: '#2f6feb', fontWeight: '600' },
});