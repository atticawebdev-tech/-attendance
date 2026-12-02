import { NextRequest, NextResponse } from 'next/server';
import mysql from 'mysql2/promise';
import { ensureTables, getPool, isMySqlConfigured } from '@/lib/db';

interface OptionRow extends mysql.RowDataPacket {
  option_type: 'role' | 'branch';
  option_value: string;
}

export async function GET() {
  if (!isMySqlConfigured()) {
    return NextResponse.json({ configured: false, roles: [], branches: [] });
  }

  try {
    await ensureTables();
    const pool = getPool();
    const [rows] = await pool.query<OptionRow[]>(
      'SELECT option_type, option_value FROM custom_options ORDER BY option_value ASC'
    );
    const roles = rows.filter((r) => r.option_type === 'role').map((r) => r.option_value);
    const branches = rows.filter((r) => r.option_type === 'branch').map((r) => r.option_value);
    return NextResponse.json({ configured: true, roles, branches });
  } catch (err) {
    console.error('MySQL GET /api/options error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load options' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  if (!isMySqlConfigured()) {
    return NextResponse.json({ ok: false, configured: false });
  }

  try {
    await ensureTables();
    const { type, value } = (await req.json()) as { type?: string; value?: string };
    if ((type !== 'role' && type !== 'branch') || !value?.trim()) {
      return NextResponse.json({ error: 'Valid type and value required' }, { status: 400 });
    }
    const pool = getPool();
    await pool.query(
      'INSERT IGNORE INTO custom_options (option_type, option_value) VALUES (?, ?)',
      [type, value.trim()]
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('MySQL POST /api/options error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to save option' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  if (!isMySqlConfigured()) {
    return NextResponse.json({ ok: false, configured: false });
  }

  try {
    await ensureTables();
    const { type, value } = (await req.json()) as { type?: string; value?: string };
    if ((type !== 'role' && type !== 'branch') || !value?.trim()) {
      return NextResponse.json({ error: 'Valid type and value required' }, { status: 400 });
    }
    const pool = getPool();
    await pool.query(
      'DELETE FROM custom_options WHERE option_type = ? AND LOWER(option_value) = LOWER(?)',
      [type, value.trim()]
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('MySQL DELETE /api/options error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete option' },
      { status: 500 }
    );
  }
}
