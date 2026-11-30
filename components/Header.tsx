'use client';

import React, { useSyncExternalStore } from 'react';
import { Plus, Calendar } from 'lucide-react';

interface HeaderProps {
  onAddClick: () => void;
}

const emptySubscribe = () => () => {};

function getClientDate() {
  return new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function getServerDate() {
  return 'Thursday, Nov 19, 2026';
}

export default function Header({ onAddClick }: HeaderProps) {
  // Hydration-safe client date using React standard useSyncExternalStore
  const currentDate = useSyncExternalStore(emptySubscribe, getClientDate, getServerDate);

  return (
    <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-2xs">
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between py-3 sm:py-4 gap-2.5">
          {/* Left: Logo, Title & Date */}
          <div className="min-w-0 flex items-center gap-2.5 sm:gap-3">
            <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold text-sm shadow-xs shadow-blue-500/25 shrink-0">
              <span className="tracking-tight">AM</span>
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-xl lg:text-2xl font-bold tracking-tight text-slate-900 truncate">
                Attendance Management
              </h1>
              <div className="flex items-center gap-1.5 mt-0.5 text-[11px] sm:text-xs text-slate-500">
                <Calendar className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">{currentDate}</span>
              </div>
            </div>
          </div>

          {/* Right: Add Button */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onAddClick}
              className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 active:scale-95 rounded-xl sm:rounded-lg transition-all shadow-xs shadow-blue-600/20 whitespace-nowrap focus:outline-hidden focus:ring-2 focus:ring-blue-500 focus:ring-offset-1 cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span className="sm:hidden">Add</span>
              <span className="hidden sm:inline">Add Attendance</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
