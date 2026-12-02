import { NextRequest, NextResponse } from 'next/server';
import { ensureTables, getPool, isMySqlConfigured, mapRowToAttendance, AttendanceRow } from '@/lib/db';
import { Attendance, CreateAttendanceDTO, RelieverDetails } from '@/types/attendance';
import {
  formatToHHmm,
  generateDeterministicDocId,
  normalizeEmployeeName,
} from '@/lib/attendance/attendance-utils';
import { generateRosterForDate, INITIAL_ATTENDANCE_DATA } from '@/lib/dummy-data';

async function upsertAttendanceRow(
  conn: { query: (sql: string, values?: unknown[]) => Promise<unknown> },
  rec: Attendance
) {
  const name = (rec.name || rec.employeeName || '').trim();
  const id = rec.id || generateDeterministicDocId(name, rec.date, rec.employeeId);
  await conn.query(
    `INSERT INTO attendance_records (
      id, employee_id, name, department, role, branch, date,
      check_in, check_out, status, notes, is_reliever,
      covering_for, reliever_name, reliever_phone, reliever_from_branch, email
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      employee_id = VALUES(employee_id),
      name = VALUES(name),
      department = VALUES(department),
      role = VALUES(role),
      branch = VALUES(branch),
      date = VALUES(date),
      check_in = VALUES(check_in),
      check_out = VALUES(check_out),
      status = VALUES(status),
      notes = VALUES(notes),
      is_reliever = VALUES(is_reliever),
      covering_for = VALUES(covering_for),
      reliever_name = VALUES(reliever_name),
      reliever_phone = VALUES(reliever_phone),
      reliever_from_branch = VALUES(reliever_from_branch),
      email = VALUES(email)`,
    [
      id,
      rec.employeeId || null,
      name,
      rec.department || 'BM',
      rec.role || null,
      rec.branch || null,
      rec.date,
      rec.checkIn || '--:--',
      rec.checkOut || '--:--',
      rec.status || 'Pending',
      rec.notes || null,
      rec.isReliever ? 1 : 0,
      rec.coveringFor || null,
      rec.relieverName || null,
      rec.relieverPhone || null,
      rec.relieverFromBranch || null,
      rec.email || null,
    ]
  );
  return id;
}

