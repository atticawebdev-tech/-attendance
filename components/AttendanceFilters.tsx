'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  Search,
  Filter,
  RotateCcw,
  Calendar,
  Building2,
  UserCheck,
  MapPin,
  Plus,
  Check,
  X,
  Trash2,
  ChevronDown,
} from 'lucide-react';
import { AttendanceFiltersState, AttendanceStatus, Department, Branch } from '@/types/attendance';

interface AttendanceFiltersProps {
  filters: AttendanceFiltersState;
  onFilterChange: <K extends keyof AttendanceFiltersState>(
    key: K,
    value: AttendanceFiltersState[K]
  ) => void;
  onResetFilters: () => void;
  departments: Department[];
  branches: Branch[];
  customRoles?: string[];
  customBranches?: string[];
  onAddRole?: (role: string) => void;
  onAddBranch?: (branch: string) => void;
  onDeleteRole?: (role: string) => void;
  onDeleteBranch?: (branch: string) => void;
  todayStr?: string;
  yesterdayStr?: string;
  totalResults: number;
  totalRecords: number;
}

const STATUS_OPTIONS: AttendanceStatus[] = ['Present', 'Late', 'Half-Day', 'Absent', 'Pending'];

interface DropdownOption {
  value: string;
  label: string;
  deletable?: boolean;
}

