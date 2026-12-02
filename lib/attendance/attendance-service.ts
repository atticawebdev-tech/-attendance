import {
  Attendance,
  AttendanceFiltersState,
  AttendanceStats,
  CreateAttendanceDTO,
  UpdateAttendanceDTO,
  RelieverDetails,
} from '@/types/attendance';
import { INITIAL_ATTENDANCE_DATA, generateRosterForDate } from '@/lib/dummy-data';
import {
  checkDuplicateAttendance,
  calculateAttendanceStats,
  filterAttendanceRecords,
  formatToHHmm,
  generateDeterministicDocId,
  searchAttendance,
} from './attendance-utils';
import { validateAttendanceOrThrow } from './attendance-validation';

export class DuplicateAttendanceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DuplicateAttendanceError';
  }
}

export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotFoundError';
  }
}

/**
 * AttendanceService:
 * Full-stack data service backed by MySQL via Next.js API routes (/api/attendance),
 * with automatic local in-memory fallback when DATABASE_URL is not configured.
 */
class AttendanceService {
  private mysqlConfigured: boolean | null = null;

  private fallbackRecords: Attendance[] = INITIAL_ATTENDANCE_DATA.map((item) => ({
    ...item,
    name: item.name || item.employeeName || 'Unknown Employee',
    checkIn: formatToHHmm(item.checkIn),
    checkOut: formatToHHmm(item.checkOut),
    createdAt: item.createdAt || new Date('2026-11-20T08:00:00Z').toISOString(),
  }));

  private listeners: Set<(records: Attendance[]) => void> = new Set();

  constructor() {
    this.ensureTodayRosterInMemory();
  }

  private ensureTodayRosterInMemory() {
    const today = new Date().toISOString().split('T')[0];
    const hasToday = this.fallbackRecords.some((r) => r.date === today);
    if (!hasToday) {
      const todayRecords = generateRosterForDate(today);
      this.fallbackRecords = [...this.fallbackRecords, ...todayRecords];
    }
  }

  public isLiveFirestore(): boolean {
    return this.mysqlConfigured === true;
  }

  private notifyFallbackListeners() {
    const snapshot = [...this.fallbackRecords];
    this.listeners.forEach((listener) => {
      try {
        listener(snapshot);
      } catch (e) {
        console.error('Listener error:', e);
      }
    });
  }

