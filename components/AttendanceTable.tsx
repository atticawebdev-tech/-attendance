'use client';

import React from 'react';
import {
  Edit3,
  Trash2,
  Clock,
  Calendar,
  AlertCircle,
  MapPin,
  RotateCcw,
  Plus,
  ArrowLeftRight,
  Sparkles,
} from 'lucide-react';
import { Attendance, AttendanceStatus } from '@/types/attendance';
import { formatToDisplayTime } from '@/lib/attendance/attendance-utils';

interface AttendanceTableProps {
  records: Attendance[];
  isLoading?: boolean;
  onEdit: (record: Attendance) => void;
  onDelete: (record: Attendance) => void;
  onReplace?: (record: Attendance) => void;
  onResetFilters?: () => void;
  onAddNew?: () => void;
  onInitializeRoster?: () => void;
  activeDate?: string;
}

// Helper to extract full reliever details from fields or notes
function extractRelieverInfo(record: Attendance) {
  let phone = record.relieverPhone || '';
  let fromBranch = record.relieverFromBranch || '';
  let coveringFor = record.coveringFor || '';
  let relieverName = record.relieverName || '';

  if (record.notes) {
    if (!phone) {
      const phoneMatch = record.notes.match(/Ph(?:one)?:\s*([0-9]{10})/i);
      if (phoneMatch) phone = phoneMatch[1];
    }
    if (!fromBranch) {
      const fromMatch = record.notes.match(/from\s+([a-zA-Z0-9\s-]+?)(?:,|\)|Ph)/i);
      if (fromMatch) fromBranch = fromMatch[1].trim();
    }
    if (!coveringFor) {
      const covMatch = record.notes.match(/covering for\s+([a-zA-Z0-9\s-]+?)(?:\(|\)|,|$)/i);
      if (covMatch) coveringFor = covMatch[1].trim();
    }
    if (!relieverName) {
      const relMatch = record.notes.match(/Reliever:\s*([a-zA-Z0-9\s-]+?)(?:\(|,|$)/i);
      if (relMatch) relieverName = relMatch[1].trim();
    }
  }

  return { phone, fromBranch, coveringFor, relieverName };
}

// Function to generate deterministic avatar background colors based on employee name
function getAvatarColor(name: string) {
  const colors = [
    'bg-blue-100 text-blue-700',
    'bg-emerald-100 text-emerald-700',
    'bg-purple-100 text-purple-700',
    'bg-indigo-100 text-indigo-700',
    'bg-amber-100 text-amber-700',
    'bg-teal-100 text-teal-700',
    'bg-rose-100 text-rose-700',
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length];
}

function getInitials(name: string) {
  return name
    .split(' ')
    .map((n) => n[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

function getRoleBadgeInfo(record: Attendance) {
  if (record.role === 'Assistant Branch Manager' || record.department === 'ABM') {
    return {
      label: 'ABM',
      className: 'bg-indigo-50 text-indigo-700 border border-indigo-200',
    };
  }
  if (
    record.role === 'Branch Manager' ||
    record.department === 'BM' ||
    (!record.department && !record.role)
  ) {
    return {
      label: 'BM',
      className: 'bg-blue-50 text-blue-700 border border-blue-200',
    };
  }
  return {
    label: record.department || record.role || 'Staff',
    className: 'bg-purple-50 text-purple-700 border border-purple-200',
  };
}

function isAutoRelieverNote(notes?: string): boolean {
  if (!notes) return false;
  return (
    notes.includes('Replaced by Reliever') ||
    notes.includes('Reliever assigned covering') ||
    notes.includes('Covered by Reliever') ||
    notes.includes('Deputed from ') ||
    notes.includes('covering for ') ||
    notes.includes('inter-branch support')
  );
}

function RelieverPill({
  record,
  onReplace,
}: {
  record: Attendance;
  onReplace?: (record: Attendance) => void;
}) {
  if (!record.isReliever && !record.relieverName) return null;

  const isClickable = Boolean(onReplace);
  if (record.isReliever) {
    return (
      <button
        type="button"
        disabled={!isClickable}
        onClick={() => onReplace?.(record)}
        title={isClickable ? 'Click to change reliever assignment' : undefined}
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-700 border border-purple-200 ${
          isClickable ? 'hover:bg-purple-200/70 active:scale-95 transition-all cursor-pointer' : ''
        }`}
      >
        <ArrowLeftRight className="w-2.5 h-2.5" />
        <span>Reliever</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={!isClickable}
      onClick={() => onReplace?.(record)}
      title={isClickable ? 'Click to change reliever' : undefined}
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 ${
        isClickable ? 'hover:bg-emerald-200/70 active:scale-95 transition-all cursor-pointer' : ''
      }`}
    >
      <ArrowLeftRight className="w-2.5 h-2.5" />
      <span>Covered by {record.relieverName}</span>
    </button>
  );
}

function RelieverSubtitle({
  record,
  relieverInfo,
}: {
  record: Attendance;
  relieverInfo: ReturnType<typeof extractRelieverInfo>;
}) {
  if (record.isReliever) {
    return (
      <p className="text-xs text-purple-700/90 font-medium truncate mt-0.5">
        Covering {relieverInfo.coveringFor || 'Absent Staff'}
        {relieverInfo.fromBranch ? ` • From ${relieverInfo.fromBranch}` : ''}
      </p>
    );
  }

  if (record.relieverName) {
    return relieverInfo.fromBranch ? (
      <p className="text-xs text-emerald-700/90 font-medium truncate mt-0.5">
        Reliever from {relieverInfo.fromBranch}
      </p>
    ) : null;
  }

  if (record.notes && !isAutoRelieverNote(record.notes)) {
    return (
      <p className="text-xs text-slate-500 italic max-w-sm truncate mt-0.5" title={record.notes}>
        {record.notes}
      </p>
    );
  }

  return null;
}

function StatusBadge({ status }: { status: AttendanceStatus }) {
  switch (status) {
    case 'Present':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          Present
        </span>
      );
    case 'Late':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
          Late
        </span>
      );
    case 'Half-Day':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-yellow-50 text-yellow-800 border border-yellow-200">
          <span className="w-1.5 h-1.5 rounded-full bg-yellow-500" />
          Half-Day
        </span>
      );
    case 'Absent':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-rose-50 text-rose-700 border border-rose-200">
          <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
          Absent
        </span>
      );
    case 'Pending':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
          <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
          Pending
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
          {status}
        </span>
      );
  }
}

