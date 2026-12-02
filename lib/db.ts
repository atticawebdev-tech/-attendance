import mysql from 'mysql2/promise';
import { Attendance, AttendanceStatus } from '@/types/attendance';

const globalForMysql = globalThis as unknown as {
  mysqlPool?: mysql.Pool;
  tablesInitialized?: Promise<void>;
};

export function isMySqlConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
}

export function getPool(): mysql.Pool {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not configured in .env.local');
  }
  if (!globalForMysql.mysqlPool) {
    globalForMysql.mysqlPool = mysql.createPool({
      uri: process.env.DATABASE_URL,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      allowPublicKeyRetrieval: true,
    });
  }
  return globalForMysql.mysqlPool;
}

export async function ensureTables(): Promise<void> {
  if (!globalForMysql.tablesInitialized) {
    globalForMysql.tablesInitialized = (async () => {
      const pool = getPool();
      await pool.query(`
        CREATE TABLE IF NOT EXISTS attendance_records (
          id VARCHAR(191) PRIMARY KEY,
          employee_id VARCHAR(100) NULL,
          name VARCHAR(255) NOT NULL,
          department VARCHAR(100) NOT NULL,
          role VARCHAR(150) NULL,
          branch VARCHAR(150) NULL,
          date VARCHAR(20) NOT NULL,
          check_in VARCHAR(20) NOT NULL DEFAULT '--:--',
          check_out VARCHAR(20) NOT NULL DEFAULT '--:--',
          status VARCHAR(30) NOT NULL DEFAULT 'Pending',
          notes TEXT NULL,
          is_reliever TINYINT(1) NOT NULL DEFAULT 0,
          covering_for VARCHAR(255) NULL,
          reliever_name VARCHAR(255) NULL,
          reliever_phone VARCHAR(50) NULL,
          reliever_from_branch VARCHAR(150) NULL,
          email VARCHAR(255) NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_date (date),
          INDEX idx_name_date (name, date)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS custom_options (
          id INT AUTO_INCREMENT PRIMARY KEY,
          option_type ENUM('role', 'branch') NOT NULL,
          option_value VARCHAR(150) NOT NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY uniq_type_val (option_type, option_value)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);
    })().catch((err) => {
      globalForMysql.tablesInitialized = undefined;
      throw err;
    });
  }
  return globalForMysql.tablesInitialized;
}

export interface AttendanceRow extends mysql.RowDataPacket {
  id: string;
  employee_id: string | null;
  name: string;
  department: string;
  role: string | null;
  branch: string | null;
  date: string;
  check_in: string;
  check_out: string;
  status: string;
  notes: string | null;
  is_reliever: number;
  covering_for: string | null;
  reliever_name: string | null;
  reliever_phone: string | null;
  reliever_from_branch: string | null;
  email: string | null;
  created_at: Date | string;
}

export function mapRowToAttendance(row: AttendanceRow): Attendance {
  return {
    id: row.id,
    employeeId: row.employee_id || undefined,
    name: row.name,
    employeeName: row.name,
    department: row.department,
    role: row.role || undefined,
    branch: row.branch || undefined,
    date: row.date,
    checkIn: row.check_in || '--:--',
    checkOut: row.check_out || '--:--',
    status: row.status as AttendanceStatus,
    notes: row.notes || undefined,
    isReliever: Boolean(row.is_reliever),
    coveringFor: row.covering_for || undefined,
    relieverName: row.reliever_name || undefined,
    relieverPhone: row.reliever_phone || undefined,
    relieverFromBranch: row.reliever_from_branch || undefined,
    email: row.email || undefined,
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : String(row.created_at || new Date().toISOString()),
  };
}