  private async refreshFromApi(): Promise<Attendance[]> {
    const res = await fetch('/api/attendance', { cache: 'no-store' });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || 'Failed to fetch attendance records from MySQL');
    }
    const data = (await res.json()) as { configured: boolean; records: Attendance[] };
    this.mysqlConfigured = Boolean(data.configured);

    if (!data.configured) {
      return [...this.fallbackRecords];
    }

    this.listeners.forEach((listener) => {
      try {
        listener(data.records);
      } catch (e) {
        console.error('Listener error:', e);
      }
    });
    return data.records;
  }

  public subscribeToAttendance(
    onData: (records: Attendance[]) => void,
    onError?: (error: Error) => void
  ): () => void {
    this.listeners.add(onData);

    const load = async () => {
      try {
        const records = await this.refreshFromApi();
        onData(records);
      } catch (err) {
        if (onError) {
          onError(err instanceof Error ? err : new Error('Failed to load attendance'));
        }
        onData([...this.fallbackRecords]);
      }
    };

    load();
    const intervalId = setInterval(() => {
      if (this.mysqlConfigured !== false) {
        this.refreshFromApi().catch(() => {});
      }
    }, 15000);

    return () => {
      clearInterval(intervalId);
      this.listeners.delete(onData);
    };
  }

  public async getAttendanceRecords(filters?: Partial<AttendanceFiltersState>): Promise<Attendance[]> {
    const allRecords = await this.refreshFromApi();
    if (!filters) return allRecords;
    return filterAttendanceRecords(allRecords, {
      searchQuery: filters.searchQuery || '',
      department: filters.department || '',
      branch: filters.branch || '',
      status: filters.status || '',
      dateFrom: filters.dateFrom || '',
      dateTo: filters.dateTo || '',
      date: filters.date || '',
    });
  }

  public async createAttendance(data: CreateAttendanceDTO): Promise<Attendance> {
    const targetName = (data.name || data.employeeName || '').trim();
    const targetDate = data.date.trim();

    validateAttendanceOrThrow({
      name: targetName,
      department: data.department,
      branch: data.branch,
      date: targetDate,
      status: data.status,
      checkIn: data.status === 'Absent' ? '--:--' : data.checkIn,
      checkOut: data.status === 'Absent' ? '--:--' : data.checkOut,
    });

    if (this.mysqlConfigured !== false) {
      const res = await fetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'create', data }),
      });

      if (res.status === 503) {
        this.mysqlConfigured = false;
      } else {
        const body = await res.json().catch(() => ({}));
        if (res.status === 409) {
          throw new DuplicateAttendanceError(body.error || 'Duplicate attendance record');
        }
        if (!res.ok) {
          throw new Error(body.error || 'Failed to create attendance record');
        }
        await this.refreshFromApi();
        return body.record as Attendance;
      }
    }

    // Fallback in-memory
    const dupCheck = checkDuplicateAttendance(this.fallbackRecords, {
      name: targetName,
      date: targetDate,
      employeeId: data.employeeId,
    });
    if (dupCheck.isDuplicate) {
      throw new DuplicateAttendanceError(dupCheck.message!);
    }

    const isAbsent = data.status === 'Absent';
    const newRecord: Attendance = {
      id: generateDeterministicDocId(targetName, targetDate, data.employeeId),
      employeeId: data.employeeId || `EMP-${Math.floor(1000 + Math.random() * 9000)}`,
      name: targetName,
      employeeName: targetName,
      department: data.department,
      role: data.role || data.department,
      branch: data.branch || 'Bannerghatta',
      date: targetDate,
      checkIn: isAbsent ? '--:--' : formatToHHmm(data.checkIn || '09:30'),
      checkOut: isAbsent ? '--:--' : formatToHHmm(data.checkOut || '18:30'),
      status: data.status,
      notes: data.notes || '',
      email:
        data.email ||
        `${targetName.toLowerCase().replace(/[^a-z0-9]/g, '')}@atticagold.com`,
      createdAt: new Date().toISOString(),
    };
    this.fallbackRecords = [newRecord, ...this.fallbackRecords];
    this.notifyFallbackListeners();
    return newRecord;
  }

  public async updateAttendance(id: string, data: UpdateAttendanceDTO): Promise<Attendance> {
    if (this.mysqlConfigured !== false) {
      const res = await fetch(`/api/attendance/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });

      if (res.status === 503) {
        this.mysqlConfigured = false;
      } else {
        const body = await res.json().catch(() => ({}));
        if (res.status === 404) {
          throw new NotFoundError(body.error || 'Record not found');
        }
        if (!res.ok) {
          throw new Error(body.error || 'Failed to update attendance record');
        }
        await this.refreshFromApi();
        return body.record as Attendance;
      }
    }

    const index = this.fallbackRecords.findIndex((r) => r.id === id);
    if (index === -1) throw new NotFoundError(`Attendance record with ID "${id}" not found.`);
    const existing = this.fallbackRecords[index];
    const newStatus = data.status ?? existing.status;
    const isAbsent = newStatus === 'Absent';
    const updated: Attendance = {
      ...existing,
      ...data,
      name: data.name ?? data.employeeName ?? existing.name,
      employeeName: data.name ?? data.employeeName ?? existing.name,
      status: newStatus,
      checkIn: isAbsent ? '--:--' : formatToHHmm(data.checkIn ?? existing.checkIn),
      checkOut: isAbsent ? '--:--' : formatToHHmm(data.checkOut ?? existing.checkOut),
    };
    this.fallbackRecords[index] = updated;
    this.notifyFallbackListeners();
    return updated;
  }

  public async deleteAttendance(id: string): Promise<void> {
    if (this.mysqlConfigured !== false) {
      const res = await fetch(`/api/attendance/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (res.status === 503) {
        this.mysqlConfigured = false;
      } else if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to delete attendance record');
      } else {
        await this.refreshFromApi();
        return;
      }
    }

    this.fallbackRecords = this.fallbackRecords.filter((r) => r.id !== id);
    this.notifyFallbackListeners();
  }

  public async assignReliever(
    absentRecordId: string,
    reliever: RelieverDetails
  ): Promise<{ absentRecord: Attendance; relieverRecord: Attendance }> {
    if (this.mysqlConfigured !== false) {
      const res = await fetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'assignReliever', absentRecordId, reliever }),
      });
      if (res.status === 503) {
        this.mysqlConfigured = false;
      } else {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(body.error || 'Failed to assign reliever');
        }
        await this.refreshFromApi();
        return body as { absentRecord: Attendance; relieverRecord: Attendance };
      }
    }

    const index = this.fallbackRecords.findIndex((r) => r.id === absentRecordId);
    if (index === -1) throw new NotFoundError('Absent record not found.');
    const absent = this.fallbackRecords[index];
    const updatedAbsent: Attendance = {
      ...absent,
      status: 'Absent',
      checkIn: '--:--',
      checkOut: '--:--',
      relieverName: reliever.relieverName,
      relieverPhone: reliever.relieverPhone,
      relieverFromBranch: reliever.fromBranch,
      notes: `Replaced by Reliever: ${reliever.relieverName} (from ${reliever.fromBranch})`,
    };
    const relieverRec: Attendance = {
      id: generateDeterministicDocId(reliever.relieverName, reliever.date || absent.date),
      employeeId: `REL-${Date.now().toString().slice(-4)}`,
      name: reliever.relieverName,
      employeeName: reliever.relieverName,
      department: reliever.role === 'Assistant Branch Manager' ? 'ABM' : 'BM',
      role: reliever.role || 'Reliever Staff',
      branch: reliever.toBranch || absent.branch,
      date: reliever.date || absent.date,
      checkIn: reliever.checkIn || '09:30',
      checkOut: reliever.checkOut || '18:30',
      status: 'Present',
      isReliever: true,
      coveringFor: absent.name,
      relieverFromBranch: reliever.fromBranch,
      relieverPhone: reliever.relieverPhone,
      createdAt: new Date().toISOString(),
    };
    this.fallbackRecords[index] = updatedAbsent;
    this.fallbackRecords = [relieverRec, ...this.fallbackRecords];
    this.notifyFallbackListeners();
    return { absentRecord: updatedAbsent, relieverRecord: relieverRec };
  }

  public async ensureRosterForDate(
    targetDate: string
  ): Promise<{ count: number; createdCount: number; totalRoster: number }> {
    if (this.mysqlConfigured !== false) {
      const res = await fetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'ensureRoster', date: targetDate }),
      });
      if (res.status !== 503 && res.ok) {
        const body = (await res.json()) as { createdCount: number; totalRoster: number };
        if (body.createdCount > 0) {
          await this.refreshFromApi();
        }
        return { count: body.createdCount, ...body };
      }
    }

    const roster = generateRosterForDate(targetDate);
    let createdCount = 0;
    for (const item of roster) {
      if (!this.fallbackRecords.some((r) => r.date === targetDate && r.name === item.name)) {
        this.fallbackRecords.push(item);
        createdCount++;
      }
    }
    if (createdCount > 0) this.notifyFallbackListeners();
    return { count: createdCount, createdCount, totalRoster: roster.length };
  }

  public async resetUnverifiedToPending(targetDate: string): Promise<number> {
    if (this.mysqlConfigured !== false) {
      const res = await fetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'resetUnverified', date: targetDate }),
      });
      if (res.status !== 503 && res.ok) {
        const body = (await res.json()) as { resetCount: number };
        if (body.resetCount > 0) {
          await this.refreshFromApi();
        }
        return body.resetCount;
      }
    }
    return 0;
  }

  public async bulkImportAttendance(
    records: Attendance[],
    replaceExisting = true
  ): Promise<{ count: number; importedCount: number; errorCount: number }> {
    if (this.mysqlConfigured !== false) {
      const res = await fetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'bulkImport', records, replaceExisting }),
      });
      if (res.status !== 503) {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || 'Bulk import failed');
        await this.refreshFromApi();
        const importedCount = body.importedCount ?? records.length;
        return { count: importedCount, importedCount, errorCount: 0 };
      }
    }

    this.fallbackRecords = [...records, ...this.fallbackRecords];
    this.notifyFallbackListeners();
    return { count: records.length, importedCount: records.length, errorCount: 0 };
  }

  public async seedFirestoreWithSampleData(): Promise<{
    count: number;
    insertedCount: number;
    skippedCount: number;
  }> {
    if (this.mysqlConfigured !== false) {
      const res = await fetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'seed' }),
      });
      if (res.status !== 503 && res.ok) {
        const body = (await res.json()) as { insertedCount: number; skippedCount: number };
        await this.refreshFromApi();
        return { count: body.insertedCount, ...body };
      }
    }
    return { count: 0, insertedCount: 0, skippedCount: INITIAL_ATTENDANCE_DATA.length };
  }

  public calculateStats(records: Attendance[], targetDate?: string): AttendanceStats {
    return calculateAttendanceStats(records, targetDate);
  }

  public search(records: Attendance[], queryText: string): Attendance[] {
    return searchAttendance(records, queryText);
  }
}

export const attendanceService = new AttendanceService();