export default function AttendanceTable({
  records,
  isLoading = false,
  onEdit,
  onDelete,
  onReplace,
  onResetFilters,
  onAddNew,
  onInitializeRoster,
  activeDate,
}: AttendanceTableProps) {
  // Guarantee strictly 1 record per employee per date (preferring employeeId so same-name staff at different branches stay distinct)
  const uniqueRecords = React.useMemo(() => {
    const personDateMap = new Map<string, Attendance>();

    records.forEach((record) => {
      const nameKey = (record.name || record.employeeName || '').toLowerCase().trim();
      const branchKey = (record.branch || '').toLowerCase().trim();
      const idKey = (record.employeeId || '').toLowerCase().trim();
      const dateKey = record.date || '';
      const personKey = `${idKey || `${nameKey}_${branchKey}`}_${dateKey}`;

      const existing = personDateMap.get(personKey);
      if (!existing) {
        personDateMap.set(personKey, record);
      } else {
        // If an employee was deputed as a reliever, prefer their active reliever duty record
        if (record.isReliever && !existing.isReliever) {
          personDateMap.set(personKey, record);
        }
      }
    });

    return Array.from(personDateMap.values());
  }, [records]);

  const [showAll, setShowAll] = React.useState(false);

  const visibleRecords = React.useMemo(
    () => (showAll ? uniqueRecords : uniqueRecords.slice(0, 10)),
    [uniqueRecords, showAll]
  );
  // Skeleton loading view
  if (isLoading) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between animate-pulse">
          <div className="h-4 bg-slate-200 rounded w-36" />
          <div className="h-4 bg-slate-200 rounded w-24" />
        </div>
        <div className="p-6 space-y-4">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="flex items-center justify-between gap-4 animate-pulse">
              <div className="flex items-center gap-3 w-1/4">
                <div className="w-10 h-10 rounded-full bg-slate-200" />
                <div className="space-y-1.5 flex-1">
                  <div className="h-3.5 bg-slate-200 rounded w-3/4" />
                  <div className="h-2.5 bg-slate-100 rounded w-1/2" />
                </div>
              </div>
              <div className="h-3 bg-slate-200 rounded w-24" />
              <div className="h-3 bg-slate-200 rounded w-20" />
              <div className="h-3 bg-slate-200 rounded w-16" />
              <div className="h-3 bg-slate-200 rounded w-16" />
              <div className="h-6 bg-slate-200 rounded-full w-20" />
              <div className="h-8 bg-slate-100 rounded w-16" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Empty state view
  if (uniqueRecords.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-10 sm:p-14 text-center">
        <div className="w-14 h-14 mx-auto rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mb-4">
          <AlertCircle className="w-7 h-7" />
        </div>
        <h3 className="text-base font-semibold text-slate-800 mb-1">
          {activeDate ? `No attendance recorded for ${activeDate}` : 'No attendance records found'}
        </h3>
        <p className="text-sm text-slate-500 max-w-md mx-auto mb-6">
          {activeDate
            ? `Attendance has not been generated for ${activeDate} yet. You can initialize the full team roster (62 employees across 54 branches) with one click or view all records.`
            : 'No employee records matched your active filters or search term. Try adjusting your filters or record a new attendance entry.'}
        </p>
        <div className="flex items-center justify-center gap-3 flex-wrap">
          {onInitializeRoster && activeDate && (
            <button
              type="button"
              onClick={onInitializeRoster}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-all shadow-xs cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>Initialize Roster for {activeDate} (62 Employees)</span>
            </button>
          )}
          {onResetFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{activeDate ? 'View All Records' : 'Reset Filters'}</span>
            </button>
          )}
          {onAddNew && (
            <button
              type="button"
              onClick={onAddNew}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Single Record</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl sm:rounded-xl border border-slate-200 shadow-xs overflow-hidden">
      {/* Mobile App-Style Card List */}
      <div className="md:hidden divide-y divide-slate-100">
        {visibleRecords.map((record) => {
          const displayName = record.name || record.employeeName || 'Unknown Employee';
          const avatarStyle = getAvatarColor(displayName);
          const initials = getInitials(displayName);
          const displayCheckIn = formatToDisplayTime(record.checkIn);
          const displayCheckOut = formatToDisplayTime(record.checkOut);
          const relieverInfo = extractRelieverInfo(record);
          const roleBadge = getRoleBadgeInfo(record);

          return (
            <div key={record.id} className="p-3.5 space-y-2.5 active:bg-slate-50/80 transition-colors">
              {/* Top Row: Avatar, Name & Status */}
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-full ${avatarStyle} flex items-center justify-center font-bold text-xs ring-2 ring-white shadow-xs shrink-0`}
                  >
                    {initials}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="font-semibold text-sm text-slate-900 truncate">
                        {displayName}
                      </p>
                      <span
                        className={`inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-bold tracking-wide ${roleBadge.className}`}
                      >
                        {roleBadge.label}
                      </span>
                      <RelieverPill record={record} onReplace={onReplace} />
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-0.5">
                      <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                      <span className="truncate">{record.branch || 'Bannerghatta'}</span>
                    </div>
                  </div>
                </div>

                <div className="shrink-0">
                  <StatusBadge status={record.status} />
                </div>
              </div>

              <RelieverSubtitle record={record} relieverInfo={relieverInfo} />

              {/* Bottom Info + Actions Row */}
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <div className="flex items-center gap-3 text-[11px] text-slate-600 flex-wrap">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-slate-400" />
                    {record.date}
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                    <Clock className="w-3 h-3 text-slate-400" />
                    {displayCheckIn} – {displayCheckOut}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {onReplace && (
                    <button
                      type="button"
                      onClick={() => onReplace(record)}
                      title={record.status === 'Absent' ? `Assign Reliever for ${displayName}` : `Deploy ${displayName} as Reliever`}
                      className="p-2 text-amber-700 bg-amber-50 active:bg-amber-100 border border-amber-200/80 rounded-xl shadow-2xs transition-all active:scale-95 cursor-pointer"
                      aria-label={`Reliever assignment for ${displayName}`}
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onEdit(record)}
                    title="Edit Attendance"
                    className="p-2 text-blue-700 bg-blue-50 active:bg-blue-100 border border-blue-200/80 rounded-xl shadow-2xs transition-all active:scale-95 cursor-pointer"
                    aria-label={`Edit ${displayName}`}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(record)}
                    title="Delete Attendance"
                    className="p-2 text-rose-700 bg-rose-50 active:bg-rose-100 border border-rose-200/80 rounded-xl shadow-2xs transition-all active:scale-95 cursor-pointer"
                    aria-label={`Delete ${displayName}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Table View */}
      <div className="hidden md:block overflow-x-auto xl:overflow-x-visible">
        <table className="w-full text-left border-collapse table-auto">
          <thead>
            <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              <th scope="col" className="py-3 px-3 sm:px-4 text-left">Employee Name</th>
              <th scope="col" className="py-3 px-2 text-center w-20">Role</th>
              <th scope="col" className="py-3 px-2 sm:px-3 text-left">Branch</th>
              <th scope="col" className="py-3 px-2 sm:px-3 text-left w-28">Date</th>
              <th scope="col" className="py-3 px-2 sm:px-3 text-left w-24">Check In</th>
              <th scope="col" className="py-3 px-2 sm:px-3 text-left w-24">Check Out</th>
              <th scope="col" className="py-3 px-2 sm:px-3 text-center w-28">Status</th>
              <th scope="col" className="py-3 px-3 sm:px-4 text-center w-36">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm text-slate-700">
            {visibleRecords.map((record) => {
              const displayName = record.name || record.employeeName || 'Unknown Employee';
              const avatarStyle = getAvatarColor(displayName);
              const initials = getInitials(displayName);
              const displayCheckIn = formatToDisplayTime(record.checkIn);
              const displayCheckOut = formatToDisplayTime(record.checkOut);
              const relieverInfo = extractRelieverInfo(record);

              return (
                <tr
                  key={record.id}
                  className="hover:bg-slate-50/70 transition-colors group"
                >
                  {/* 1. Employee Name & ID */}
                  <td className="py-2.5 px-4 sm:px-6">
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-9 h-9 rounded-full ${avatarStyle} flex items-center justify-center font-bold text-xs ring-2 ring-white shadow-xs shrink-0`}
                      >
                        {initials}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="font-semibold text-slate-900 truncate group-hover:text-blue-600 transition-colors">
                            {displayName}
                          </p>
                          <RelieverPill record={record} onReplace={onReplace} />
                        </div>

                        <RelieverSubtitle record={record} relieverInfo={relieverInfo} />
                      </div>
                    </div>
                  </td>

                  {/* 2. Role / Designation */}
                  <td className="py-3 px-2 text-center whitespace-nowrap">
                    <div className="flex items-center justify-center">
                      {(() => {
                        const roleBadge = getRoleBadgeInfo(record);
                        return (
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-bold tracking-wide ${roleBadge.className}`}
                          >
                            {roleBadge.label}
                          </span>
                        );
                      })()}
                    </div>
                  </td>

                  {/* 2b. Branch */}
                  <td className="py-3.5 px-3 whitespace-nowrap">
                    <div className="flex items-center gap-1.5 text-xs text-slate-600">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{record.branch || 'Bannerghatta'}</span>
                    </div>
                  </td>

                  {/* 3. Date */}
                  <td className="py-3.5 px-3 whitespace-nowrap">
                    <div className="flex items-center gap-1.5 text-xs text-slate-600">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span>{record.date}</span>
                    </div>
                  </td>

                  {/* 4. Check In */}
                  <td className="py-3.5 px-3 whitespace-nowrap">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>{displayCheckIn}</span>
                    </div>
                  </td>

                  {/* 5. Check Out */}
                  <td className="py-3.5 px-3 whitespace-nowrap">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>{displayCheckOut}</span>
                    </div>
                  </td>

                  {/* 6. Status */}
                  <td className="py-3 px-2 sm:px-3 text-center whitespace-nowrap">
                    <div className="flex items-center justify-center">
                      <StatusBadge status={record.status} />
                    </div>
                  </td>

                  {/* 7. Actions (Centered, clean alignment) */}
                  <td className="py-2.5 px-3 sm:px-4 text-center whitespace-nowrap w-36">
                    <div className="flex items-center justify-center gap-1.5">
                      {onReplace && (
                        <button
                          type="button"
                          onClick={() => onReplace(record)}
                          title={record.status === 'Absent' ? `Assign Reliever for ${displayName}` : `Deploy ${displayName} as Reliever`}
                          className="p-1.5 text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200/80 rounded-lg shadow-2xs transition-all active:scale-95 cursor-pointer"
                          aria-label={`Reliever assignment for ${displayName}`}
                        >
                          <ArrowLeftRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onEdit(record)}
                        title="Edit Attendance"
                        className="p-1.5 text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200/80 rounded-lg shadow-2xs transition-all active:scale-95 cursor-pointer"
                        aria-label={`Edit ${displayName}`}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(record)}
                        title="Delete Attendance"
                        className="p-1.5 text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200/80 rounded-lg shadow-2xs transition-all active:scale-95 cursor-pointer"
                        aria-label={`Delete ${displayName}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Clean Single-Action Table Footer */}
      <div className="px-4 sm:px-6 py-3 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between text-xs text-slate-500 gap-3">
        <span>
          Showing <strong className="text-slate-700">{visibleRecords.length}</strong> of{' '}
          <strong className="text-slate-700">{uniqueRecords.length}</strong> records
        </span>

        {uniqueRecords.length > 10 && (
          <button
            type="button"
            onClick={() => setShowAll((prev) => !prev)}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 border border-blue-200 transition-colors cursor-pointer"
          >
            {showAll ? 'Show Less' : `Show All (${uniqueRecords.length})`}
          </button>
        )}
      </div>
    </div>
  );
}
