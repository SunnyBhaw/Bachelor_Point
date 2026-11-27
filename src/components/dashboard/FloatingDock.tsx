'use client';

import { CreditCard, Utensils, Receipt, Users, Plus } from 'lucide-react';
import { TabType } from './types';

interface FloatingDockProps {
  activeTab: TabType;
  totalDuesPending: number;
  onTabChange: (tab: TabType) => void;
  onQuickAction: () => void;
}

export default function FloatingDock({
  activeTab,
  totalDuesPending,
  onTabChange,
  onQuickAction,
}: FloatingDockProps) {
  return (
    <div className="sm:hidden fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] left-3 right-3 z-40">
      <nav
        aria-label="Mobile Navigation Dock"
        className="h-16 bg-white/95 backdrop-blur-md rounded-2xl border border-slate-200/90 shadow-xl shadow-slate-900/10 px-3 flex items-center justify-between"
      >
        {/* Tab 1: Meals */}
        <button
          type="button"
          onClick={() => onTabChange('meals')}
          aria-current={activeTab === 'meals' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center flex-1 py-1 relative touch-manipulation cursor-pointer transition-colors ${
            activeTab === 'meals' ? 'text-indigo-600 font-bold' : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Utensils className="w-4 h-4 shrink-0" />
          <span className="text-[10px] mt-0.5 tracking-tight font-medium">মিল</span>
        </button>

        {/* Tab 2: Dues */}
        <button
          type="button"
          onClick={() => onTabChange('dues')}
          aria-current={activeTab === 'dues' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center flex-1 py-1 relative touch-manipulation cursor-pointer transition-colors ${
            activeTab === 'dues' ? 'text-indigo-600 font-bold' : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <div className="relative">
            <CreditCard className="w-4 h-4 shrink-0" />
            {totalDuesPending > 0 && (
              <span
                aria-hidden="true"
                className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white"
              />
            )}
          </div>
          <span className="text-[10px] mt-0.5 tracking-tight font-medium">ভাড়া</span>
          {totalDuesPending > 0 && (
            <span className="sr-only">বকেয়া রয়েছে</span>
          )}
        </button>

        {/* Center Elevated Action FAB (+) */}
        <div className="flex-1 flex justify-center -translate-y-4">
          <button
            type="button"
            onClick={onQuickAction}
            aria-label="Quick Action Menu"
            className="w-12 h-12 rounded-full bg-gradient-to-tr from-indigo-700 via-indigo-600 to-indigo-500 hover:brightness-110 active:scale-95 text-white shadow-xl shadow-indigo-600/40 border-2 border-white flex items-center justify-center transition-all cursor-pointer touch-manipulation"
          >
            <Plus className="w-6 h-6 stroke-[2.5]" />
          </button>
        </div>

        {/* Tab 3: Bills */}
        <button
          type="button"
          onClick={() => onTabChange('utilities')}
          aria-current={activeTab === 'utilities' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center flex-1 py-1 relative touch-manipulation cursor-pointer transition-colors ${
            activeTab === 'utilities' ? 'text-indigo-600 font-bold' : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Receipt className="w-4 h-4 shrink-0" />
          <span className="text-[10px] mt-0.5 tracking-tight font-medium">বিল</span>
        </button>

        {/* Tab 4: Members */}
        <button
          type="button"
          onClick={() => onTabChange('members')}
          aria-current={activeTab === 'members' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center flex-1 py-1 relative touch-manipulation cursor-pointer transition-colors ${
            activeTab === 'members' ? 'text-indigo-600 font-bold' : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Users className="w-4 h-4 shrink-0" />
          <span className="text-[10px] mt-0.5 tracking-tight font-medium">সদস্য</span>
        </button>
      </nav>
    </div>
  );
}
