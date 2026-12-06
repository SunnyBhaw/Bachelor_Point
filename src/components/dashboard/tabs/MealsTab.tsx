'use client';

/* eslint-disable react-hooks/set-state-in-effect */
import React, { useState, useMemo, useTransition } from 'react';
import {
  UtensilsCrossed,
  ShoppingBag,
  Calendar,
  Plus,
  Trash2,
  Edit2,
  ChevronLeft,
  ChevronRight,
  Wallet,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  BillingCycle,
  DailyMeal,
  DailyBazar,
  MemberBilling,
} from '../types';
import {
  computeMessMealReport,
  computePeriodSpanDays,
  getDaysInDateRange,
  parseLocalNoonDate,
} from '@/lib/mealCalculations';
import {
  recordDailyMeal,
  addDailyBazar,
  updateDailyBazar,
  deleteDailyBazar,
  updateMemberMealDeposit,
  setMealManager,
  changeMealManagerPin,
} from '@/app/actions';
import {
  buildWhatsAppMealSummaryMessage,
  formatWhatsAppNumber,
  isValidWhatsAppNumber,
  WhatsAppIcon,
} from '@/lib/whatsapp';

interface MealsTabProps {
  currentCycle: BillingCycle;
  isAdmin: boolean;
  isMealManager?: boolean;
  onOpenPinModal: () => void;
  onUpdateMealPeriod?: (mealStartDate: string, mealEndDate: string) => Promise<void>;
  onShowToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  activeSubView?: 'daily' | 'balances' | 'matrix';
  onSubViewChange?: (view: 'daily' | 'balances' | 'matrix') => void;
}

const BAZAR_PRESETS = [
  'শাকসবজি ও তরকারি',
  'মাছ ও মাংস',
  'ডিম ও দুধ',
  'চাল ও ডাল',
  'সয়াবিন তেল ও মসলা',
  'গ্যাস সিলিন্ডার',
  'সকালের নাস্তা',
];

function addDaysIso(startIso: string, addDays: number): string {
  const base = parseLocalNoonDate(startIso);
  if (!base) return startIso;
  base.setDate(base.getDate() + addDays);
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  return `${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(base.getDate())}`;
}

