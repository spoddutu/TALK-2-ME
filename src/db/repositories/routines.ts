import { getDatabase } from '@/src/db/client';
import type { Routine, RoutineCategory, RoutineStatus } from '@/src/types/models';
import { createId } from '@/src/utils/id';

export type CreateRoutineInput = {
  title: string;
  category: RoutineCategory;
  start_time?: string | null;
  end_time?: string | null;
  notes?: string | null;
  linked_receipt_id?: string | null;
};

export type UpdateRoutineInput = Partial<CreateRoutineInput> & {
  status?: RoutineStatus;
};

export type ListRoutinesFilter = {
  category?: RoutineCategory | 'All';
  status?: RoutineStatus | RoutineStatus[];
  fromIso?: string;
  toIso?: string;
  includeDeleted?: boolean;
};

function nowIso(): string {
  return new Date().toISOString();
}

function mapRow(row: Record<string, unknown>): Routine {
  return {
    id: String(row.id),
    title: String(row.title),
    category: row.category as RoutineCategory,
    start_time: row.start_time != null ? String(row.start_time) : null,
    end_time: row.end_time != null ? String(row.end_time) : null,
    notes: row.notes != null ? String(row.notes) : null,
    status: row.status as RoutineStatus,
    deleted_at: row.deleted_at != null ? String(row.deleted_at) : null,
    linked_receipt_id:
      row.linked_receipt_id != null ? String(row.linked_receipt_id) : null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export async function listRoutines(
  filter: ListRoutinesFilter = {},
): Promise<Routine[]> {
  const db = await getDatabase();
  const clauses: string[] = [];
  const args: (string | number)[] = [];

  if (!filter.includeDeleted) {
    clauses.push(`status != 'deleted'`);
  }

  if (filter.category && filter.category !== 'All') {
    clauses.push('category = ?');
    args.push(filter.category);
  }

  if (filter.status) {
    const statuses = Array.isArray(filter.status)
      ? filter.status
      : [filter.status];
    clauses.push(`status IN (${statuses.map(() => '?').join(', ')})`);
    args.push(...statuses);
  }

  if (filter.fromIso) {
    clauses.push('(start_time IS NULL OR start_time >= ?)');
    args.push(filter.fromIso);
  }

  if (filter.toIso) {
    clauses.push('(start_time IS NULL OR start_time <= ?)');
    args.push(filter.toIso);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = await db.getAllAsync<Record<string, unknown>>(
    `SELECT * FROM routines ${where} ORDER BY COALESCE(start_time, created_at) ASC`,
    args,
  );
  return rows.map(mapRow);
}

export async function getRoutineById(id: string): Promise<Routine | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<Record<string, unknown>>(
    'SELECT * FROM routines WHERE id = ?',
    [id],
  );
  return row ? mapRow(row) : null;
}

export async function createRoutine(
  input: CreateRoutineInput,
): Promise<Routine> {
  const db = await getDatabase();
  const id = createId();
  const ts = nowIso();
  await db.runAsync(
    `INSERT INTO routines (
      id, title, category, start_time, end_time, notes, status, deleted_at,
      linked_receipt_id, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'active', NULL, ?, ?, ?)`,
    [
      id,
      input.title.trim(),
      input.category,
      input.start_time ?? null,
      input.end_time ?? null,
      input.notes?.trim() ?? null,
      input.linked_receipt_id ?? null,
      ts,
      ts,
    ],
  );
  const created = await getRoutineById(id);
  if (!created) {
    throw new Error('Failed to create routine.');
  }
  return created;
}

export async function updateRoutine(
  id: string,
  input: UpdateRoutineInput,
): Promise<Routine | null> {
  const existing = await getRoutineById(id);
  if (!existing || existing.status === 'deleted') {
    return null;
  }

  const db = await getDatabase();
  const ts = nowIso();
  await db.runAsync(
    `UPDATE routines SET
      title = ?,
      category = ?,
      start_time = ?,
      end_time = ?,
      notes = ?,
      status = ?,
      linked_receipt_id = ?,
      updated_at = ?
    WHERE id = ?`,
    [
      input.title?.trim() ?? existing.title,
      input.category ?? existing.category,
      input.start_time !== undefined ? input.start_time : existing.start_time,
      input.end_time !== undefined ? input.end_time : existing.end_time,
      input.notes !== undefined
        ? input.notes?.trim() ?? null
        : existing.notes,
      input.status ?? existing.status,
      input.linked_receipt_id !== undefined
        ? input.linked_receipt_id
        : existing.linked_receipt_id,
      ts,
      id,
    ],
  );
  return getRoutineById(id);
}

export async function softDeleteRoutine(id: string): Promise<boolean> {
  const db = await getDatabase();
  const ts = nowIso();
  const result = await db.runAsync(
    `UPDATE routines SET status = 'deleted', deleted_at = ?, updated_at = ?
     WHERE id = ? AND status != 'deleted'`,
    [ts, ts, id],
  );
  return (result.changes ?? 0) > 0;
}

/** Restores a soft-deleted routine within the undo window. */
export async function undoDeleteRoutine(id: string): Promise<Routine | null> {
  const db = await getDatabase();
  const ts = nowIso();
  const result = await db.runAsync(
    `UPDATE routines SET status = 'active', deleted_at = NULL, updated_at = ?
     WHERE id = ? AND status = 'deleted'`,
    [ts, id],
  );
  if ((result.changes ?? 0) === 0) {
    return null;
  }
  return getRoutineById(id);
}

export async function completeRoutine(id: string): Promise<Routine | null> {
  return updateRoutine(id, { status: 'completed' });
}