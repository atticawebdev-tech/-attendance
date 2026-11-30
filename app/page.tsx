'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Users,
  UserCheck,
  Clock,
  UserX,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';
import Header from '@/components/Header';
import StatsCard from '@/components/StatsCard';
import AttendanceFilters from '@/components/AttendanceFilters';
import AttendanceTable from '@/components/AttendanceTable';
import AttendanceModal from '@/components/AttendanceModal';
import DeleteConfirmation from '@/components/DeleteConfirmation';
import ReplaceEmployeeModal from '@/components/ReplaceEmployeeModal';
import ImportExcelModal from '@/components/ImportExcelModal';
import { DEPARTMENTS, BRANCHES } from '@/lib/dummy-data';
import {
  Attendance,
  AttendanceFiltersState,
  AttendanceFormData,
  RelieverDetails,
} from '@/types/attendance';
import {
  attendanceService,
  DuplicateAttendanceError,
} from '@/lib/attendance/attendance-service';
import { calculateAttendanceStats } from '@/lib/attendance/attendance-utils';
import { exportAttendanceToExcel } from '@/lib/attendance/excel-export';

export default function AttendanceDashboardPage() {
  // Main attendance records state
  const [records, setRecords] = useState<Attendance[]>([]);

  // Async loading & submission states
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);

  // Live Firestore detection
  const isLiveFirestore = attendanceService.isLiveFirestore();

  // Stable default date for prerendering (avoids Next.js prerender timing error)
  const [todayStr, setTodayStr] = useState('2026-11-21');
  const [yesterdayStr, setYesterdayStr] = useState('2026-11-20');

  // Defer client date evaluation to useEffect
  useEffect(() => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const clientToday = `${year}-${month}-${day}`;

    const yd = new Date();
    yd.setDate(yd.getDate() - 1);
    const yYear = yd.getFullYear();
    const yMonth = String(yd.getMonth() + 1).padStart(2, '0');
    const yDay = String(yd.getDate()).padStart(2, '0');
    const clientYesterday = `${yYear}-${yMonth}-${yDay}`;

    setTodayStr(clientToday);
    setYesterdayStr(clientYesterday);
    setFilters((prev) => (prev.date === '2026-11-21' ? { ...prev, date: clientToday } : prev));
  }, []);

  // Filter state - default to today's date
  const [filters, setFilters] = useState<AttendanceFiltersState>({
    searchQuery: '',
    department: '',
    branch: '',
    status: '',
    date: '2026-11-21',
  });

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<Attendance | null>(null);

  // Delete dialog state
  const [recordToDelete, setRecordToDelete] = useState<Attendance | null>(null);

  // Replace / Reliever state
  const [recordToReplace, setRecordToReplace] = useState<Attendance | null>(null);
  const [isReplacing, setIsReplacing] = useState(false);

  // Import Excel modal state
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  // Toast notification state
  const [toastMessage, setToastMessage] = useState<{
    text: string;
    type: 'success' | 'info' | 'error';
  } | null>(null);

  const showToast = useCallback((text: string, type: 'success' | 'info' | 'error' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => {
      setToastMessage(null);
    }, 4500);
  }, []);

  // 3. Real-Time Data Synchronization using Firestore onSnapshot
  useEffect(() => {
    const unsubscribe = attendanceService.subscribeToAttendance(
      (updatedRecords) => {
        // Ensure strictly unique IDs across incoming records
        const uniqueMap = new Map<string, Attendance>();
        updatedRecords.forEach((item) => {
          if (!uniqueMap.has(item.id)) {
            uniqueMap.set(item.id, item);
          }
        });
        setRecords(Array.from(uniqueMap.values()));
        setIsLoading(false);
      },
      (error) => {
        console.warn('Realtime Firestore synchronization status:', error);
        setIsLoading(false);
        const isUnavailable = (error as { code?: string })?.code === 'unavailable';
        if (isUnavailable) {
          showToast('Operating in offline cache mode. Live records will sync automatically.', 'info');
        } else {
          showToast(`Firestore Sync Notice: ${error.message}`, 'error');
        }
      }
    );

    // Clean up listener when component unmounts
    return () => {
      unsubscribe();
    };
  }, [showToast]);

  // Auto-populate all 62 employees for today if any are missing
  useEffect(() => {
    if (!isLoading) {
      const todayCount = records.filter((r) => r.date === todayStr).length;
      if (todayCount < 60) {
        attendanceService.ensureRosterForDate(todayStr).catch((err) => {
          console.warn('Auto roster generation notice:', err);
        });
      }
    }
  }, [isLoading, records, todayStr]);

  // Reset unverified auto-generated records to Pending so Present Today starts at 0 until verified
  useEffect(() => {
    if (!isLoading && records.length > 0) {
      const unverifiedPresentCount = records.filter(
        (r) =>
          r.date === todayStr &&
          r.status === 'Present' &&
          (r.name || '').toLowerCase() !== 'test' &&
          !r.isReliever &&
          r.notes?.includes('On-Duty regular hours')
      ).length;

      if (unverifiedPresentCount > 0) {
        attendanceService.resetUnverifiedToPending(todayStr).catch((err) => {
          console.warn('Auto reset unverified notice:', err);
        });
      }
    }
  }, [isLoading, records, todayStr]);

  // Update KPI statistics automatically whenever records or target date changes
  const kpiStats = useMemo(() => {
    return calculateAttendanceStats(records, filters.date || undefined);
  }, [records, filters.date]);

  // Filter change handler
  const handleFilterChange = <K extends keyof AttendanceFiltersState>(
    key: K,
    value: AttendanceFiltersState[K]
  ) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  // Reset filters handler
  const handleResetFilters = () => {
    setFilters({
      searchQuery: '',
      department: '',
      branch: '',
      status: '',
      date: '',
    });
    showToast('Filters reset to default view', 'info');
  };

  // Filtered records matching active filters
  const filteredRecords = useMemo(() => {
    return records.filter((record) => {
      // 1. Search Query
      if (filters.searchQuery.trim()) {
        const query = filters.searchQuery.toLowerCase().trim();
        const displayName = (record.name || record.employeeName || '').toLowerCase();
        const id = (record.employeeId || '').toLowerCase();
        const email = (record.email || '').toLowerCase();
        const dept = (record.department || '').toLowerCase();
        const branch = (record.branch || '').toLowerCase();
        if (
          !displayName.includes(query) &&
          !id.includes(query) &&
          !email.includes(query) &&
          !dept.includes(query) &&
          !branch.includes(query)
        ) {
          return false;
        }
      }

      // 2. Department
      if (filters.department && record.department !== filters.department) {
        return false;
      }

      // 2b. Branch
      if (filters.branch && record.branch !== filters.branch) {
        return false;
      }

      // 3. Status
      if (filters.status && record.status !== filters.status) {
        return false;
      }

      // 4. Date
      if (filters.date && record.date !== filters.date) {
        return false;
      }

      return true;
    });
  }, [records, filters]);

  // Open Add modal
  const handleOpenAddModal = () => {
    setEditingRecord(null);
    setIsModalOpen(true);
  };

  // Open Edit modal
  const handleOpenEditModal = (record: Attendance) => {
    setEditingRecord(record);
    setIsModalOpen(true);
  };

  // 4. CRUD Operations - Create & Update with Firestore Transaction / Duplicate Check
  const handleSaveAttendance = async (formData: AttendanceFormData, recordId?: string) => {
    setIsSaving(true);
    try {
      if (recordId) {
        // Update existing record
        const updated = await attendanceService.updateAttendance(recordId, {
          name: formData.name,
          employeeName: formData.name,
          department: formData.department,
          branch: formData.branch,
          date: formData.date,
          checkIn: formData.checkIn,
          checkOut: formData.checkOut,
          status: formData.status,
          notes: formData.notes,
        });

        setIsModalOpen(false);
        setEditingRecord(null);
        showToast(`Attendance updated for ${updated.name}`);
      } else {
        // Create new record with transactional duplicate prevention
        const created = await attendanceService.createAttendance({
          name: formData.name,
          employeeName: formData.name,
          department: formData.department,
          branch: formData.branch,
          date: formData.date,
          checkIn: formData.checkIn,
          checkOut: formData.checkOut,
          status: formData.status,
          notes: formData.notes,
        });

        setIsModalOpen(false);
        setEditingRecord(null);
        showToast(`Attendance recorded for ${created.name}`);
      }
    } catch (error) {
      if (error instanceof DuplicateAttendanceError) {
        showToast(error.message, 'error');
      } else {
        const msg = error instanceof Error ? error.message : 'Failed to save attendance record.';
        showToast(msg, 'error');
      }
      throw error;
    } finally {
      setIsSaving(false);
    }
  };

  // 4. CRUD Operations - Delete with Confirmation Dialog
  const handlePromptDelete = (record: Attendance) => {
    setRecordToDelete(record);
  };

  const handleConfirmDelete = async () => {
    if (!recordToDelete) return;
    const deletedName = recordToDelete.name || recordToDelete.employeeName || 'Employee';
    const targetId = recordToDelete.id;

    setIsDeleting(true);
    try {
      await attendanceService.deleteAttendance(targetId);
      setRecordToDelete(null);
      showToast(`Record for ${deletedName} deleted`, 'info');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to delete attendance record';
      showToast(msg, 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  // Assign Reliever / Replace Staff handler
  const handleAssignReliever = async (
    absentRecordId: string,
    reliever: RelieverDetails
  ) => {
    setIsReplacing(true);
    try {
      await attendanceService.assignReliever(absentRecordId, reliever);
      showToast(
        `Reliever ${reliever.relieverName} successfully assigned to ${reliever.toBranch}!`,
        'success'
      );
      setRecordToReplace(null);
    } catch (err: unknown) {
      console.error('Failed to assign reliever:', err);
      showToast(
        `Failed to assign reliever: ${err instanceof Error ? err.message : 'Unknown error'}`,
        'error'
      );
      throw err;
    } finally {
      setIsReplacing(false);
    }
  };

  // Seed sample data helper for Firestore
  const handleSeedFirestore = async () => {
    setIsSeeding(true);
    try {
      const result = await attendanceService.seedFirestoreWithSampleData();
      showToast(`Successfully seeded ${result.count} attendance records into Cloud Firestore!`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to seed sample records';
      showToast(msg, 'error');
    } finally {
      setIsSeeding(false);
    }
  };

  // Initialize full 62 employee roster for any date
  const handleInitializeRoster = async (targetDate?: string) => {
    const dateToInit = targetDate || filters.date || todayStr;
    setIsSaving(true);
    try {
      const res = await attendanceService.ensureRosterForDate(dateToInit);
      showToast(`Successfully initialized roster for ${dateToInit} (${res.count} employees)!`, 'success');
      if (!isLiveFirestore) {
        const all = await attendanceService.getAttendanceRecords();
        setRecords(all);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to initialize roster';
      showToast(msg, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  // Export filtered attendance records to Excel (.xlsx)
  const handleDownloadExcel = useCallback(() => {
    const success = exportAttendanceToExcel(filteredRecords, filters.date);
    if (success) {
      showToast(`Exported ${filteredRecords.length} records to Excel spreadsheet!`, 'success');
    } else {
      showToast('No records available to export.', 'info');
    }
  }, [filteredRecords, filters.date, showToast]);

  // Import attendance records from Excel / CSV upload
  const handleImportExcel = async (importedRecords: Attendance[], targetDate: string) => {
    try {
      const res = await attendanceService.bulkImportAttendance(importedRecords);
      showToast(`Successfully imported ${res.count} attendance records for ${targetDate}!`, 'success');
      setFilters((prev) => ({ ...prev, date: targetDate }));
      if (!isLiveFirestore) {
        const all = await attendanceService.getAttendanceRecords();
        setRecords(all);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to import attendance records';
      showToast(msg, 'error');
      throw err;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      {/* 1. Header */}
      <Header onAddClick={handleOpenAddModal} />

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-4 sm:space-y-6">
        {/* Toast Alert Banner */}
        {toastMessage && (
          <div
            className={`flex items-center justify-between p-3.5 border rounded-xl text-xs sm:text-sm shadow-xs animate-in fade-in slide-in-from-top-2 duration-200 ${
              toastMessage.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : toastMessage.type === 'info'
                ? 'bg-slate-100 border-slate-300 text-slate-800'
                : 'bg-blue-50 border-blue-200 text-blue-900'
            }`}
          >
            <div className="flex items-center gap-2">
              {toastMessage.type === 'error' ? (
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
              )}
              <span className="font-medium">{toastMessage.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              className="text-xs font-semibold px-2 cursor-pointer hover:opacity-75"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Dashboard Title & Quick Date Presets */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              Overview & Analytics
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Real-time monitoring of team attendance, punctuality, and daily leaves.
            </p>
          </div>

          {/* Quick Date Presets & Seed Action */}
          <div className="flex items-center gap-2 flex-wrap">
            {isLiveFirestore && records.length === 0 && (
              <button
                type="button"
                onClick={handleSeedFirestore}
                disabled={isSeeding}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                <span>{isSeeding ? 'Seeding Firestore...' : 'Seed Sample Data'}</span>
              </button>
            )}

            {filteredRecords.length < 50 && filters.date && (
              <button
                type="button"
                onClick={() => handleInitializeRoster(filters.date)}
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 transition-colors cursor-pointer shadow-2xs"
              >
                <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                <span>{isSaving ? 'Loading Team...' : `Load Full Team Roster (62 Staff)`}</span>
              </button>
            )}

            <div className="grid grid-cols-3 w-full sm:w-auto sm:inline-flex items-center gap-1 bg-white p-1 rounded-xl sm:rounded-lg border border-slate-200 text-xs shadow-xs">
              <button
                type="button"
                onClick={() => handleFilterChange('date', todayStr)}
                className={`px-3 py-2 sm:py-1.5 rounded-lg sm:rounded-md font-semibold sm:font-medium text-center transition-all cursor-pointer ${
                  filters.date === todayStr
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => handleFilterChange('date', yesterdayStr)}
                className={`px-3 py-2 sm:py-1.5 rounded-lg sm:rounded-md font-semibold sm:font-medium text-center transition-all cursor-pointer ${
                  filters.date === yesterdayStr
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                Yesterday
              </button>
              <button
                type="button"
                onClick={() => handleFilterChange('date', '')}
                className={`px-3 py-2 sm:py-1.5 rounded-lg sm:rounded-md font-semibold sm:font-medium text-center transition-all cursor-pointer ${
                  filters.date === ''
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                All Records
              </button>
            </div>
          </div>
        </div>

        {/* 2. KPI Cards Grid */}
        <section aria-label="Key Performance Indicators">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-5">
            {/* 1. Total Employees */}
            <StatsCard
              title="Total Employees"
              label="Total Employees"
              value={kpiStats.totalEmployees}
              description="BM & ABM across 54 Branches"
              icon={Users}
              variant="blue"
              badgeText="Active"
              isActive={filters.status === ''}
              onClick={() => handleFilterChange('status', '')}
              tooltip="Click to view all employees"
            />

            {/* 2. Present Today */}
            <StatsCard
              title="Present Today"
              label="Present Today"
              value={kpiStats.presentToday}
              description={`${kpiStats.presentRate}% on-duty attendance`}
              icon={UserCheck}
              variant="green"
              badgeText="On duty"
              isActive={filters.status === 'Present'}
              onClick={() => handleFilterChange('status', filters.status === 'Present' ? '' : 'Present')}
              tooltip="Click to filter Present staff"
            />

            {/* 3. Late Today */}
            <StatsCard
              title="Late Today"
              label="Late Today"
              value={kpiStats.lateToday}
              description="Checked in after 09:30 AM"
              icon={Clock}
              variant="amber"
              badgeText="Delayed"
              isActive={filters.status === 'Late'}
              onClick={() => handleFilterChange('status', filters.status === 'Late' ? '' : 'Late')}
              tooltip="Click to filter Late staff"
            />

            {/* 4. Absent Today */}
            <StatsCard
              title="Absent Today"
              label="Absent Today"
              value={kpiStats.absentToday}
              description={`${kpiStats.absentRate}% leaves & absences`}
              icon={UserX}
              variant="red"
              badgeText="Unavailable"
              isActive={filters.status === 'Absent'}
              onClick={() => handleFilterChange('status', filters.status === 'Absent' ? '' : 'Absent')}
              tooltip="Click to filter Absent staff on leave"
            />
          </div>
        </section>

        {/* 3. Filters Section */}
        <section aria-label="Filters and Search">
          <AttendanceFilters
            filters={filters}
            onFilterChange={handleFilterChange}
            onResetFilters={handleResetFilters}
            departments={DEPARTMENTS}
            branches={BRANCHES}
            totalResults={filteredRecords.length}
            totalRecords={records.length}
          />
        </section>

        {/* 4. Attendance Table Section */}
        <section aria-label="Attendance Records Table" className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-800">
                Employee Attendance Log
              </h3>
              <span className="text-xs text-slate-500">
                {filters.date ? `Showing records for ${filters.date}` : 'Showing all historic records'} • {filteredRecords.length} records
              </span>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2">
              <button
                type="button"
                onClick={() => setIsImportModalOpen(true)}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2 sm:py-1.5 text-xs sm:text-sm font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl sm:rounded-lg shadow-2xs transition-all cursor-pointer active:scale-95"
                title="Upload and import attendance from an Excel (.xlsx, .xls) or CSV file"
              >
                <Upload className="w-4 h-4 text-blue-600" />
                <span>Import Excel</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadExcel}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2 sm:py-1.5 text-xs sm:text-sm font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl sm:rounded-lg shadow-2xs transition-all cursor-pointer active:scale-95"
                title="Download records as Excel spreadsheet (.xlsx)"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>Download Excel</span>
              </button>
            </div>
          </div>

          <AttendanceTable
            records={filteredRecords}
            isLoading={isLoading}
            onEdit={handleOpenEditModal}
            onDelete={handlePromptDelete}
            onReplace={(record) => setRecordToReplace(record)}
            onResetFilters={handleResetFilters}
            onAddNew={handleOpenAddModal}
            onInitializeRoster={() => handleInitializeRoster(filters.date || todayStr)}
            activeDate={filters.date}
          />
        </section>
      </main>

      {/* 5. Add / Edit Modal */}
      <AttendanceModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingRecord(null);
        }}
        onSave={handleSaveAttendance}
        initialData={editingRecord}
        departments={DEPARTMENTS}
        branches={BRANCHES}
        isSubmitting={isSaving}
      />

      {/* 6. Delete Confirmation Dialog */}
      <DeleteConfirmation
        isOpen={Boolean(recordToDelete)}
        onClose={() => setRecordToDelete(null)}
        onConfirm={handleConfirmDelete}
        record={recordToDelete}
        isDeleting={isDeleting}
      />

      {/* 7. Replace Employee / Assign Reliever Modal */}
      <ReplaceEmployeeModal
        isOpen={Boolean(recordToReplace)}
        onClose={() => setRecordToReplace(null)}
        record={recordToReplace}
        branches={BRANCHES}
        records={records}
        onAssignReliever={handleAssignReliever}
        isSubmitting={isReplacing}
      />

      {/* 8. Import Excel Modal */}
      <ImportExcelModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onImportConfirm={handleImportExcel}
        defaultDate={filters.date || todayStr}
      />
    </div>
  );
}
