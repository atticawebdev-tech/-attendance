import { NextRequest, NextResponse } from 'next/server';
import { ensureTables, getPool, isMySqlConfigured, mapRowToAttendance, AttendanceRow } from '@/lib/db';
import { formatToHHmm } from '@/lib/attendance/attendance-utils';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isMySqlConfigured()) {
    return NextResponse.json({ error: 'DATABASE_URL not configured' }, { status: 503 });
  }

  try {
    await ensureTables();
    const { id } = await context.params;
    const body = await req.json();
    const pool = getPool();

    const [existingRows] = await pool.query<AttendanceRow[]>(
      'SELECT * FROM attendance_records WHERE id = ?',
      [id]
    );
    if (!existingRows.length) {
      return NextResponse.json({ error: 'Attendance record not found' }, { status: 404 });
    }
    const existing = existingRows[0];

    const newStatus = body.status ?? existing.status;
    const isAbsent = newStatus === 'Absent';
    const checkIn = isAbsent
      ? '--:--'
      : body.checkIn !== undefined
      ? formatToHHmm(body.checkIn)
      : existing.check_in;
    const checkOut = isAbsent
      ? '--:--'
      : body.checkOut !== undefined
      ? formatToHHmm(body.checkOut)
      : existing.check_out;

    await pool.query(
      `UPDATE attendance_records
       SET name = ?, department = ?, role = ?, branch = ?, date = ?,
           check_in = ?, check_out = ?, status = ?, notes = ?,
           employee_id = ?, email = ?
       WHERE id = ?`,
      [
        body.name ?? body.employeeName ?? existing.name,
        body.department ?? existing.department,
        body.role ?? existing.role,
        body.branch ?? existing.branch,
        body.date ?? existing.date,
        checkIn,
        checkOut,
        newStatus,
        body.notes ?? existing.notes,
        body.employeeId ?? existing.employee_id,
        body.email ?? existing.email,
        id,
      ]
    );

    const [updatedRows] = await pool.query<AttendanceRow[]>(
      'SELECT * FROM attendance_records WHERE id = ?',
      [id]
    );
    return NextResponse.json({ record: mapRowToAttendance(updatedRows[0]) });
  } catch (err) {
    console.error('MySQL PATCH /api/attendance/[id] error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Update failed' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isMySqlConfigured()) {
    return NextResponse.json({ error: 'DATABASE_URL not configured' }, { status: 503 });
  }

  try {
    await ensureTables();
    const { id } = await context.params;
    const pool = getPool();
    await pool.query('DELETE FROM attendance_records WHERE id = ?', [id]);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('MySQL DELETE /api/attendance/[id] error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Delete failed' },
      { status: 500 }
    );
  }
}