export default function MealsTab({
  currentCycle,
  isAdmin,
  isMealManager = false,
  onOpenPinModal,
  onUpdateMealPeriod,
  onShowToast,
  activeSubView,
  onSubViewChange,
}: MealsTabProps) {
  const [isPending, startTransition] = useTransition();

  // Dual-role check: Admin OR designated Meal Manager has edit privileges (strictly read-only on closed cycles)
  const canEdit = (isAdmin || isMealManager) && !currentCycle.isClosed;

  // Sub-view mode: 'daily' (Daily Log), 'balances' (Member Balances), 'matrix' (Excel Grid)
  const [internalSubView, setInternalSubView] = useState<'daily' | 'balances' | 'matrix'>('daily');
  const subView = activeSubView ?? internalSubView;
  const setSubView = (view: 'daily' | 'balances' | 'matrix') => {
    setInternalSubView(view);
    onSubViewChange?.(view);
  };

  // Days in cycle (supports arbitrary 1.5-month / custom start-to-end ranges)
  const daysInMonth = useMemo(
    () =>
      getDaysInDateRange(
        currentCycle.mealStartDate,
        currentCycle.mealEndDate,
        currentCycle.year,
        currentCycle.month
      ),
    [currentCycle.mealStartDate, currentCycle.mealEndDate, currentCycle.year, currentCycle.month]
  );

  // Selected date for Daily view (default: today if in month, else day 1)
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const today = new Date();
    const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
    const todayStr = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
    return daysInMonth.includes(todayStr) ? todayStr : daysInMonth[0] || '';
  });

  const carouselContainerRef = React.useRef<HTMLDivElement>(null);

  // Auto-scroll carousel to center on selected date
  React.useEffect(() => {
    if (carouselContainerRef.current) {
      const selectedEl = carouselContainerRef.current.querySelector(
        '[data-selected="true"]'
      ) as HTMLElement | null;
      if (selectedEl) {
        selectedEl.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
          inline: 'center',
        });
      }
    }
  }, [selectedDate]);

  // Local state for optimistic updates
  const [dailyMeals, setDailyMeals] = useState<DailyMeal[]>(currentCycle.dailyMeals ?? []);
  const [dailyBazars, setDailyBazars] = useState<DailyBazar[]>(currentCycle.dailyBazars ?? []);
  const [memberBillings, setMemberBillings] = useState<MemberBilling[]>(currentCycle.memberBillings);

  // Synchronize when currentCycle updates
  React.useEffect(() => {
    setDailyMeals(currentCycle.dailyMeals ?? []);
    setDailyBazars(currentCycle.dailyBazars ?? []);
    setMemberBillings(currentCycle.memberBillings);
  }, [currentCycle]);

  // Compute live meal report (re-evaluates on any meal, bazaar, or deposit change)
  const report = useMemo(
    () => computeMessMealReport(memberBillings, dailyMeals, dailyBazars),
    [memberBillings, dailyMeals, dailyBazars]
  );

  // Bazar Modal / Form state
  const [bazarModalOpen, setBazarModalOpen] = useState(false);
  const [editingBazarId, setEditingBazarId] = useState<string | null>(null);
  const [bazarAmount, setBazarAmount] = useState('');
  const [bazarDesc, setBazarDesc] = useState('');
  const [bazarShopperId, setBazarShopperId] = useState('');
  const [bazarDate, setBazarDate] = useState(selectedDate);

  // Deposit Edit modal/prompt state
  const [editingDepositMbId, setEditingDepositMbId] = useState<string | null>(null);
  const [depositAmountInput, setDepositAmountInput] = useState('');

  // Synchronize selectedDate if it falls outside the active cycle days
  React.useEffect(() => {
    if (daysInMonth.length > 0 && !daysInMonth.includes(selectedDate)) {
      const today = new Date();
      const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
      const todayStr = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
      setSelectedDate(daysInMonth.includes(todayStr) ? todayStr : daysInMonth[0]);
    }
  }, [daysInMonth, selectedDate]);

  // Assign Meal Manager state (Admin only)
  const [managerModalOpen, setManagerModalOpen] = useState(false);
  const [selectedManagerId, setSelectedManagerId] = useState<string>(
    currentCycle.mealManagerId || ''
  );
  const [managerPinInput, setManagerPinInput] = useState('');

  // Edit Meal Period / Date Range state (Meal Manager or Admin)
  const [periodModalOpen, setPeriodModalOpen] = useState(false);
  const [periodStartInput, setPeriodStartInput] = useState(
    currentCycle.mealStartDate || daysInMonth[0] || ''
  );
  const [periodEndInput, setPeriodEndInput] = useState(
    currentCycle.mealEndDate || daysInMonth[daysInMonth.length - 1] || ''
  );
  const [isSavingPeriod, setIsSavingPeriod] = useState(false);

  React.useEffect(() => {
    if (!periodModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPeriodModalOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [periodModalOpen]);

  const handleOpenEditPeriod = () => {
    if (!canEdit) {
      if (currentCycle.isClosed) {
        onShowToast('সংরক্ষিত সাইকেলে তারিখ পরিবর্তন করা সম্ভব নয় 🔒', 'info');
        return;
      }
      onShowToast('তারিখ পরিবর্তন করতে মিল ম্যানেজার বা অ্যাডমিন আনলক করুন 🔒', 'info');
      onOpenPinModal();
      return;
    }
    setPeriodStartInput(currentCycle.mealStartDate || daysInMonth[0] || '');
    setPeriodEndInput(currentCycle.mealEndDate || daysInMonth[daysInMonth.length - 1] || '');
    setPeriodModalOpen(true);
  };

  const handleApplyFullMonthPreset = () => {
    const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
    const lastDay = new Date(currentCycle.year, currentCycle.month, 0).getDate();
    setPeriodStartInput(`${currentCycle.year}-${pad(currentCycle.month)}-01`);
    setPeriodEndInput(`${currentCycle.year}-${pad(currentCycle.month)}-${pad(lastDay)}`);
  };

  const handleSaveMealPeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    const span = computePeriodSpanDays(periodStartInput, periodEndInput);
    if (span === null || span < 1) {
      onShowToast('শেষের তারিখ অবশ্যই শুরুর তারিখের সমান বা পর হতে হবে', 'error');
      return;
    }
    if (span > 90) {
      onShowToast('একটি মিল খাতা পর্ব সর্বোচ্চ ৯০ দিনের হতে পারবে', 'error');
      return;
    }
    if (!onUpdateMealPeriod) return;

    setIsSavingPeriod(true);
    try {
      await onUpdateMealPeriod(periodStartInput, periodEndInput);
      setPeriodModalOpen(false);
    } catch {
      // Parent handler displays error toast
    } finally {
      setIsSavingPeriod(false);
    }
  };

  React.useEffect(() => {
    setSelectedManagerId(currentCycle.mealManagerId || '');
  }, [currentCycle.mealManagerId]);

  const handleOpenAssignManager = () => {
    if (!isAdmin) {
      onShowToast('মিল ম্যানেজার নির্ধারণ করতে অ্যাডমিন মোড আনলক করুন 🔒', 'info');
      onOpenPinModal();
      return;
    }
    setSelectedManagerId(currentCycle.mealManagerId || '');
    setManagerPinInput('');
    setManagerModalOpen(true);
  };

  const handleSaveMealManager = () => {
    if (!isAdmin) {
      onShowToast('মিল ম্যানেজার নির্ধারণ করতে অ্যাডমিন মোড আনলক করুন 🔒', 'info');
      onOpenPinModal();
      return;
    }

    startTransition(async () => {
      try {
        await setMealManager(currentCycle.id, selectedManagerId ? selectedManagerId : null);
        if (managerPinInput.trim()) {
          if (managerPinInput.trim().length < 4) {
            onShowToast('মিল ম্যানেজার পিন কমপক্ষে ৪ সংখ্যার হতে হবে', 'error');
            return;
          }
          await changeMealManagerPin(managerPinInput.trim());
        }

        const name = memberBillings.find((m) => m.memberId === selectedManagerId)?.member.name;
        onShowToast(
          selectedManagerId
            ? `${name || 'সদস্য'}-কে মিল ম্যানেজার হিসেবে নিযুক্ত করা হয়েছে! 🧑‍🍳`
            : 'মিল ম্যানেজার রিসেট করা হয়েছে',
          'success'
        );
        setManagerModalOpen(false);
      } catch (err: unknown) {
        onShowToast(err instanceof Error ? err.message : 'ম্যানেজার সেভ করতে ব্যর্থ', 'error');
      }
    });
  };

  // ------------------------------------------------------------------
  // Handlers: Daily Meals
  // ------------------------------------------------------------------

  const handleSetMealCount = (memberId: string, count: number) => {
    if (!canEdit) {
      if (currentCycle.isClosed) {
        onShowToast('সংরক্ষিত সাইকেলে মিল পরিবর্তন করা সম্ভব নয় 🔒', 'info');
        return;
      }
      onShowToast('মিল পরিবর্তন করতে মিল ম্যানেজার বা অ্যাডমিন আনলক করুন 🔒', 'info');
      onOpenPinModal();
      return;
    }

    setDailyMeals((prev) => {
      const existingIndex = prev.findIndex(
        (m) => m.memberId === memberId && m.date === selectedDate
      );
      if (existingIndex >= 0) {
        return prev.map((m, idx) =>
          idx === existingIndex ? { ...m, mealCount: count } : m
        );
      }
      return [
        ...prev,
        {
          id: `temp_${Date.now()}_${memberId}`,
          billingCycleId: currentCycle.id,
          memberId,
          date: selectedDate,
          mealCount: count,
        },
      ];
    });

    startTransition(async () => {
      try {
        await recordDailyMeal(currentCycle.id, memberId, selectedDate, count);
        onShowToast(`মিল আপডেট হয়েছে (${count} মিল)`, 'success');
      } catch (err: unknown) {
        setDailyMeals(currentCycle.dailyMeals ?? []);
        onShowToast(err instanceof Error ? err.message : 'মিল সেভ করতে ব্যর্থ', 'error');
      }
    });
  };

  // ------------------------------------------------------------------
  // Handlers: Daily Bazar
  // ------------------------------------------------------------------

  const handleOpenAddBazar = () => {
    if (!canEdit) {
      if (currentCycle.isClosed) {
        onShowToast('সংরক্ষিত সাইকেলে বাজার খরচ যোগ করা যাবে না 🔒', 'info');
        return;
      }
      onShowToast('বাজার খরচ যোগ করতে মিল ম্যানেজার বা অ্যাডমিন আনলক করুন 🔒', 'info');
      onOpenPinModal();
      return;
    }
    setEditingBazarId(null);
    setBazarAmount('');
    setBazarDesc('');
    setBazarShopperId('');
    setBazarDate(selectedDate);
    setBazarModalOpen(true);
  };

  const handleOpenEditBazar = (bazar: DailyBazar) => {
    if (!canEdit) {
      if (currentCycle.isClosed) {
        onShowToast('সংরক্ষিত সাইকেলে বাজার খরচ পরিবর্তন করা যাবে না 🔒', 'info');
        return;
      }
      onShowToast('বাজার খরচ পরিবর্তন করতে মিল ম্যানেজার বা অ্যাডমিন আনলক করুন 🔒', 'info');
      onOpenPinModal();
      return;
    }
    setEditingBazarId(bazar.id);
    setBazarAmount(bazar.amount.toString());
    setBazarDesc(bazar.description ?? '');
    setBazarShopperId(bazar.shopperMemberId ?? '');
    setBazarDate(bazar.date);
    setBazarModalOpen(true);
  };

  const handleSaveBazar = () => {
    const amountNum = parseFloat(bazarAmount);
    if (isNaN(amountNum) || amountNum <= 0) {
      onShowToast('সঠিক বাজার টাকার পরিমাণ লিখুন', 'error');
      return;
    }
    if (!bazarDate) {
      onShowToast('তারিখ নির্বাচন করুন', 'error');
      return;
    }

    const shopperMember = memberBillings.find((mb) => mb.member.id === bazarShopperId)?.member;
    const shopperName = shopperMember?.name || undefined;

    const previousBazars = dailyBazars;

    if (editingBazarId) {
      // Edit
      setDailyBazars((prev) =>
        prev.map((b) =>
          b.id === editingBazarId
            ? {
                ...b,
                amount: amountNum,
                description: bazarDesc,
                date: bazarDate,
                shopperMemberId: bazarShopperId || null,
                shopperName: shopperName || null,
              }
            : b
        )
      );

      startTransition(async () => {
        try {
          await updateDailyBazar(editingBazarId, {
            amount: amountNum,
            description: bazarDesc,
            shopperMemberId: bazarShopperId || undefined,
            shopperName,
          });
          onShowToast('বাজার খরচ আপডেট হয়েছে', 'success');
          setBazarModalOpen(false);
        } catch (err: unknown) {
          setDailyBazars(previousBazars);
          onShowToast(err instanceof Error ? err.message : 'আপডেট ব্যর্থ হয়েছে', 'error');
        }
      });
    } else {
      // Add
      const tempId = `temp_bazar_${Date.now()}`;
      const newBazar: DailyBazar = {
        id: tempId,
        billingCycleId: currentCycle.id,
        date: bazarDate,
        amount: amountNum,
        description: bazarDesc,
        shopperMemberId: bazarShopperId || null,
        shopperName: shopperName || null,
      };

      setDailyBazars((prev) => [...prev, newBazar]);

      startTransition(async () => {
        try {
          const created = await addDailyBazar(currentCycle.id, {
            date: bazarDate,
            amount: amountNum,
            description: bazarDesc,
            shopperMemberId: bazarShopperId || undefined,
            shopperName,
          });
          setDailyBazars((prev) =>
            prev.map((b) => (b.id === tempId ? (created as DailyBazar) : b))
          );
          onShowToast('বাজার খরচ যোগ করা হয়েছে', 'success');
          setBazarModalOpen(false);
        } catch (err: unknown) {
          setDailyBazars(previousBazars);
          onShowToast(err instanceof Error ? err.message : 'বাজার সেভ করতে ব্যর্থ', 'error');
        }
      });
    }
  };

  const handleDeleteBazar = (bazarId: string) => {
    if (!canEdit) {
      if (currentCycle.isClosed) {
        onShowToast('সংরক্ষিত সাইকেলে বাজার খরচ মুছে ফেলা যাবে না 🔒', 'info');
        return;
      }
      onShowToast('বাজার খরচ মুছতে মিল ম্যানেজার বা অ্যাডমিন আনলক করুন 🔒', 'info');
      onOpenPinModal();
      return;
    }

    if (!confirm('আপনি কি এই বাজার খরচ মুছে ফেলতে চান?')) return;

    const previousBazars = dailyBazars;
    setDailyBazars((prev) => prev.filter((b) => b.id !== bazarId));

    startTransition(async () => {
      try {
        await deleteDailyBazar(bazarId);
        onShowToast('বাজার খরচ মুছে ফেলা হয়েছে', 'success');
      } catch (err: unknown) {
        setDailyBazars(previousBazars);
        onShowToast(err instanceof Error ? err.message : 'মুছতে ব্যর্থ হয়েছে', 'error');
      }
    });
  };

  // ------------------------------------------------------------------
  // Handlers: Member Meal Deposit (বাজার জমা)
  // ------------------------------------------------------------------

  const handleOpenEditDeposit = (mb: MemberBilling) => {
    if (!canEdit) {
      if (currentCycle.isClosed) {
        onShowToast('সংরক্ষিত সাইকেলে জমা পরিবর্তন করা সম্ভব নয় 🔒', 'info');
        return;
      }
      onShowToast('জমা পরিবর্তন করতে মিল ম্যানেজার বা অ্যাডমিন আনলক করুন 🔒', 'info');
      onOpenPinModal();
      return;
    }
    setEditingDepositMbId(mb.id);
    setDepositAmountInput(mb.mealDeposit?.toString() ?? '0');
  };

  const handleSaveDeposit = () => {
    if (!editingDepositMbId) return;
    const amountNum = parseFloat(depositAmountInput);
    if (isNaN(amountNum) || amountNum < 0) {
      onShowToast('সঠিক জমার পরিমাণ লিখুন', 'error');
      return;
    }

    const previousBillings = memberBillings;
    setMemberBillings((prev) =>
      prev.map((mb) =>
        mb.id === editingDepositMbId ? { ...mb, mealDeposit: amountNum } : mb
      )
    );

    startTransition(async () => {
      try {
        await updateMemberMealDeposit(editingDepositMbId, amountNum);
        onShowToast('মিল ডিপোজিট আপডেট হয়েছে', 'success');
        setEditingDepositMbId(null);
      } catch (err: unknown) {
        setMemberBillings(previousBillings);
        onShowToast(err instanceof Error ? err.message : 'জমা সেভ করতে ব্যর্থ', 'error');
      }
    });
  };

  // ------------------------------------------------------------------
  // Handlers: WhatsApp Individual Meal Breakdown
  // ------------------------------------------------------------------

  const handleSendWhatsAppMealSummary = (mbSummary: (typeof report.memberSummaries)[0]) => {
    if (!isValidWhatsAppNumber(mbSummary.memberPhone)) {
      onShowToast(`হোয়াটসঅ্যাপ পাঠানো সম্ভব নয়: ${mbSummary.memberName}-এর ফোন নম্বর সঠিক নয়`, 'error');
      return;
    }

    const phone = formatWhatsAppNumber(mbSummary.memberPhone);
    const msg = buildWhatsAppMealSummaryMessage({
      memberName: mbSummary.memberName,
      cycleName: currentCycle.name,
      totalMeals: mbSummary.totalMeals,
      millRate: report.millRate,
      mealCost: mbSummary.mealCost,
      mealDeposit: mbSummary.mealDeposit,
      mealBalance: mbSummary.mealBalance,
    });

    if (typeof window !== 'undefined' && navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(msg).catch(() => {});
    }

    const url = `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    onShowToast(`${mbSummary.memberName}-কে মিল হিসাব হোয়াটসঅ্যাপে পাঠানো হচ্ছে 💬`, 'success');
  };

  // Selected Day Details
  const selectedDayBazars = report.dailyBazarByDate.get(selectedDate) ?? [];
  const selectedDayMealsMap = report.dailyMealsByDateAndMember.get(selectedDate) ?? new Map<string, number>();
  const selectedDayTotalMeals = report.totalDailyMealsByDate.get(selectedDate) ?? 0;
  const selectedDayTotalBazar = report.totalDailyBazarByDate.get(selectedDate) ?? 0;
  const selectedDayDMC = selectedDayTotalMeals > 0 ? selectedDayTotalBazar / selectedDayTotalMeals : 0;

  // Selected day index in daysInMonth
  const selectedDayIndex = daysInMonth.indexOf(selectedDate);

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* 0. Meal Period & Manager Info Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 bg-white rounded-2xl border border-slate-200/90 p-3 sm:px-4 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-bold text-slate-700 flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-indigo-600" />
            মিল খাতা পর্ব:
          </span>
          {canEdit ? (
            <button
              type="button"
              onClick={handleOpenEditPeriod}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold border border-indigo-200 transition-colors cursor-pointer"
              title="মিল খাতা পর্বের তারিখ পরিবর্তন করুন"
            >
              <span>
                {currentCycle.mealStartDate ? currentCycle.mealStartDate : daysInMonth[0]} হতে{' '}
                {currentCycle.mealEndDate ? currentCycle.mealEndDate : daysInMonth[daysInMonth.length - 1]} ({daysInMonth.length} দিন)
              </span>
              <Edit2 className="w-3 h-3 text-indigo-600" />
            </button>
          ) : (
            <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-bold border border-indigo-200">
              {currentCycle.mealStartDate ? currentCycle.mealStartDate : daysInMonth[0]} হতে{' '}
              {currentCycle.mealEndDate ? currentCycle.mealEndDate : daysInMonth[daysInMonth.length - 1]} ({daysInMonth.length} দিন)
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-500 font-medium">মিল ম্যানেজার:</span>
          {isAdmin ? (
            <button
              type="button"
              onClick={handleOpenAssignManager}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold border border-amber-200 transition-colors cursor-pointer"
              title="মিল ম্যানেজার পরিবর্তন বা নিযুক্ত করুন"
            >
              <span>{currentCycle.mealManagerName || 'নির্ধারিত নেই'}</span>
              <Edit2 className="w-3 h-3 text-amber-700" />
            </button>
          ) : (
            <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 font-bold border border-amber-200">
              {currentCycle.mealManagerName || 'নির্ধারিত নেই'}
            </span>
          )}
        </div>
      </div>

      {/* 1. Header Metrics (Matching Excel Totals) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Card 1: Mill Rate */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs relative overflow-hidden group">
          <div className="flex items-center justify-between pb-1">
            <span className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
              <UtensilsCrossed className="w-3.5 h-3.5 text-indigo-600" />
              মিল রেট (Mill Rate)
            </span>
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              ৳{report.millRate > 0 ? report.millRate.toFixed(2) : '0.00'}
            </span>
            <span className="text-[11px] font-semibold text-slate-500">/ মিল</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1 truncate">
            ৳{Math.round(report.totalBazar)} খরচ ÷ {report.totalMeals} মিল
          </p>
        </div>

        {/* Card 2: Total Bazar */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs relative overflow-hidden group">
          <div className="flex items-center justify-between pb-1">
            <span className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
              <ShoppingBag className="w-3.5 h-3.5 text-amber-600" />
              মোট বাজার খরচ
            </span>
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              ৳{Math.round(report.totalBazar)}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1 truncate">
            {dailyBazars.length} টি বাজার এন্ট্রি
          </p>
        </div>

        {/* Card 3: In-Hand Cash */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs relative overflow-hidden group">
          <div className="flex items-center justify-between pb-1">
            <span className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
              <Wallet className="w-3.5 h-3.5 text-emerald-600" />
              হাতে ক্যাশ জমা (Inhand)
            </span>
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span
              className={`text-2xl sm:text-3xl font-black tracking-tight ${
                report.inhandCash >= 0 ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              ৳{Math.round(report.inhandCash)}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1 truncate">
            জমা ৳{Math.round(report.totalDeposits)} − খরচ ৳{Math.round(report.totalBazar)}
          </p>
        </div>

        {/* Card 4: Total Mill */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs relative overflow-hidden group">
          <div className="flex items-center justify-between pb-1">
            <span className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-sky-600" />
              মোট মেস মিল
            </span>
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              {report.totalMeals}
            </span>
            <span className="text-[11px] font-semibold text-slate-500">টি</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1 truncate">
            {memberBillings.length} জন রুমমেটের খাওয়া মিল
          </p>
        </div>
      </div>

      {/* 2. Sub-View Switcher Pills */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200/80 shadow-2xs gap-1">
          <button
            type="button"
            onClick={() => setSubView('daily')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              subView === 'daily'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            দৈনিক রেজিস্টার
          </button>

          <button
            type="button"
            onClick={() => setSubView('balances')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              subView === 'balances'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Wallet className="w-3.5 h-3.5" />
            সদস্যদের হিসাব
          </button>

          <button
            type="button"
            onClick={() => setSubView('matrix')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              subView === 'matrix'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            এক্সেল শিট
          </button>
        </div>

        {/* Quick Add Bazar button */}
        <button
          type="button"
          onClick={handleOpenAddBazar}
          className="flex items-center gap-1.5 px-3 py-2 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span className="hidden sm:inline">বাজার খরচ যোগ করুন</span>
          <span className="sm:hidden">বাজার</span>
        </button>
      </div>

      {/* ============================================================== */}
      {/* SUB-VIEW 1: DAILY REGISTER (Daily Meals & Daily Bazar)         */}
      {/* ============================================================== */}
      {subView === 'daily' && (
        <div className="space-y-5">
          {/* Day Navigation Carousel */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-3 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2 px-1">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                তারিখ নির্বাচন করুন
              </span>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={selectedDayIndex <= 0}
                  onClick={() => {
                    if (selectedDayIndex > 0) setSelectedDate(daysInMonth[selectedDayIndex - 1]);
                  }}
                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  aria-label="Previous day"
                >
                  <ChevronLeft className="w-3.5 h-3.5 text-slate-600" />
                </button>
                <button
                  type="button"
                  disabled={selectedDayIndex >= daysInMonth.length - 1}
                  onClick={() => {
                    if (selectedDayIndex < daysInMonth.length - 1) {
                      setSelectedDate(daysInMonth[selectedDayIndex + 1]);
                    }
                  }}
                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  aria-label="Next day"
                >
                  <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
                </button>
              </div>
            </div>

            {/* Horizontal Day Carousel */}
            <div
              ref={carouselContainerRef}
              className="flex gap-1.5 overflow-x-auto pb-1.5 pt-0.5 no-scrollbar"
            >
              {daysInMonth.map((dayStr) => {
                const dayNum = parseInt(dayStr.split('-')[2], 10);
                const isSelected = dayStr === selectedDate;
                const dayBazarTotal = report.totalDailyBazarByDate.get(dayStr) ?? 0;
                const dayMealsCount = report.totalDailyMealsByDate.get(dayStr) ?? 0;

                return (
                  <button
                    key={dayStr}
                    type="button"
                    data-selected={isSelected ? 'true' : 'false'}
                    onClick={() => setSelectedDate(dayStr)}
                    className={`shrink-0 w-12 sm:w-14 py-2 px-1 rounded-xl text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-0.5 relative ${
                      isSelected
                        ? 'bg-indigo-600 text-white font-bold shadow-sm scale-102 ring-2 ring-indigo-300'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200/60'
                    }`}
                  >
                    <span className="text-[10px] uppercase font-bold opacity-75">
                      {new Date(dayStr).toLocaleDateString('en-US', { weekday: 'narrow' })}
                    </span>
                    <span className="text-sm font-black">{dayNum}</span>
                    <span className="text-[8px] font-bold opacity-60 uppercase tracking-tighter">
                      {new Date(dayStr).toLocaleDateString('en-US', { month: 'short' })}
                    </span>

                    {/* Indicator dots: green for bazar, amber for meals */}
                    <div className="flex items-center gap-0.5 mt-0.5">
                      {dayBazarTotal > 0 && (
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isSelected ? 'bg-amber-300' : 'bg-amber-500'
                          }`}
                          title={`বাজার ৳${dayBazarTotal}`}
                        />
                      )}
                      {dayMealsCount > 0 && (
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isSelected ? 'bg-white' : 'bg-indigo-500'
                          }`}
                          title={`${dayMealsCount} মিল`}
                        />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Day Overview Banner (T.D.M & D.M.C) */}
          <div className="bg-gradient-to-r from-slate-900 to-indigo-950 text-white rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-indigo-300 uppercase tracking-wider">
                  {new Date(selectedDate).toLocaleDateString('bn-BD', {
                    weekday: 'long',
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                  })}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-white/10 text-white text-[11px] font-mono">
                  {selectedDate}
                </span>
              </div>
              <h3 className="text-lg font-bold text-white mt-1">
                আজকের মিল ও বাজার সারসংক্ষেপ
              </h3>
            </div>

            <div className="flex items-center gap-4 text-xs font-mono">
              <div className="bg-white/10 px-3 py-2 rounded-xl text-center">
                <span className="text-[10px] text-slate-300 block uppercase font-sans font-bold">
                  T.D.M (মোট মিল)
                </span>
                <span className="text-base font-black text-amber-300">
                  {selectedDayTotalMeals}
                </span>
              </div>
              <div className="bg-white/10 px-3 py-2 rounded-xl text-center">
                <span className="text-[10px] text-slate-300 block uppercase font-sans font-bold">
                  বাজার খরচ
                </span>
                <span className="text-base font-black text-emerald-300">
                  ৳{Math.round(selectedDayTotalBazar)}
                </span>
              </div>
              <div className="bg-white/10 px-3 py-2 rounded-xl text-center">
                <span className="text-[10px] text-slate-300 block uppercase font-sans font-bold">
                  D.M.C (দৈনিক মিল রেট)
                </span>
                <span className="text-base font-black text-white">
                  ৳{selectedDayDMC > 0 ? selectedDayDMC.toFixed(1) : '0'}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Box 1: Roommate Meal Counter for Selected Date */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <UtensilsCrossed className="w-4 h-4 text-indigo-600" />
                  সদস্যদের মিল সংখ্যা ({selectedDate})
                </h4>
                <span className="text-xs font-bold text-slate-500">
                  মোট: {selectedDayTotalMeals} মিল
                </span>
              </div>

              <div className="space-y-2.5">
                {memberBillings.length === 0 ? (
                  <div className="text-center py-6 text-slate-400 text-xs font-medium">
                    কোনো সদস্য নেই। সদস্য ট্যাবে গিয়ে রুমমেট যোগ করুন।
                  </div>
                ) : (
                  memberBillings.map((mb) => {
                  const currentCount = selectedDayMealsMap.get(mb.memberId) ?? 0;

                  return (
                    <div
                      key={mb.memberId}
                      className="flex items-center justify-between p-3 rounded-xl bg-slate-50/80 border border-slate-100 hover:border-slate-200 transition-colors"
                    >
                      <div>
                        <span className="text-xs sm:text-sm font-bold text-slate-900 block">
                          {mb.member.name}
                        </span>
                        <span className="text-[11px] text-slate-400 font-mono">
                          {mb.member.phone}
                        </span>
                      </div>

                      {/* Smooth Meal Input */}
                      {canEdit ? (
                        <div className="flex items-center gap-1.5">
                          {/* 1-Tap Quick Presets for standard meals */}
                          <div className="flex items-center gap-0.5 bg-white p-0.5 rounded-xl border border-slate-200/90 shadow-2xs">
                            {[0, 0.5, 1, 2].map((val) => {
                              const isActive = currentCount === val;
                              return (
                                <button
                                  key={val}
                                  type="button"
                                  onClick={() => handleSetMealCount(mb.memberId, val)}
                                  className={`px-2 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                    isActive
                                      ? 'bg-indigo-600 text-white shadow-2xs'
                                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                                  }`}
                                >
                                  {val === 0 ? '০' : val === 0.5 ? '½' : val}
                                </button>
                              );
                            })}
                          </div>

                          {/* Smooth Stepper with Direct Number Typing for custom counts (3, 5, 8, etc.) */}
                          <div className="flex items-center gap-0.5 bg-white p-0.5 rounded-xl border border-slate-200/90 shadow-2xs">
                            <button
                              type="button"
                              disabled={currentCount <= 0}
                              onClick={() => handleSetMealCount(mb.memberId, Math.max(0, currentCount - 1))}
                              className="w-7 h-7 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 font-bold text-sm flex items-center justify-center transition-colors cursor-pointer"
                              title="১ কমান"
                            >
                              -
                            </button>
                            <input
                              key={`meal-input-${mb.memberId}`}
                              type="number"
                              step="0.5"
                              min="0"
                              max="50"
                              defaultValue={currentCount}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') e.currentTarget.blur();
                                if (e.key === 'Escape') {
                                  e.currentTarget.value = String(currentCount);
                                  e.currentTarget.blur();
                                }
                              }}
                              onBlur={(e) => {
                                const val = parseFloat(e.target.value);
                                if (!isNaN(val) && val >= 0 && val !== currentCount) {
                                  handleSetMealCount(mb.memberId, val);
                                }
                              }}
                              className="w-10 text-center font-bold text-xs text-indigo-700 font-mono py-1 rounded-md bg-slate-50 focus:bg-white focus:ring-1 focus:ring-indigo-500 outline-hidden"
                              title="সরাসরি মিল সংখ্যা টাইপ করুন"
                            />
                            <button
                              type="button"
                              onClick={() => handleSetMealCount(mb.memberId, currentCount + 1)}
                              className="w-7 h-7 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 font-bold text-sm flex items-center justify-center transition-colors cursor-pointer"
                              title="১ বাড়ান"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      ) : (
                        /* Read-Only Clean Badge for Roommates */
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-3 py-1 rounded-xl text-xs font-bold font-mono border ${
                              currentCount > 0
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                : 'bg-slate-100 text-slate-500 border-slate-200'
                            }`}
                          >
                            {currentCount === 0.5 ? '½' : currentCount} মিল
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
              </div>
            </div>

            {/* Box 2: Daily Bazar for Selected Date */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-amber-600" />
                  আজকের বাজার তালিকা ({selectedDate})
                </h4>
                {canEdit && (
                  <button
                    type="button"
                    onClick={handleOpenAddBazar}
                    className="flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    বাজার যোগ
                  </button>
                )}
              </div>

              {selectedDayBazars.length === 0 ? (
                <div className="py-8 text-center text-slate-400">
                  <ShoppingBag className="w-8 h-8 mx-auto text-slate-300 stroke-1 mb-2" />
                  <p className="text-xs font-medium">আজকে কোনো বাজার খরচ এন্ট্রি করা হয়নি</p>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={handleOpenAddBazar}
                      className="mt-2 text-xs font-bold text-indigo-600 hover:underline cursor-pointer"
                    >
                      + বাজার খরচ লিখুন
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {selectedDayBazars.map((bazar) => (
                    <div
                      key={bazar.id}
                      className="flex items-center justify-between p-3 rounded-xl bg-amber-50/40 border border-amber-100/80"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-black text-slate-900">
                            ৳{Math.round(bazar.amount)}
                          </span>
                          {bazar.shopperName && (
                            <span className="px-1.5 py-0.5 rounded-md bg-white text-slate-600 text-[10px] font-bold border border-slate-200">
                              বাজার করেছেন: {bazar.shopperName}
                            </span>
                          )}
                        </div>
                        {bazar.description && (
                          <p className="text-xs text-slate-600 mt-0.5">{bazar.description}</p>
                        )}
                      </div>

                      {canEdit && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenEditBazar(bazar)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-white cursor-pointer"
                            title="এডিট"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteBazar(bazar.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-white cursor-pointer"
                            title="মুছে ফেলুন"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* SUB-VIEW 2: MEMBER BALANCES & ACCOUNTS                         */}
      {/* ============================================================== */}
      {subView === 'balances' && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  সদস্যদের মিল ও বাজার ব্যালেন্স (Accounts)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  মিল খরচ = মোট মিল × মিল রেট (৳{report.millRate.toFixed(2)}) | ব্যালেন্স = জমা − খরচ
                </p>
              </div>

              <div className="text-right">
                <span className="text-xs font-bold text-slate-500 block">মোট মিল ডিপোজিট</span>
                <span className="text-lg font-black text-slate-900">
                  ৳{Math.round(report.totalDeposits)}
                </span>
              </div>
            </div>

            {/* Member Balances Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-400 font-bold uppercase tracking-wider">
                    <th className="py-2.5 px-3">রুমমেট</th>
                    <th className="py-2.5 px-3 text-center">মোট মিল</th>
                    <th className="py-2.5 px-3 text-right">খাবার খরচ (৳)</th>
                    <th className="py-2.5 px-3 text-right">জমা দিয়েছেন (৳)</th>
                    <th className="py-2.5 px-3 text-right">ব্যালেন্স (দেনা/পাওনা)</th>
                    <th className="py-2.5 px-3 text-center">হোয়াটসঅ্যাপ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {report.memberSummaries.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-8 text-slate-400 text-xs">
                        কোনো সদস্যের রেকর্ড পাওয়া যায়নি।
                      </td>
                    </tr>
                  ) : (
                    report.memberSummaries.map((mb) => {
                    const originalMb = memberBillings.find((m) => m.memberId === mb.memberId);
                    const isEditingDeposit = editingDepositMbId === originalMb?.id;

                    return (
                      <tr key={mb.memberId} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-3">
                          <span className="font-bold text-slate-900 block">{mb.memberName}</span>
                          <span className="text-[11px] text-slate-400 font-mono">{mb.memberPhone}</span>
                        </td>

                        <td className="py-3 px-3 text-center font-bold text-slate-800">
                          {mb.totalMeals}
                        </td>

                        <td className="py-3 px-3 text-right font-mono font-bold text-slate-800">
                          ৳{Math.round(mb.mealCost)}
                        </td>

                        <td className="py-3 px-3 text-right">
                          {isEditingDeposit ? (
                            <div className="flex items-center justify-end gap-1">
                              <input
                                type="number"
                                value={depositAmountInput}
                                onChange={(e) => setDepositAmountInput(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleSaveDeposit();
                                  if (e.key === 'Escape') setEditingDepositMbId(null);
                                }}
                                className="w-20 px-2 py-1 text-xs border border-indigo-400 rounded-lg text-right font-mono focus:outline-hidden"
                                autoFocus
                              />
                              <button
                                type="button"
                                onClick={handleSaveDeposit}
                                className="px-2 py-1 bg-indigo-600 text-white rounded-lg text-[10px] font-bold cursor-pointer"
                              >
                                সেভ
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingDepositMbId(null)}
                                className="px-1.5 py-1 text-slate-400 hover:text-slate-600 text-[10px] cursor-pointer"
                                title="বাতিল"
                              >
                                ✕
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-end gap-1.5">
                              <span className="font-mono font-bold text-slate-900">
                                ৳{Math.round(mb.mealDeposit)}
                              </span>
                              {canEdit && originalMb && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditDeposit(originalMb)}
                                  className="text-slate-400 hover:text-indigo-600 cursor-pointer p-0.5"
                                  title="জমা পরিবর্তন করুন"
                                >
                                  <Edit2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-3 text-right">
                          {mb.mealBalance >= 0 ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold font-mono">
                              +৳{Math.round(mb.mealBalance)} (পাবে)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 text-xs font-bold font-mono">
                              −৳{Math.round(Math.abs(mb.mealBalance))} (বাকি)
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleSendWhatsAppMealSummary(mb)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors cursor-pointer shadow-2xs"
                            title="হোয়াটসঅ্যাপে মিল হিসাব পাঠান"
                          >
                            <WhatsAppIcon className="w-3 h-3" />
                            <span>পাঠান</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* SUB-VIEW 3: EXCEL MATRIX (Interactive Calendar Grid)            */}
      {/* ============================================================== */}
      {subView === 'matrix' && (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                পুরো মাসের এক্সেল শিট ভিউ ({currentCycle.name})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                আপনার এক্সেল ফাইলের হুবহু ফরম্যাট: প্রতিটি দিনের বাজার, মিল রেট ও সদস্যদের মিল সংখ্যা
              </p>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[600px] border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-100 sticky top-0 z-10 select-none">
                <tr className="border-b border-slate-200 font-bold text-slate-700">
                  <th className="py-2.5 px-3 border-r border-slate-200 shrink-0">তারিখ</th>
                  <th className="py-2.5 px-3 text-right border-r border-slate-200">বাজার (৳)</th>
                  <th className="py-2.5 px-2 text-center border-r border-slate-200">T.D.M</th>
                  <th className="py-2.5 px-2 text-right border-r border-slate-200">D.M.C</th>
                  {memberBillings.map((mb) => (
                    <th key={mb.memberId} className="py-2.5 px-3 text-center border-r border-slate-200">
                      {mb.member.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-mono">
                {daysInMonth.map((dayStr) => {
                  const dayBazarSum = report.totalDailyBazarByDate.get(dayStr) ?? 0;
                  const dayMealsMap = report.dailyMealsByDateAndMember.get(dayStr) ?? new Map<string, number>();
                  const dayTDM = report.totalDailyMealsByDate.get(dayStr) ?? 0;
                  const dayDMC = dayTDM > 0 ? dayBazarSum / dayTDM : 0;
                  const isSelected = dayStr === selectedDate;

                  return (
                    <tr
                      key={dayStr}
                      onClick={() => setSelectedDate(dayStr)}
                      className={`hover:bg-indigo-50/50 cursor-pointer transition-colors ${
                        isSelected ? 'bg-indigo-50/70 font-bold' : ''
                      }`}
                    >
                      <td className="py-1.5 px-3 border-r border-slate-200 font-sans font-semibold text-slate-700">
                        {dayStr}
                      </td>
                      <td className="py-1.5 px-3 text-right border-r border-slate-200 font-bold text-slate-900">
                        {dayBazarSum > 0 ? `৳${Math.round(dayBazarSum)}` : ''}
                      </td>
                      <td className="py-1.5 px-2 text-center border-r border-slate-200 text-slate-600">
                        {dayTDM > 0 ? dayTDM : '0'}
                      </td>
                      <td className="py-1.5 px-2 text-right border-r border-slate-200 text-slate-500">
                        {dayDMC > 0 ? dayDMC.toFixed(1) : ''}
                      </td>
                      {memberBillings.map((mb) => {
                        const count = dayMealsMap.get(mb.memberId) ?? 0;
                        return (
                          <td
                            key={mb.memberId}
                            className={`py-1.5 px-3 text-center border-r border-slate-200 ${
                              count > 0 ? 'font-bold text-indigo-700 bg-indigo-50/30' : 'text-slate-300'
                            }`}
                          >
                            {count > 0 ? count : '০'}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-slate-900 text-white font-bold sticky bottom-0 z-10 font-mono">
                {/* Total Meals row */}
                <tr>
                  <td className="py-2 px-3 border-r border-slate-800 font-sans">মোট মিল</td>
                  <td className="py-2 px-3 text-right border-r border-slate-800 text-amber-300">
                    ৳{Math.round(report.totalBazar)}
                  </td>
                  <td className="py-2 px-2 text-center border-r border-slate-800 text-amber-300">
                    {report.totalMeals}
                  </td>
                  <td className="py-2 px-2 text-right border-r border-slate-800 text-white">
                    ৳{report.millRate.toFixed(2)}
                  </td>
                  {report.memberSummaries.map((mb) => (
                    <td key={mb.memberId} className="py-2 px-3 text-center border-r border-slate-800 text-amber-300">
                      {mb.totalMeals}
                    </td>
                  ))}
                </tr>
                {/* Total Meal Cost row */}
                <tr className="bg-slate-800/80 text-slate-200">
                  <td className="py-2 px-3 border-r border-slate-700 font-sans">খাবার খরচ (Cost)</td>
                  <td className="py-2 px-3 text-right border-r border-slate-700 text-slate-300">
                    ৳{Math.round(report.totalBazar)}
                  </td>
                  <td colSpan={2} className="py-2 px-2 text-center border-r border-slate-700 text-slate-400 font-sans text-[11px]">
                    রেট: ৳{report.millRate.toFixed(2)}
                  </td>
                  {report.memberSummaries.map((mb) => (
                    <td key={mb.memberId} className="py-2 px-3 text-center border-r border-slate-700 text-slate-200">
                      ৳{Math.round(mb.mealCost)}
                    </td>
                  ))}
                </tr>
                {/* Total Deposit row */}
                <tr className="bg-slate-800 text-slate-200">
                  <td className="py-2 px-3 border-r border-slate-700 font-sans">জমা (Deposit)</td>
                  <td className="py-2 px-3 text-right border-r border-slate-700 text-emerald-400">
                    ৳{Math.round(report.totalDeposits)}
                  </td>
                  <td colSpan={2} className="py-2 px-2 text-center border-r border-slate-700 text-slate-400 font-sans text-[11px]">
                    ক্যাশ: ৳{Math.round(report.inhandCash)}
                  </td>
                  {report.memberSummaries.map((mb) => (
                    <td key={mb.memberId} className="py-2 px-3 text-center border-r border-slate-700 text-emerald-400">
                      ৳{Math.round(mb.mealDeposit)}
                    </td>
                  ))}
                </tr>
                {/* Net Accounts Balance row */}
                <tr className="bg-slate-950 text-white">
                  <td className="py-2 px-3 border-r border-slate-800 font-sans">ব্যালেন্স (+/−)</td>
                  <td colSpan={3} className="py-2 px-3 text-center border-r border-slate-800 font-sans text-xs text-slate-400">
                    {report.inhandCash >= 0 ? `+৳${Math.round(report.inhandCash)} উদ্বৃত্ত` : 'ঘাটতি'}
                  </td>
                  {report.memberSummaries.map((mb) => (
                    <td
                      key={mb.memberId}
                      className={`py-2 px-3 text-center border-r border-slate-800 ${
                        mb.mealBalance >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {mb.mealBalance >= 0 ? `+${Math.round(mb.mealBalance)}` : `${Math.round(mb.mealBalance)}`}
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: ADD / EDIT DAILY BAZAR                                   */}
      {/* ============================================================== */}
      {bazarModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="bazar-modal-title"
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setBazarModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-5 shadow-xl border border-slate-100 space-y-4 animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 id="bazar-modal-title" className="text-base font-bold text-slate-900">
                {editingBazarId ? 'বাজার খরচ এডিট করুন' : 'বাজার খরচ যোগ করুন'}
              </h3>
              <button
                type="button"
                onClick={() => setBazarModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  বাজারের টাকা (Amount in ৳) *
                </label>
                <input
                  type="number"
                  placeholder="যেমন: 850"
                  value={bazarAmount}
                  onChange={(e) => setBazarAmount(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm font-bold font-mono focus:border-indigo-500 focus:outline-hidden"
                  autoFocus
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  তারিখ (Date) *
                </label>
                <select
                  value={bazarDate}
                  onChange={(e) => setBazarDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs font-semibold focus:border-indigo-500 focus:outline-hidden cursor-pointer"
                >
                  {daysInMonth.map((d) => (
                    <option key={d} value={d}>
                      {d} ({new Date(d).toLocaleDateString('bn-BD', { weekday: 'short' })})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  বিবরণ / কি কি কেনা হয়েছে (Optional)
                </label>
                <input
                  type="text"
                  placeholder="যেমন: মাছ, আলু, তেল"
                  value={bazarDesc}
                  onChange={(e) => setBazarDesc(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs font-medium focus:border-indigo-500 focus:outline-hidden"
                />

                {/* Quick suggestion chips */}
                <div className="flex flex-wrap gap-1 mt-2">
                  {BAZAR_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() =>
                        setBazarDesc((prev) => (prev ? `${prev}, ${preset}` : preset))
                      }
                      className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] font-semibold cursor-pointer"
                    >
                      + {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  কে বাজার করেছেন? (Shopper)
                </label>
                <select
                  value={bazarShopperId}
                  onChange={(e) => setBazarShopperId(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs font-semibold focus:border-indigo-500 focus:outline-hidden cursor-pointer"
                >
                  <option value="">নির্বাচন করুন (ঐচ্ছিক)</option>
                  {memberBillings.map((mb) => (
                    <option key={mb.memberId} value={mb.memberId}>
                      {mb.member.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setBazarModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={handleSaveBazar}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs cursor-pointer disabled:opacity-50"
              >
                {isPending ? 'সংরক্ষণ হচ্ছে...' : 'সংরক্ষণ করুন'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Assign Meal Manager Modal (Admin Only) */}
      {managerModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="manager-modal-title"
          onClick={() => setManagerModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in"
        >
          <div
            className="w-full max-w-sm bg-white rounded-3xl p-5 shadow-2xl border border-slate-200/90 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold">
                  🧑‍🍳
                </div>
                <div>
                  <h3 id="manager-modal-title" className="text-sm font-bold text-slate-900">
                    মিল ম্যানেজার নির্ধারণ করুন
                  </h3>
                  <p className="text-[11px] text-slate-500">চলতি মাসের মিল ও বাজার তদারকির দায়িত্ব</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setManagerModalOpen(false)}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  রুমমেট নির্বাচন করুন
                </label>
                <select
                  value={selectedManagerId}
                  onChange={(e) => setSelectedManagerId(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs font-semibold focus:border-indigo-500 focus:outline-hidden cursor-pointer bg-white"
                >
                  <option value="">নির্ধারিত নেই (কোনো ম্যানেজার ছাড়া)</option>
                  {memberBillings.map((mb) => (
                    <option key={mb.memberId} value={mb.memberId}>
                      {mb.member.name} ({mb.member.phone})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  মিল ম্যানেজার পিন কোড (Meal Manager PIN)
                </label>
                <input
                  type="password"
                  maxLength={6}
                  value={managerPinInput}
                  onChange={(e) => setManagerPinInput(e.target.value)}
                  placeholder="পরিবর্তন করতে ৪-সংখ্যার নতুন পিন দিন (ডিফল্ট: 5678)"
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs font-mono font-bold focus:border-indigo-500 focus:outline-hidden bg-white"
                />
                <span className="text-[10px] text-slate-400 mt-1 block">
                  খালি রাখলে বর্তমান পিন অপরিবর্তিত থাকবে (ডিফল্ট পিন: 5678)।
                </span>
              </div>

              <div className="p-3 bg-amber-50/70 rounded-xl border border-amber-200/80 text-[11px] text-amber-900 leading-relaxed">
                💡 যিনি মিল ম্যানেজার হবেন, তিনি এই পিন দিয়ে লগইন করে দৈনিক মিল সংখ্যা, বাজার খরচ ও মিল ডিপোজিট পরিচালনা করতে পারবেন। ভাড়া বা বিল পরিবর্তন করতে পারবেন না।
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setManagerModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={handleSaveMealManager}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs cursor-pointer disabled:opacity-50"
              >
                {isPending ? 'সংরক্ষণ হচ্ছে...' : 'ম্যানেজার নিযুক্ত করুন'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Meal Period / Date Range Modal (Meal Manager or Admin) */}
      {periodModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="period-modal-title"
          onClick={() => setPeriodModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in"
        >
          <div
            className="w-full max-w-sm bg-white rounded-3xl p-5 shadow-2xl border border-slate-200/90 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
                  <Calendar className="w-4 h-4" />
                </div>
                <div>
                  <h3 id="period-modal-title" className="text-sm font-bold text-slate-900">
                    মিল খাতা পর্বের তারিখ নির্ধারণ
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    পছন্দমতো শুরুর ও শেষের তারিখ সেট করুন (সর্বোচ্চ ৯০ দিন)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPeriodModalOpen(false)}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {(() => {
              const previewSpan = computePeriodSpanDays(periodStartInput, periodEndInput);
              const isInvalidRange = previewSpan === null || previewSpan < 1 || previewSpan > 90;
              const outOfRangeMeals =
                !isInvalidRange
                  ? dailyMeals.filter(
                      (m) => m.mealCount > 0 && (m.date < periodStartInput || m.date > periodEndInput)
                    ).length
                  : 0;
              const outOfRangeBazars =
                !isInvalidRange
                  ? dailyBazars.filter(
                      (b) => b.amount > 0 && (b.date < periodStartInput || b.date > periodEndInput)
                    ).length
                  : 0;

              return (
                <form onSubmit={handleSaveMealPeriod} className="space-y-3.5">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        শুরুর তারিখ (Start)
                      </label>
                      <input
                        type="date"
                        value={periodStartInput}
                        onChange={(e) => setPeriodStartInput(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-mono font-bold focus:border-indigo-500 focus:outline-hidden bg-slate-50"
                        autoFocus
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        শেষের তারিখ (End)
                      </label>
                      <input
                        type="date"
                        value={periodEndInput}
                        min={periodStartInput}
                        onChange={(e) => setPeriodEndInput(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-mono font-bold focus:border-indigo-500 focus:outline-hidden bg-slate-50"
                        required
                      />
                    </div>
                  </div>

                  {/* Quick Duration Presets */}
                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                      দ্রুত সময়সীমা (Quick Presets)
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={handleApplyFullMonthPreset}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 text-slate-700 text-[11px] font-semibold border border-slate-200 cursor-pointer"
                      >
                        চলতি মাস
                      </button>
                      {[30, 45, 60].map((days) => (
                        <button
                          key={days}
                          type="button"
                          onClick={() => {
                            if (periodStartInput) {
                              setPeriodEndInput(addDaysIso(periodStartInput, days - 1));
                            }
                          }}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 text-slate-700 text-[11px] font-semibold border border-slate-200 cursor-pointer"
                        >
                          {days} দিন
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Live Span / Validation Status */}
                  <div
                    className={`p-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between ${
                      isInvalidRange
                        ? 'bg-rose-50 border-rose-200 text-rose-700'
                        : 'bg-indigo-50/70 border-indigo-200 text-indigo-800'
                    }`}
                  >
                    <span>
                      {previewSpan === null
                        ? 'সঠিক তারিখ নির্বাচন করুন'
                        : previewSpan < 1
                        ? 'শেষের তারিখ শুরুর আগে হতে পারবে না'
                        : previewSpan > 90
                        ? `সর্বোচ্চ ৯০ দিন অনুমোদিত (নির্বাচিত: ${previewSpan} দিন)`
                        : `মোট মেয়াদ: ${previewSpan} দিন`}
                    </span>
                    {!isInvalidRange && (
                      <span className="font-mono text-[11px]">
                        {periodStartInput.slice(5)} → {periodEndInput.slice(5)}
                      </span>
                    )}
                  </div>

                  {(outOfRangeMeals > 0 || outOfRangeBazars > 0) && (
                    <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-900 leading-relaxed">
                      ⚠️ নির্বাচিত তারিখের বাইরে <strong>{outOfRangeMeals}</strong> টি মিল ও{' '}
                      <strong>{outOfRangeBazars}</strong> টি বাজার এন্ট্রি রয়েছে। সেগুলো মুছে যাবে না, তবে ক্যালেন্ডার ও এক্সেল শিটের তারিখে দেখা যাবে না।
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setPeriodModalOpen(false)}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                    >
                      বাতিল
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingPeriod || isInvalidRange}
                      className="px-5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs cursor-pointer disabled:opacity-50"
                    >
                      {isSavingPeriod ? 'সংরক্ষণ হচ্ছে...' : 'তারিখ সংরক্ষণ করুন'}
                    </button>
                  </div>
                </form>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