export async function GET() {
  if (!isMySqlConfigured()) {
    return NextResponse.json({ configured: false, records: [] });
  }

  try {
    await ensureTables();
    const pool = getPool();
    const [rows] = await pool.query<AttendanceRow[]>(
      'SELECT * FROM attendance_records ORDER BY date DESC, name ASC'
    );
    return NextResponse.json({
      configured: true,
      records: rows.map(mapRowToAttendance),
    });
  } catch (err) {
    console.error('MySQL GET /api/attendance error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Database query failed' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  if (!isMySqlConfigured()) {
    return NextResponse.json(
      { error: 'DATABASE_URL is not configured in .env.local' },
      { status: 503 }
    );
  }

  try {
    await ensureTables();
    const pool = getPool();
    const body = await req.json();
    const action = body?.action as string | undefined;

    if (action === 'ensureRoster') {
      const targetDate = String(body.date || '').trim();
      if (!targetDate) {
        return NextResponse.json({ error: 'date is required' }, { status: 400 });
      }
      const roster = generateRosterForDate(targetDate);
      const [existingRows] = await pool.query<AttendanceRow[]>(
        'SELECT name, employee_id FROM attendance_records WHERE date = ?',
        [targetDate]
      );
      const existingNames = new Set(
        existingRows.map((r) => normalizeEmployeeName(r.name))
      );

      let createdCount = 0;
      for (const item of roster) {
        const normName = normalizeEmployeeName(item.name);
        if (existingNames.has(normName)) continue;

        const docId = generateDeterministicDocId(item.name, targetDate, item.employeeId);
        await pool.query(
          `INSERT IGNORE INTO attendance_records (
            id, employee_id, name, department, role, branch, date,
            check_in, check_out, status, notes, is_reliever, email
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            docId,
            item.employeeId || null,
            item.name,
            item.department,
            item.role || null,
            item.branch || null,
            targetDate,
            item.checkIn || '--:--',
            item.checkOut || '--:--',
            item.status || 'Pending',
            item.notes || null,
            0,
            item.email || null,
          ]
        );
        createdCount++;
      }

      return NextResponse.json({ createdCount, totalRoster: roster.length });
    }

    if (action === 'resetUnverified') {
      const targetDate = String(body.date || '').trim();
      if (!targetDate) {
        return NextResponse.json({ resetCount: 0 });
      }
      const [result] = await pool.query(
        `UPDATE attendance_records
         SET status = 'Pending', check_in = '--:--', check_out = '--:--', notes = 'Awaiting daily check-in'
         WHERE date = ? AND status = 'Present' AND is_reliever = 0
           AND LOWER(name) != 'test' AND notes LIKE '%On-Duty regular hours%'`,
        [targetDate]
      );
      const affected = (result as { affectedRows?: number })?.affectedRows || 0;
      return NextResponse.json({ resetCount: affected });
    }

    if (action === 'seed') {
      let insertedCount = 0;
      for (const item of INITIAL_ATTENDANCE_DATA) {
        const name = item.name || item.employeeName || 'Unknown';
        const docId = generateDeterministicDocId(name, item.date, item.employeeId);
        const [res] = await pool.query(
          `INSERT IGNORE INTO attendance_records (
            id, employee_id, name, department, role, branch, date,
            check_in, check_out, status, notes, is_reliever, email
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            docId,
            item.employeeId || null,
            name,
            item.department,
            item.role || null,
            item.branch || null,
            item.date,
            formatToHHmm(item.checkIn),
            formatToHHmm(item.checkOut),
            item.status,
            item.notes || null,
            item.isReliever ? 1 : 0,
            item.email || null,
          ]
        );
        if ((res as { affectedRows?: number })?.affectedRows) {
          insertedCount++;
        }
      }
      return NextResponse.json({ insertedCount, skippedCount: INITIAL_ATTENDANCE_DATA.length - insertedCount });
    }

    if (action === 'bulkImport') {
      const incoming = (body.records || []) as Attendance[];
      const replaceExisting = body.replaceExisting !== false;
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();

        if (replaceExisting && incoming.length > 0) {
          const targetDates = Array.from(
            new Set(incoming.map((r) => r.date).filter(Boolean))
          );
          if (targetDates.length > 0) {
            const placeholders = targetDates.map(() => '?').join(', ');
            await conn.query(
              `DELETE FROM attendance_records WHERE date IN (${placeholders})`,
              targetDates
            );
          }
        }

        for (const rec of incoming) {
          const name = (rec.name || rec.employeeName || '').trim();
          const cleanName = name.toLowerCase().replace(/[^a-z0-9]/g, '_');
          const cleanBranch = (rec.branch || '').toLowerCase().replace(/[^a-z0-9]/g, '_');
          const normalizedRec: Attendance = {
            ...rec,
            id:
              rec.id && rec.id.startsWith('imp_')
                ? rec.id
                : cleanBranch
                ? `imp_${rec.date}_${cleanName}_${cleanBranch}`
                : generateDeterministicDocId(name, rec.date, rec.employeeId),
          };
          await upsertAttendanceRow(conn, normalizedRec);
        }
        await conn.commit();
        return NextResponse.json({ importedCount: incoming.length });
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    }

    if (action === 'assignReliever') {
      const absentRecordId = String(body.absentRecordId || '');
      const reliever = body.reliever as RelieverDetails;
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        const [rows] = await conn.query<AttendanceRow[]>(
          'SELECT * FROM attendance_records WHERE id = ?',
          [absentRecordId]
        );
        if (!rows.length) {
          await conn.rollback();
          return NextResponse.json({ error: 'Absent record not found' }, { status: 404 });
        }
        const absent = rows[0];
        const targetDate = reliever.date || absent.date;
        const targetBranch = reliever.toBranch || absent.branch || '';

        await conn.query(
          `UPDATE attendance_records
           SET status = 'Absent', check_in = '--:--', check_out = '--:--',
               reliever_name = ?, reliever_phone = ?, reliever_from_branch = ?,
               notes = ?
           WHERE id = ?`,
          [
            reliever.relieverName,
            reliever.relieverPhone || null,
            reliever.fromBranch,
            `Replaced by Reliever: ${reliever.relieverName} (from ${reliever.fromBranch}${
              reliever.relieverPhone ? `, Ph: ${reliever.relieverPhone}` : ''
            })`,
            absentRecordId,
          ]
        );

        const relieverDocId = generateDeterministicDocId(reliever.relieverName, targetDate);
        const relieverRecord: Attendance = {
          id: relieverDocId,
          employeeId: `REL-${Date.now().toString().slice(-4)}`,
          name: reliever.relieverName,
          employeeName: reliever.relieverName,
          department: reliever.role === 'Assistant Branch Manager' ? 'ABM' : 'BM',
          role: reliever.role || 'Reliever Staff',
          branch: targetBranch,
          date: targetDate,
          checkIn: reliever.checkIn || '09:30',
          checkOut: reliever.checkOut || '18:30',
          status: 'Present',
          isReliever: true,
          coveringFor: absent.name,
          relieverFromBranch: reliever.fromBranch,
          relieverPhone: reliever.relieverPhone,
          notes:
            reliever.notes ||
            `Deputed from ${reliever.fromBranch} covering for ${absent.name}${
              reliever.relieverPhone ? ` (Ph: ${reliever.relieverPhone})` : ''
            }`,
          email: `${reliever.relieverName.toLowerCase().replace(/[^a-z0-9]/g, '')}@atticagold.com`,
        };
        await upsertAttendanceRow(conn, relieverRecord);
        await conn.commit();

        const [updatedAbsentRows] = await pool.query<AttendanceRow[]>(
          'SELECT * FROM attendance_records WHERE id = ?',
          [absentRecordId]
        );
        const [savedRelieverRows] = await pool.query<AttendanceRow[]>(
          'SELECT * FROM attendance_records WHERE id = ?',
          [relieverDocId]
        );

        return NextResponse.json({
          absentRecord: mapRowToAttendance(updatedAbsentRows[0]),
          relieverRecord: mapRowToAttendance(savedRelieverRows[0]),
        });
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    }

    // Default: create single attendance record
    const data = (body.data || body) as CreateAttendanceDTO;
    const targetName = (data.name || data.employeeName || '').trim();
    const targetDate = (data.date || '').trim();
    if (!targetName || !targetDate) {
      return NextResponse.json({ error: 'Name and date are required' }, { status: 400 });
    }

    const docId = generateDeterministicDocId(targetName, targetDate, data.employeeId);
    const [existing] = await pool.query<AttendanceRow[]>(
      'SELECT * FROM attendance_records WHERE id = ? OR (LOWER(TRIM(name)) = ? AND date = ?)',
      [docId, normalizeEmployeeName(targetName), targetDate]
    );
    if (existing.length > 0) {
      return NextResponse.json(
        {
          error: `An attendance entry for "${targetName}" on ${targetDate} already exists.`,
          code: 'DUPLICATE',
        },
        { status: 409 }
      );
    }

    const isAbsent = data.status === 'Absent';
    const checkIn = isAbsent ? '--:--' : formatToHHmm(data.checkIn || '09:30');
    const checkOut = isAbsent ? '--:--' : formatToHHmm(data.checkOut || '18:30');

    await upsertAttendanceRow(pool, {
      id: docId,
      employeeId: data.employeeId || `EMP-${Math.floor(1000 + Math.random() * 9000)}`,
      name: targetName,
      employeeName: targetName,
      department: data.department,
      role: data.role || data.department,
      branch: data.branch || 'Bannerghatta',
      date: targetDate,
      checkIn,
      checkOut,
      status: data.status,
      notes: data.notes || '',
      email:
        data.email ||
        `${targetName.toLowerCase().replace(/[^a-z0-9]/g, '')}@atticagold.com`,
    });

    const [createdRows] = await pool.query<AttendanceRow[]>(
      'SELECT * FROM attendance_records WHERE id = ?',
      [docId]
    );
    return NextResponse.json({ record: mapRowToAttendance(createdRows[0]) }, { status: 201 });
  } catch (err) {
    console.error('MySQL POST /api/attendance error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Database operation failed' },
      { status: 500 }
    );
  }
}
