'use client';

import React from 'react';
import { ShoppingBag, Utensils, Receipt, StickyNote, Wallet, X } from 'lucide-react';

interface QuickActionSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onAddBazar: () => void;
  onRecordMeal: () => void;
  onAddDeposit: () => void;
  onAddBill: () => void;
  onAddNote: () => void;
}

export default function QuickActionSheet({
  isOpen,
  onClose,
  onAddBazar,
  onRecordMeal,
  onAddDeposit,
  onAddBill,
  onAddNote,
}: QuickActionSheetProps) {
  React.useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const actions = [
    {
      title: 'বাজার খরচ যোগ (Bazar Expense)',
      subtitle: 'আজকের বাজার খরচ ও ভাউচার মেমো লিখুন',
      icon: ShoppingBag,
      color: 'bg-indigo-50 text-indigo-600 border-indigo-200',
      action: onAddBazar,
    },
    {
      title: 'আজকের মিল এন্ট্রি (Daily Meal)',
      subtitle: 'রুমমেটদের আজকের মিল কাউন্ট লিখুন',
      icon: Utensils,
      color: 'bg-emerald-50 text-emerald-600 border-emerald-200',
      action: onRecordMeal,
    },
    {
      title: 'মিল ডিপোজিট ও ব্যালেন্স (Meal Deposit)',
      subtitle: 'সদস্যদের মিল জমা টাকা ও ব্যালেন্স দেখুন',
      icon: Wallet,
      color: 'bg-sky-50 text-sky-600 border-sky-200',
      action: onAddDeposit,
    },
    {
      title: 'নতুন ইউটিলিটি বিল (Add Bill)',
      subtitle: 'বিদ্যুৎ, গ্যাস, ইন্টারনেট বা বাড়িভাড়া',
      icon: Receipt,
      color: 'bg-amber-50 text-amber-600 border-amber-200',
      action: onAddBill,
    },
    {
      title: 'জরুরি নোট / কন্টাক্ট (Important Note)',
      subtitle: 'মালিক, বুয়া, ইলেকট্রিশিয়ান নম্বর',
      icon: StickyNote,
      color: 'bg-slate-100 text-slate-700 border-slate-300',
      action: onAddNote,
    },
  ];

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-xs transition-opacity animate-in fade-in"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-action-title"
        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl border border-slate-200/90 space-y-4 max-h-[85vh] overflow-y-auto animate-in slide-in-from-bottom duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
          <div>
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md">
              দ্রুত অ্যাকশন
            </span>
            <h3 id="quick-action-title" className="text-base font-bold text-slate-900 mt-0.5">
              কী যুক্ত করতে চান?
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick action menu"
            className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-2">
          {actions.map((item, idx) => {
            const Icon = item.icon;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  onClose();
                  item.action();
                }}
                className="w-full flex items-center gap-3.5 p-3 rounded-2xl border border-slate-200/80 hover:border-indigo-300 hover:bg-indigo-50/30 active:bg-indigo-100/50 transition-all text-left cursor-pointer group focus-visible:ring-2 focus-visible:ring-indigo-600"
              >
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center border shrink-0 transition-transform group-hover:scale-105 ${item.color}`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-indigo-600 transition-colors">
                    {item.title}
                  </div>
                  <div className="text-[11px] text-slate-500">{item.subtitle}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