function FilterDropdown({
  value,
  options,
  placeholder,
  icon: Icon,
  searchable = false,
  addLabel,
  onChange,
  onAddClick,
  onDeleteOption,
}: {
  value: string;
  options: DropdownOption[];
  placeholder: string;
  icon: React.ComponentType<{ className?: string }>;
  searchable?: boolean;
  addLabel?: string;
  onChange: (val: string) => void;
  onAddClick?: () => void;
  onDeleteOption?: (val: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setSearch('');
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        setSearch('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  const selectedOption = options.find((o) => o.value === value);
  const displayLabel = selectedOption?.label || placeholder;

  const filteredOptions = searchable && search.trim()
    ? options.filter((o) => o.label.toLowerCase().includes(search.toLowerCase().trim()))
    : options;

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`w-full pl-9 pr-8 py-2 text-left text-xs sm:text-sm border rounded-xl sm:rounded-lg transition-all cursor-pointer flex items-center justify-between ${
          isOpen
            ? 'bg-white border-blue-500 ring-2 ring-blue-100 text-slate-900'
            : 'bg-slate-50 border-slate-200 hover:bg-white text-slate-800'
        } font-medium`}
      >
        <Icon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <span className="truncate block">{displayLabel}</span>
        <ChevronDown
          className={`w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-blue-600' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div className="absolute left-0 right-0 top-full mt-1.5 z-40 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-100 min-w-[200px]">
          {searchable && (
            <div className="p-2 border-b border-slate-100 bg-slate-50/70">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  autoFocus
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search..."
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800 placeholder-slate-400 focus:outline-hidden focus:border-blue-500"
                />
              </div>
            </div>
          )}

          <ul className="max-h-60 overflow-y-auto py-1 divide-y divide-slate-50">
            {filteredOptions.length === 0 ? (
              <li className="px-3 py-2.5 text-xs text-slate-400 text-center">No matches found</li>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <li key={opt.value || '__all__'}>
                    <div
                      onClick={() => {
                        onChange(opt.value);
                        setIsOpen(false);
                        setSearch('');
                      }}
                      className={`px-3 py-2 text-xs sm:text-sm flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-blue-50 text-blue-700 font-semibold'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {opt.deletable && onDeleteOption && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteOption(opt.value);
                            }}
                            title={`Delete "${opt.label}"`}
                            className="p-1 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {isSelected && <Check className="w-3.5 h-3.5 text-blue-600" />}
                      </div>
                    </div>
                  </li>
                );
              })
            )}
          </ul>

          {onAddClick && addLabel && (
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                setSearch('');
                onAddClick();
              }}
              className="w-full px-3 py-2 text-xs font-semibold text-blue-600 bg-blue-50/60 hover:bg-blue-50 border-t border-slate-100 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{addLabel}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default function AttendanceFilters({
  filters,
  onFilterChange,
  onResetFilters,
  departments,
  branches,
  customRoles: savedCustomRoles = [],
  customBranches: savedCustomBranches = [],
  onAddRole,
  onAddBranch,
  onDeleteRole,
  onDeleteBranch,
  todayStr,
  yesterdayStr,
  totalResults,
  totalRecords,
}: AttendanceFiltersProps) {
  const canDeleteSelectedRole =
    Boolean(filters.department) &&
    savedCustomRoles.some((r) => r.toLowerCase() === filters.department.toLowerCase());
  const canDeleteSelectedBranch =
    Boolean(filters.branch) &&
    savedCustomBranches.some((b) => b.toLowerCase() === filters.branch.toLowerCase());
  const [isAddingRole, setIsAddingRole] = useState(false);
  const [newRoleText, setNewRoleText] = useState('');
  const [isAddingBranch, setIsAddingBranch] = useState(false);
  const [newBranchText, setNewBranchText] = useState('');
  const [isRangeMode, setIsRangeMode] = useState(
    () => Boolean(filters.dateFrom && filters.dateTo && filters.dateFrom !== filters.dateTo)
  );

  const handleSaveRole = () => {
    const trimmed = newRoleText.trim();
    if (trimmed && onAddRole) {
      onAddRole(trimmed);
      onFilterChange('department', trimmed);
    }
    setNewRoleText('');
    setIsAddingRole(false);
  };

  const handleSaveBranch = () => {
    const trimmed = newBranchText.trim();
    if (trimmed && onAddBranch) {
      onAddBranch(trimmed);
      onFilterChange('branch', trimmed);
    }
    setNewBranchText('');
    setIsAddingBranch(false);
  };

  const customRoles = React.useMemo(() => {
    const standard = new Set(['BM', 'ABM', 'Branch Manager', 'Assistant Branch Manager']);
    return Array.from(new Set(departments.map((d) => String(d).trim()).filter((d) => d && !standard.has(d))));
  }, [departments]);

  const isFiltered =
    Boolean(filters.searchQuery) ||
    Boolean(filters.department) ||
    Boolean(filters.branch) ||
    Boolean(filters.status) ||
    Boolean(filters.dateFrom) ||
    Boolean(filters.dateTo);

  return (
    <div className="bg-white rounded-2xl sm:rounded-xl border border-slate-200 p-3.5 sm:p-5 shadow-xs">
      {/* Top Filter Bar Header */}
      <div className="flex items-center justify-between pb-3 sm:pb-4 mb-3 sm:mb-4 border-b border-slate-100 gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-slate-500 shrink-0" />
          <h2 className="text-sm font-semibold text-slate-800">Filter Records</h2>
          <span className="text-[11px] sm:text-xs bg-slate-100 text-slate-600 font-medium px-2 py-0.5 rounded-full">
            {totalResults} / {totalRecords}
          </span>
        </div>

        {isFiltered && (
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800 hover:bg-blue-50 px-2 py-1 rounded-lg transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* Filter Controls Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-3.5">
        {/* 1. Search by employee name or ID (always visible) */}
        <div className="col-span-2 sm:col-span-1">
          <label className="block text-xs font-medium text-slate-600 mb-1.5">
            Search Employee
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={filters.searchQuery}
              onChange={(e) => onFilterChange('searchQuery', e.target.value)}
              placeholder="Search employee name..."
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl sm:rounded-lg text-slate-800 placeholder-slate-400 focus:outline-hidden focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all"
            />
          </div>
        </div>

        {/* 2. Filter by role (BM / ABM / Custom) */}
        <div className="block">
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-xs font-medium text-slate-600">
              Role / Designation
            </label>
            <div className="flex items-center gap-2">
              {onDeleteRole && canDeleteSelectedRole && !isAddingRole && (
                <button
                  type="button"
                  onClick={() => onDeleteRole(filters.department)}
                  title={`Delete "${filters.department}"`}
                  className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-rose-600 hover:text-rose-800 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Delete</span>
                </button>
              )}
              {onAddRole && !isAddingRole && (
                <button
                  type="button"
                  onClick={() => setIsAddingRole(true)}
                  className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add</span>
                </button>
              )}
            </div>
          </div>
          {isAddingRole ? (
            <div className="flex items-center gap-1">
              <input
                type="text"
                autoFocus
                value={newRoleText}
                onChange={(e) => setNewRoleText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSaveRole();
                  } else if (e.key === 'Escape') {
                    setIsAddingRole(false);
                    setNewRoleText('');
                  }
                }}
                placeholder="New role..."
                className="w-full min-w-0 px-2.5 py-2 text-xs sm:text-sm bg-white border border-blue-400 rounded-xl sm:rounded-lg text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-blue-100"
              />
              <button
                type="button"
                onClick={handleSaveRole}
                title="Save Role"
                className="p-2 text-white bg-blue-600 hover:bg-blue-700 rounded-lg shrink-0 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsAddingRole(false);
                  setNewRoleText('');
                }}
                title="Cancel"
                className="p-2 text-slate-500 bg-slate-100 hover:bg-slate-200 rounded-lg shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <FilterDropdown
              value={filters.department}
              placeholder="All Roles"
              icon={Building2}
              options={[
                { value: '', label: 'All Roles' },
                { value: 'BM', label: 'BM (Branch Manager)' },
                { value: 'ABM', label: 'ABM (Assistant Branch Manager)' },
                ...customRoles.map((role) => ({
                  value: role,
                  label: role,
                  deletable: savedCustomRoles.some(
                    (r) => r.toLowerCase() === role.toLowerCase()
                  ),
                })),
              ]}
              addLabel={onAddRole ? 'Add Custom Role' : undefined}
              onChange={(val) => onFilterChange('department', val)}
              onAddClick={onAddRole ? () => setIsAddingRole(true) : undefined}
              onDeleteOption={onDeleteRole}
            />
          )}
        </div>

        {/* 3. Filter by branch */}
        <div className="block">
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-xs font-medium text-slate-600">
              Branch / Location
            </label>
            <div className="flex items-center gap-2">
              {onDeleteBranch && canDeleteSelectedBranch && !isAddingBranch && (
                <button
                  type="button"
                  onClick={() => onDeleteBranch(filters.branch)}
                  title={`Delete "${filters.branch}"`}
                  className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-rose-600 hover:text-rose-800 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Delete</span>
                </button>
              )}
              {onAddBranch && !isAddingBranch && (
                <button
                  type="button"
                  onClick={() => setIsAddingBranch(true)}
                  className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add</span>
                </button>
              )}
            </div>
          </div>
          {isAddingBranch ? (
            <div className="flex items-center gap-1">
              <input
                type="text"
                autoFocus
                value={newBranchText}
                onChange={(e) => setNewBranchText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSaveBranch();
                  } else if (e.key === 'Escape') {
                    setIsAddingBranch(false);
                    setNewBranchText('');
                  }
                }}
                placeholder="New branch..."
                className="w-full min-w-0 px-2.5 py-2 text-xs sm:text-sm bg-white border border-blue-400 rounded-xl sm:rounded-lg text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-blue-100"
              />
              <button
                type="button"
                onClick={handleSaveBranch}
                title="Save Branch"
                className="p-2 text-white bg-blue-600 hover:bg-blue-700 rounded-lg shrink-0 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsAddingBranch(false);
                  setNewBranchText('');
                }}
                title="Cancel"
                className="p-2 text-slate-500 bg-slate-100 hover:bg-slate-200 rounded-lg shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <FilterDropdown
              value={filters.branch}
              placeholder="All Branches"
              icon={MapPin}
              searchable
              options={[
                { value: '', label: 'All Branches' },
                ...branches.map((br) => ({
                  value: br,
                  label: br,
                  deletable: savedCustomBranches.some(
                    (b) => b.toLowerCase() === br.toLowerCase()
                  ),
                })),
              ]}
              addLabel={onAddBranch ? 'Add Custom Branch' : undefined}
              onChange={(val) => onFilterChange('branch', val)}
              onAddClick={onAddBranch ? () => setIsAddingBranch(true) : undefined}
              onDeleteOption={onDeleteBranch}
            />
          )}
        </div>

        {/* 4. Filter by attendance status */}
        <div className="block">
          <label className="block text-xs font-medium text-slate-600 mb-1.5">
            Attendance Status
          </label>
          <FilterDropdown
            value={filters.status}
            placeholder="All Statuses"
            icon={UserCheck}
            options={[
              { value: '', label: 'All Statuses' },
              ...STATUS_OPTIONS.map((st) => ({ value: st, label: st })),
            ]}
            onChange={(val) => onFilterChange('status', val)}
          />
        </div>

        {/* 5. Date Filter (Single Date by default + From–To dropdown/toggle) */}
        <div className="relative block">
          <div className="flex items-center justify-between mb-1.5 gap-1">
            <label className="block text-xs font-medium text-slate-600 truncate">
              Date Filter
            </label>
            <div className="flex items-center gap-2 shrink-0">
              {(filters.dateFrom || filters.dateTo) && (
                <button
                  type="button"
                  onClick={() => {
                    onFilterChange('dateFrom', '');
                    onFilterChange('dateTo', '');
                  }}
                  className="text-[11px] text-blue-600 hover:underline cursor-pointer"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsRangeMode((prev) => !prev)}
                className={`text-[11px] font-semibold px-1.5 py-0.5 rounded-md border transition-colors cursor-pointer ${
                  isRangeMode
                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                }`}
                title="Switch between single date and From–To range"
              >
                {isRangeMode ? 'Single' : 'From–To ▾'}
              </button>
            </div>
          </div>

          {!isRangeMode ? (
            <div className="relative">
              <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="date"
                value={filters.dateFrom || filters.dateTo || ''}
                onChange={(e) => {
                  const val = e.target.value;
                  onFilterChange('dateFrom', val);
                  onFilterChange('dateTo', val);
                }}
                className="w-full pl-9 pr-3 py-1.5 sm:py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl sm:rounded-lg text-slate-800 focus:outline-hidden focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all cursor-pointer"
              />
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-semibold text-slate-500 w-8 shrink-0">From</span>
                <input
                  type="date"
                  value={filters.dateFrom}
                  max={filters.dateTo || undefined}
                  onChange={(e) => onFilterChange('dateFrom', e.target.value)}
                  className="w-full min-w-0 px-2 py-1 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-hidden focus:bg-white focus:border-blue-500 cursor-pointer"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-semibold text-slate-500 w-8 shrink-0">To</span>
                <input
                  type="date"
                  value={filters.dateTo}
                  min={filters.dateFrom || undefined}
                  onChange={(e) => onFilterChange('dateTo', e.target.value)}
                  className="w-full min-w-0 px-2 py-1 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-hidden focus:bg-white focus:border-blue-500 cursor-pointer"
                />
              </div>
            </div>
          )}

          {/* Quick Date Presets inside Date Filter */}
          {todayStr && yesterdayStr && (
            <div className="grid grid-cols-3 gap-1 mt-1.5">
              <button
                type="button"
                onClick={() => {
                  setIsRangeMode(false);
                  onFilterChange('dateFrom', todayStr);
                  onFilterChange('dateTo', todayStr);
                }}
                className={`py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  filters.dateFrom === todayStr && filters.dateTo === todayStr
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsRangeMode(false);
                  onFilterChange('dateFrom', yesterdayStr);
                  onFilterChange('dateTo', yesterdayStr);
                }}
                className={`py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  filters.dateFrom === yesterdayStr && filters.dateTo === yesterdayStr
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Yesterday
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsRangeMode(false);
                  onFilterChange('dateFrom', '');
                  onFilterChange('dateTo', '');
                }}
                className={`py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  !filters.dateFrom && !filters.dateTo
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                All
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

