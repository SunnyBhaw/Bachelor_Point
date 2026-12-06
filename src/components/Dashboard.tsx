'use client';

/* eslint-disable react-hooks/set-state-in-effect */
import React, { useState, useTransition, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  addMember,
  updateMember,
  deleteMember,
  setMealManager,
  changeMealManagerPin,
  addUtilityBill,
  updateUtilityBill,
  deleteUtilityBill,
  updateMemberBilling,
  quickSetMemberPayment,
  createBillingCycle,
  toggleCycleLock,
  verifyPin,
  lockSession,
  changeAdminPin,
  addImportantNote,
  updateImportantNote,
  deleteImportantNote,
  toggleHouseRentPayment,
  toggleUtilityBillPayment,
  updateMealPeriod,
} from '@/app/actions';

import {
  Member,
  BillingCycle,
  BillingCycleSummary,
  ImportantNote,
  TabType,
  MemberBilling,
} from './dashboard/types';

import Header from './dashboard/Header';
import MobileDrawer from './dashboard/MobileDrawer';
import MobileCycleModal from './dashboard/MobileCycleModal';
import Toast, { ToastMessage } from './dashboard/Toast';
import PwaRegister from '@/components/PwaRegister';

import DuesTab from './dashboard/tabs/DuesTab';
import BillsTab from './dashboard/tabs/BillsTab';
import MealsTab from './dashboard/tabs/MealsTab';
import MembersTab from './dashboard/tabs/MembersTab';
import NotesTab from './dashboard/tabs/NotesTab';

import BillModal from './dashboard/modals/BillModal';
import NewMonthModal from './dashboard/modals/NewMonthModal';
import PinModal from './dashboard/modals/PinModal';
import ChangePinModal from './dashboard/modals/ChangePinModal';
import NoteModal from './dashboard/modals/NoteModal';
import HouseRentModal from './dashboard/modals/HouseRentModal';
import FloatingDock from './dashboard/FloatingDock';
import QuickActionSheet from './dashboard/modals/QuickActionSheet';

interface DashboardProps {
  initialMembers: Member[];
  initialCycles: BillingCycleSummary[];
  currentCycle: BillingCycle;
  initialIsAdmin?: boolean;
  initialIsMealManager?: boolean;
  initialImportantNotes?: ImportantNote[];
}

export default function Dashboard({
  initialMembers,
  initialCycles,
  currentCycle: initialCycle,
  initialIsAdmin = false,
  initialIsMealManager = false,
  initialImportantNotes = [],
}: DashboardProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // Core Data State (synchronized with Server Component props)
  const [isAdmin, setIsAdmin] = useState<boolean>(initialIsAdmin);
  const [isMealManager, setIsMealManager] = useState<boolean>(initialIsMealManager);
  const [currentCycle, setCurrentCycle] = useState<BillingCycle>(initialCycle);
  const [members, setMembers] = useState<Member[]>(initialMembers);
  const [importantNotes, setImportantNotes] = useState<ImportantNote[]>(initialImportantNotes);
  const [activeTab, setActiveTab] = useState<TabType>('meals');
  const [mealSubView, setMealSubView] = useState<'daily' | 'balances' | 'matrix'>('daily');

  // Synchronize local state in a single unified pass when server props update (e.g. month navigation or router.refresh)
  useEffect(() => {
    setCurrentCycle(initialCycle);
    setMembers(initialMembers);
    setImportantNotes(initialImportantNotes);
    setIsAdmin(initialIsAdmin);
    setIsMealManager(initialIsMealManager);
  }, [initialCycle, initialMembers, initialImportantNotes, initialIsAdmin, initialIsMealManager]);

  // Toast Notification System
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = useCallback(
    (message: string, type: 'success' | 'error' | 'info' = 'info') => {
      const id = Date.now().toString() + Math.random().toString(36).substring(2, 6);
      setToasts((prev) => [...prev, { id, message, type }]);

      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3500);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Modal Visibility States
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [mobileCycleModalOpen, setMobileCycleModalOpen] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [changePinModalOpen, setChangePinModalOpen] = useState(false);
  const [billModalOpen, setBillModalOpen] = useState(false);
  const [newMonthModalOpen, setNewMonthModalOpen] = useState(false);
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [houseRentModalOpen, setHouseRentModalOpen] = useState(false);
  const [quickActionSheetOpen, setQuickActionSheetOpen] = useState(false);

  // Modal Inputs & Sub-States
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [currentPinInput, setCurrentPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [changePinError, setChangePinError] = useState('');
  const [changePinSuccess, setChangePinSuccess] = useState(false);

  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberPhone, setNewMemberPhone] = useState('');
  const [memberError, setMemberError] = useState('');

  const [newBillName, setNewBillName] = useState('');
  const [newBillType, setNewBillType] = useState<'FIXED' | 'VARIABLE'>('FIXED');
  const [newBillAmount, setNewBillAmount] = useState<string>('');
  const [newBillCollected, setNewBillCollected] = useState<string>('');
  const [newBillSplitCount, setNewBillSplitCount] = useState<number>(initialMembers.length || 6);

  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);

  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContact, setNoteContact] = useState('');
  const [noteDetails, setNoteDetails] = useState('');
  const [noteCategory, setNoteCategory] = useState('CONTACT');
  const [copiedNoteId, setCopiedNoteId] = useState<string | null>(null);

  const [houseRentNoteInput, setHouseRentNoteInput] = useState('');

  // Tab & Month Navigation
  const handleTabSwitch = (tab: TabType) => {
    setActiveTab(tab);
    setMobileDrawerOpen(false);
  };

  const handleSelectCycle = (year: number, month: number) => {
    startTransition(() => {
      router.push(`/?year=${year}&month=${month}`, { scroll: false });
    });
  };

  // ----------------------------------------------------
  // Financial & Metric Calculations
  // ----------------------------------------------------
  const memberCount = members.length;
  const totalBillsAmount = currentCycle.bills.reduce((acc, b) => acc + b.totalAmount, 0);
  const totalUtilitySharePerMember = currentCycle.bills.reduce(
    (acc, b) => acc + b.collectedPerPerson,
    0
  );

  const totalUtilityCollected = currentCycle.bills.reduce((acc, b) => {
    const people = b.splitCount && b.splitCount > 0 ? b.splitCount : memberCount;
    return acc + b.collectedPerPerson * people;
  }, 0);
  const netUtilityAdjustment = totalUtilityCollected - totalBillsAmount;

  const totalGuestContributions = currentCycle.bills.reduce((acc, b) => {
    const people = b.splitCount && b.splitCount > 0 ? b.splitCount : memberCount;
    if (people > memberCount) {
      return acc + (people - memberCount) * b.collectedPerPerson;
    }
    return acc;
  }, 0);

  const totalRoomRent = currentCycle.memberBillings.reduce((acc, mb) => acc + mb.roomRent, 0);
  const totalRoommatesUtility = totalUtilitySharePerMember * memberCount;
  const totalExpectedAmount = totalRoomRent + totalRoommatesUtility;
  const totalPaidAmount = currentCycle.memberBillings.reduce((acc, mb) => acc + mb.paidAmount, 0);
  const totalDuesPending = totalExpectedAmount - totalPaidAmount;

  const totalMessExpenses = totalRoomRent + totalBillsAmount;
  const paidBillsAmount = currentCycle.bills
    .filter((b) => b.isPaid)
    .reduce((acc, b) => acc + b.totalAmount, 0);
  const totalPaidOutExpenses =
    (currentCycle.houseRentPaid ? totalRoomRent : 0) + paidBillsAmount;
  const totalRemainingExpensesToPay = Math.max(0, totalMessExpenses - totalPaidOutExpenses);
  const totalPaidBillsCount = currentCycle.bills.filter((b) => b.isPaid).length;

  // ----------------------------------------------------
  // Action Handlers
  // ----------------------------------------------------

  // Security: Smart PIN Unlock (Admin or Meal Manager)
  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinInput.trim()) return;
    setPinError('');

    startTransition(async () => {
      const res = await verifyPin(pinInput);
      if (res.success) {
        if (res.role === 'ADMIN') {
          setIsAdmin(true);
          setIsMealManager(false);
          setPinModalOpen(false);
          setPinInput('');
          showToast('অ্যাডমিন মোড আনলক হয়েছে 👑 (সম্পূর্ণ এক্সেস)', 'success');
        } else if (res.role === 'MEAL_MANAGER') {
          setIsAdmin(false);
          setIsMealManager(true);
          setPinModalOpen(false);
          setPinInput('');
          showToast('মিল ম্যানেজার মোড আনলক হয়েছে 🧑‍🍳 (মিল ও বাজার খাতা)', 'success');
        }
      } else {
        setPinError(res.error || 'ভুল পিন কোড');
      }
    });
  };

  // Security: Lock Session
  const handleLock = React.useCallback(async (silent = false) => {
    startTransition(async () => {
      await lockSession();
      setIsAdmin(false);
      setIsMealManager(false);
      if (!silent) showToast('লক করা হয়েছে 🔒', 'info');
    });
  }, [showToast]);

  // Security: Inactivity Auto-Lock (15 minutes of zero activity)
  useEffect(() => {
    if (!isAdmin && !isMealManager) return;

    const INACTIVITY_TIMEOUT_MS = 15 * 60 * 1000;
    let lastActivity = Date.now();

    const resetActivity = () => {
      lastActivity = Date.now();
    };

    const checkInactivity = () => {
      const elapsed = Date.now() - lastActivity;
      if (elapsed >= INACTIVITY_TIMEOUT_MS) {
        handleLock(true);
        showToast('নিষ্ক্রিয়তার কারণে সেশন স্বয়ংক্রিয়ভাবে লক করা হয়েছে 🔒', 'info');
      }
    };

    const events = ['mousedown', 'keydown', 'touchstart', 'scroll'];
    const handleUserActivity = () => {
      resetActivity();
    };

    events.forEach((evt) => window.addEventListener(evt, handleUserActivity, { passive: true }));
    const timer = setInterval(checkInactivity, 30 * 1000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkInactivity();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      events.forEach((evt) => window.removeEventListener(evt, handleUserActivity));
      clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isAdmin, isMealManager, handleLock, showToast]);

  // Security: Change PIN
  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setChangePinError('');
    setChangePinSuccess(false);

    if (newPinInput !== confirmPinInput) {
      setChangePinError('নতুন পিন এবং নিশ্চিতকরণ পিন মিলছে না');
      return;
    }

    startTransition(async () => {
      const res = await changeAdminPin(currentPinInput, newPinInput, confirmPinInput);
      if (res.success) {
        setChangePinSuccess(true);
        setCurrentPinInput('');
        setNewPinInput('');
        setConfirmPinInput('');
        showToast('অ্যাডমিন পিন সফলভাবে আপডেট হয়েছে! 👑', 'success');
        setTimeout(() => {
          setChangePinModalOpen(false);
          setChangePinSuccess(false);
        }, 1200);
      } else {
        setChangePinError(res.error || 'Failed to update PIN');
      }
    });
  };

  // Add Member
  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemberName.trim() || !newMemberPhone.trim()) {
      setMemberError('Please enter both name and phone number');
      return;
    }
    setMemberError('');

    startTransition(async () => {
      try {
        const created = await addMember(newMemberName, newMemberPhone);
        setMembers((prev) => [...prev, created]);
        setNewMemberName('');
        setNewMemberPhone('');
        showToast(`Member "${created.name}" added successfully!`, 'success');
        router.refresh();
      } catch (err: unknown) {
        if (err instanceof Error) {
          setMemberError(err.message);
        } else {
          setMemberError('Failed to add member');
        }
      }
    });
  };

  // Delete / Deactivate Member
  const handleDeleteMember = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to remove ${name}? Their past billing records and receipts will remain safely preserved.`)) return;

    startTransition(async () => {
      try {
        await deleteMember(id);
        setMembers((prev) => prev.filter((m) => m.id !== id));
        setCurrentCycle((prev) => ({
          ...prev,
          mealManagerId: prev.mealManagerId === id ? null : prev.mealManagerId,
          mealManagerName: prev.mealManagerId === id ? null : prev.mealManagerName,
          memberBillings: prev.memberBillings.filter(
            (mb) =>
              mb.memberId !== id ||
              mb.paidAmount > 0 ||
              mb.roomRent > 0 ||
              (mb.mealDeposit && mb.mealDeposit > 0)
          ),
        }));
        showToast(`Member "${name}" removed`, 'info');
        router.refresh();
      } catch {
        showToast('Failed to remove member', 'error');
      }
    });
  };

  // Update Member Info (Name / Phone)
  const handleUpdateMember = async (id: string, name: string, phone: string) => {
    try {
      const updated = await updateMember(id, name, phone);
      startTransition(() => {
        setMembers((prev) => prev.map((m) => (m.id === id ? updated : m)));
        setCurrentCycle((prev) => ({
          ...prev,
          mealManagerName: prev.mealManagerId === id ? updated.name : prev.mealManagerName,
          memberBillings: prev.memberBillings.map((mb) =>
            mb.memberId === id ? { ...mb, member: { ...mb.member, name: updated.name, phone: updated.phone } } : mb
          ),
        }));
      });
      showToast(`সদস্য "${updated.name}"-এর তথ্য সফলভাবে আপডেট হয়েছে!`, 'success');
      router.refresh();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'সদস্যের তথ্য আপডেট করতে ব্যর্থ', 'error');
      throw err;
    }
  };

  // Designate / Revoke Meal Manager
  const handleSetMealManager = async (memberId: string | null, pin?: string) => {
    try {
      if (pin && pin.trim().length > 0) {
        if (pin.trim().length < 4) {
          throw new Error('মিল ম্যানেজার পিন কমপক্ষে ৪ সংখ্যার হতে হবে');
        }
        await changeMealManagerPin(pin.trim());
      }
      await setMealManager(currentCycle.id, memberId);
      const assignedMember = members.find((m) => m.id === memberId);
      startTransition(() => {
        setCurrentCycle((prev) => ({
          ...prev,
          mealManagerId: memberId,
          mealManagerName: assignedMember ? assignedMember.name : null,
        }));
      });
      showToast(
        memberId && assignedMember
          ? `"${assignedMember.name}"-কে চলতি মাসের মিল ম্যানেজার হিসেবে নিযুক্ত করা হয়েছে! 🧑‍🍳`
          : 'মিল ম্যানেজার পদ সফলভাবে বাতিল করা হয়েছে',
        'success'
      );
      router.refresh();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'মিল ম্যানেজার আপডেট করতে ব্যর্থ', 'error');
      throw err;
    }
  };

  // Update Meal Sheet Date Range (Meal Manager or Admin)
  const handleUpdateMealPeriod = async (mealStartDate: string, mealEndDate: string) => {
    try {
      const updated = await updateMealPeriod(currentCycle.id, mealStartDate, mealEndDate);
      startTransition(() => {
        setCurrentCycle((prev) => ({
          ...prev,
          mealStartDate: updated.mealStartDate,
          mealEndDate: updated.mealEndDate,
        }));
      });
      showToast(
        `মিল খাতা পর্ব আপডেট হয়েছে: ${updated.mealStartDate} হতে ${updated.mealEndDate} 📅`,
        'success'
      );
      router.refresh();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'মিল পর্বের তারিখ আপডেট করতে ব্যর্থ', 'error');
      throw err;
    }
  };

  // Add Utility Bill Form Handlers
  const handleSplitCountChange = (count: number) => {
    const safeCount = Math.max(1, count);
    setNewBillSplitCount(safeCount);
    if (newBillAmount) {
      const amt = parseFloat(newBillAmount);
      if (!isNaN(amt)) {
        const split = amt / safeCount;
        setNewBillCollected((Math.ceil(split / 5) * 5).toString());
      }
    }
  };

  const handleBillAmountChange = (val: string, customPeople?: number) => {
    setNewBillAmount(val);
    const amount = parseFloat(val);
    const people = customPeople ?? (newBillSplitCount > 0 ? newBillSplitCount : memberCount);
    if (!isNaN(amount) && people > 0) {
      const split = amount / people;
      const rounded = Math.ceil(split / 5) * 5;
      setNewBillCollected(rounded.toString());
    } else {
      setNewBillCollected('');
    }
  };

  const handleAddBill = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(newBillAmount);
    const collected = parseFloat(newBillCollected);
    const splitCount = newBillSplitCount > 0 ? newBillSplitCount : memberCount;

    if (!newBillName.trim() || isNaN(amount) || isNaN(collected)) {
      showToast('Please fill in all bill details correctly.', 'error');
      return;
    }

    startTransition(async () => {
      try {
        const bill = await addUtilityBill(currentCycle.id, {
          name: newBillName,
          billType: newBillType,
          totalAmount: amount,
          collectedPerPerson: collected,
          splitCount: splitCount,
        });
        setCurrentCycle((prev) => ({
          ...prev,
          bills: [...prev.bills, bill],
        }));
        setNewBillName('');
        setNewBillAmount('');
        setNewBillCollected('');
        setNewBillSplitCount(memberCount || 6);
        setBillModalOpen(false);
        showToast(`Bill "${bill.name}" added successfully!`, 'success');
      } catch {
        showToast('Failed to add utility bill', 'error');
      }
    });
  };

  const handleDeleteBill = async (id: string, name: string) => {
    if (!confirm(`Delete bill "${name}"?`)) return;

    startTransition(async () => {
      try {
        await deleteUtilityBill(id);
        setCurrentCycle((prev) => ({
          ...prev,
          bills: prev.bills.filter((b) => b.id !== id),
        }));
        showToast(`Bill "${name}" removed`, 'info');
      } catch {
        showToast('Failed to delete bill', 'error');
      }
    });
  };

  const handleUpdateCollectedAmount = async (billId: string, newCollectedVal: number) => {
    const bill = currentCycle.bills.find((b) => b.id === billId);
    if (!bill) return;

    const previousBills = currentCycle.bills;

    setCurrentCycle((prev) => ({
      ...prev,
      bills: prev.bills.map((b) =>
        b.id === billId ? { ...b, collectedPerPerson: newCollectedVal } : b
      ),
    }));

    startTransition(async () => {
      try {
        await updateUtilityBill(billId, {
          name: bill.name,
          billType: bill.billType as 'FIXED' | 'VARIABLE',
          totalAmount: bill.totalAmount,
          collectedPerPerson: newCollectedVal,
          splitCount: bill.splitCount ?? 0,
        });
      } catch {
        setCurrentCycle((prev) => ({
          ...prev,
          bills: previousBills,
        }));
        showToast('Failed to update collected amount. Reverted.', 'error');
      }
    });
  };

  const handleUpdateBillSplitCount = async (billId: string, newSplitCount: number) => {
    if (newSplitCount < 1) return;
    const bill = currentCycle.bills.find((b) => b.id === billId);
    if (!bill) return;

    const previousBills = currentCycle.bills;
    const currentSplitPeople =
      bill.splitCount && bill.splitCount > 0 ? bill.splitCount : memberCount;
    let newCollected = bill.collectedPerPerson;

    if (newSplitCount !== currentSplitPeople && newSplitCount > 0) {
      const newExactSplit = bill.totalAmount / newSplitCount;
      newCollected = Math.ceil(newExactSplit / 5) * 5;
    }

    setCurrentCycle((prev) => ({
      ...prev,
      bills: prev.bills.map((b) =>
        b.id === billId
          ? { ...b, splitCount: newSplitCount, collectedPerPerson: newCollected }
          : b
      ),
    }));

    startTransition(async () => {
      try {
        await updateUtilityBill(billId, {
          name: bill.name,
          billType: bill.billType as 'FIXED' | 'VARIABLE',
          totalAmount: bill.totalAmount,
          collectedPerPerson: newCollected,
          splitCount: newSplitCount,
        });
      } catch {
        setCurrentCycle((prev) => ({
          ...prev,
          bills: previousBills,
        }));
        showToast('Failed to update bill split. Reverted.', 'error');
      }
    });
  };

  // Update Member Room Rent & Paid Amount
  const handleUpdateBilling = (
    memberBillingId: string,
    field: 'roomRent' | 'paidAmount',
    value: number
  ) => {
    const previousBillings = currentCycle.memberBillings;
    const mb = previousBillings.find((b) => b.id === memberBillingId);
    if (!mb) return;

    setCurrentCycle((prev) => ({
      ...prev,
      memberBillings: prev.memberBillings.map((b) =>
        b.id === memberBillingId ? { ...b, [field]: value } : b
      ),
    }));

    startTransition(async () => {
      try {
        await updateMemberBilling(memberBillingId, {
          roomRent: field === 'roomRent' ? value : mb.roomRent,
          paidAmount: field === 'paidAmount' ? value : mb.paidAmount,
        });
      } catch {
        setCurrentCycle((prev) => ({
          ...prev,
          memberBillings: previousBillings,
        }));
        showToast('Failed to update billing. Reverted.', 'error');
      }
    });
  };

  // Quick 1-Tap Mark Fully Paid
  const handleQuickFullPay = (mb: MemberBilling, totalDue: number) => {
    const previousBillings = currentCycle.memberBillings;

    setCurrentCycle((prev) => ({
      ...prev,
      memberBillings: prev.memberBillings.map((b) =>
        b.id === mb.id ? { ...b, paidAmount: totalDue } : b
      ),
    }));

    startTransition(async () => {
      try {
        await quickSetMemberPayment(mb.id, totalDue);
        showToast(`৳${Math.round(totalDue)} recorded for ${mb.member.name}! 🎉`, 'success');
      } catch {
        setCurrentCycle((prev) => ({
          ...prev,
          memberBillings: previousBillings,
        }));
        showToast('Failed to record payment. Reverted.', 'error');
      }
    });
  };

  // Quick 1-Tap Reset Payment
  const handleQuickResetPay = (mb: MemberBilling) => {
    const previousBillings = currentCycle.memberBillings;

    setCurrentCycle((prev) => ({
      ...prev,
      memberBillings: prev.memberBillings.map((b) =>
        b.id === mb.id ? { ...b, paidAmount: 0 } : b
      ),
    }));

    startTransition(async () => {
      try {
        await quickSetMemberPayment(mb.id, 0);
        showToast(`Reset payment for ${mb.member.name}`, 'info');
      } catch {
        setCurrentCycle((prev) => ({
          ...prev,
          memberBillings: previousBillings,
        }));
        showToast('Failed to reset payment. Reverted.', 'error');
      }
    });
  };

  // Create new Month
  const handleCreateMonth = async () => {
    startTransition(async () => {
      try {
        await createBillingCycle(selectedYear, selectedMonth);
        setNewMonthModalOpen(false);
        showToast('নতুন মাসের বিলিং সাইকেল সফলভাবে তৈরি হয়েছে! 📅', 'success');
        router.push(`/?year=${selectedYear}&month=${selectedMonth}`, { scroll: false });
        router.refresh();
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : 'নতুন মাস তৈরি করতে ব্যর্থ', 'error');
      }
    });
  };

  // Toggle Cycle Lock (Close Month / Reopen Month - Admin Only)
  const handleToggleCycleLock = async () => {
    if (!isAdmin) {
      setPinModalOpen(true);
      return;
    }
    const actionText = currentCycle.isClosed ? 'পুনরায় আনলক' : 'সমাপ্ত ও লক';
    if (!confirm(`আপনি কি "${currentCycle.name}" বিলিং সাইকেল ${actionText} করতে চান?`)) return;

    startTransition(async () => {
      try {
        const updated = await toggleCycleLock(currentCycle.id);
        setCurrentCycle((prev) => ({
          ...prev,
          isClosed: updated.isClosed,
        }));
        showToast(
          updated.isClosed
            ? `"${currentCycle.name}" সফলভাবে সমাপ্ত ও সংরক্ষিত (Archived) করা হয়েছে! 🔒`
            : `"${currentCycle.name}" পুনরায় আনলক করা হয়েছে! 🔓`,
          'success'
        );
        router.refresh();
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : 'সাইকেল লক/আনলক করতে ব্যর্থ', 'error');
      }
    });
  };

  // Important Notes Handlers (Public to all roommates)
  const handleCopyContact = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedNoteId(id);
    showToast('Phone number copied to clipboard! 📋', 'success');
    setTimeout(() => {
      setCopiedNoteId(null);
    }, 2000);
  };

  const handleOpenAddNote = () => {
    setEditingNoteId(null);
    setNoteTitle('');
    setNoteContact('');
    setNoteDetails('');
    setNoteCategory('CONTACT');
    setNoteModalOpen(true);
  };

  const handleOpenEditNote = (note: ImportantNote) => {
    setEditingNoteId(note.id);
    setNoteTitle(note.title);
    setNoteContact(note.contactNumber || '');
    setNoteDetails(note.details || '');
    setNoteCategory(note.category || 'CONTACT');
    setNoteModalOpen(true);
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim()) {
      showToast('Please enter a note title', 'error');
      return;
    }

    startTransition(async () => {
      try {
        if (editingNoteId) {
          const updated = await updateImportantNote(editingNoteId, {
            title: noteTitle,
            contactNumber: noteContact,
            details: noteDetails,
            category: noteCategory,
          });
          setImportantNotes((prev) =>
            prev.map((n) => (n.id === editingNoteId ? updated : n))
          );
          showToast('Note updated successfully!', 'success');
        } else {
          const created = await addImportantNote({
            title: noteTitle,
            contactNumber: noteContact,
            details: noteDetails,
            category: noteCategory,
          });
          setImportantNotes((prev) => [created, ...prev]);
          showToast('New note saved!', 'success');
        }
        setNoteModalOpen(false);
      } catch {
        showToast('Failed to save note', 'error');
      }
    });
  };

  const handleDeleteNote = async (id: string, title: string) => {
    if (!confirm(`Are you sure you want to delete "${title}"?`)) return;

    startTransition(async () => {
      try {
        await deleteImportantNote(id);
        setImportantNotes((prev) => prev.filter((n) => n.id !== id));
        showToast(`Note "${title}" removed`, 'info');
      } catch {
        showToast('Failed to delete note', 'error');
      }
    });
  };

  // House Rent & Utility Bill Outgoing Payments Handlers (Public to all roommates)
  const handleOpenHouseRentModal = () => {
    setHouseRentNoteInput(currentCycle.houseRentPaidNote || '');
    setHouseRentModalOpen(true);
  };

  const handleSaveHouseRentPayment = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      try {
        const updated = await toggleHouseRentPayment(
          currentCycle.id,
          true,
          houseRentNoteInput
        );
        setCurrentCycle((prev) => ({
          ...prev,
          houseRentPaid: updated.houseRentPaid,
          houseRentPaidAt: updated.houseRentPaidAt,
          houseRentPaidNote: updated.houseRentPaidNote,
        }));
        setHouseRentModalOpen(false);
        showToast('House rent marked as paid! 🏠✅', 'success');
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : 'Failed to update house rent', 'error');
      }
    });
  };

  const handleMarkHouseRentUnpaid = () => {
    if (!confirm('Mark house rent as unpaid/due to landlord?')) return;

    startTransition(async () => {
      try {
        const updated = await toggleHouseRentPayment(currentCycle.id, false);
        setCurrentCycle((prev) => ({
          ...prev,
          houseRentPaid: updated.houseRentPaid,
          houseRentPaidAt: updated.houseRentPaidAt,
          houseRentPaidNote: updated.houseRentPaidNote,
        }));
        showToast('House rent marked as unpaid / pending', 'info');
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : 'Failed to update house rent', 'error');
      }
    });
  };

  const handleToggleUtilityBill = (billId: string, newStatus: boolean) => {
    startTransition(async () => {
      try {
        const updated = await toggleUtilityBillPayment(billId, newStatus);
        setCurrentCycle((prev) => ({
          ...prev,
          bills: prev.bills.map((b) =>
            b.id === billId
              ? {
                  ...b,
                  isPaid: updated.isPaid,
                  paidAt: updated.paidAt,
                  paidNote: updated.paidNote,
                }
              : b
          ),
        }));
        showToast(newStatus ? 'Bill marked as paid! ✅' : 'Bill marked as pending', 'info');
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : 'Failed to update bill payment', 'error');
      }
    });
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 pb-28 sm:pb-16">
      {/* PWA Service Worker & Online/Offline Status Indicator */}
      <PwaRegister />

      {/* Top Header & Navigation */}
      <Header
        currentCycle={currentCycle}
        initialCycles={initialCycles}
        isAdmin={isAdmin}
        isMealManager={isMealManager}
        activeTab={activeTab}
        totalDuesPending={totalDuesPending}
        memberCount={memberCount}
        importantNotesCount={importantNotes.length}
        onTabChange={handleTabSwitch}
        onSelectCycle={handleSelectCycle}
        onOpenMobileDrawer={() => setMobileDrawerOpen(true)}
        onOpenMobileCycleModal={() => setMobileCycleModalOpen(true)}
        onOpenNewMonthModal={() => setNewMonthModalOpen(true)}
        onToggleCycleLock={handleToggleCycleLock}
        onOpenPinModal={() => setPinModalOpen(true)}
        onOpenChangePinModal={() => setChangePinModalOpen(true)}
        onLock={handleLock}
      />

      {/* Main Content Area */}
      <main className="max-w-5xl mx-auto px-3 sm:px-6 pt-4 sm:pt-6 space-y-4 sm:space-y-6">
        {/* Archive Lock Notice Banner */}
        {currentCycle.isClosed && (
          <div className="bg-amber-50/90 border border-amber-200 rounded-2xl p-4 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold text-lg shrink-0">
                🔒
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="text-sm font-bold text-amber-950 truncate">
                    {currentCycle.name} — সমাপ্ত ও সংরক্ষিত সাইকেল (Archived)
                  </h4>
                  <span className="px-2 py-0.5 rounded-md bg-amber-200/80 text-amber-900 font-bold text-[10px]">
                    রিড-অনলি মোড
                  </span>
                </div>
                <p className="text-xs text-amber-800/80 mt-0.5 leading-relaxed">
                  এই মাসের সকল বাড়িভাড়া, ইউটিলিটি বিল ও মিল খাতার হিসাব সম্পন্ন হয়েছে। অতীত হিসাব অবিকল রাখতে পরিবর্তন লক রাখা হয়েছে।
                </p>
              </div>
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={handleToggleCycleLock}
                disabled={isPending}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 transition-colors shadow-2xs cursor-pointer shrink-0 self-end sm:self-center"
              >
                পুনরায় আনলক করুন 🔓
              </button>
            )}
          </div>
        )}

        {/* Tab 1: Daily Meal & Bazaar Tracker */}
        {activeTab === 'meals' && (
          <MealsTab
            currentCycle={currentCycle}
            isAdmin={isAdmin && !currentCycle.isClosed}
            isMealManager={isMealManager && !currentCycle.isClosed}
            onOpenPinModal={() => setPinModalOpen(true)}
            onUpdateMealPeriod={handleUpdateMealPeriod}
            onShowToast={showToast}
            activeSubView={mealSubView}
            onSubViewChange={setMealSubView}
          />
        )}

        {/* Tab 2: Member Dues & Collection */}
        {activeTab === 'dues' && (
          <DuesTab
            currentCycle={currentCycle}
            totalUtilitySharePerMember={totalUtilitySharePerMember}
            isAdmin={isAdmin && !currentCycle.isClosed}
            onUpdateBilling={handleUpdateBilling}
            onQuickFullPay={handleQuickFullPay}
            onQuickResetPay={handleQuickResetPay}
            onNavigateToMembers={() => handleTabSwitch('members')}
            onShowToast={showToast}
          />
        )}

        {/* Tab 3: Utility Bills & Outgoing Payouts Tracker */}
        {activeTab === 'utilities' && (
          <BillsTab
            currentCycle={currentCycle}
            memberCount={memberCount}
            totalRoomRent={totalRoomRent}
            totalPaidOutExpenses={totalPaidOutExpenses}
            totalMessExpenses={totalMessExpenses}
            totalRemainingExpensesToPay={totalRemainingExpensesToPay}
            totalPaidBillsCount={totalPaidBillsCount}
            totalGuestContributions={totalGuestContributions}
            isAdmin={isAdmin && !currentCycle.isClosed}
            onOpenHouseRentModal={handleOpenHouseRentModal}
            onMarkHouseRentUnpaid={handleMarkHouseRentUnpaid}
            onOpenAddBillModal={() => setBillModalOpen(true)}
            onOpenPinModal={() => setPinModalOpen(true)}
            onUpdateBillSplitCount={handleUpdateBillSplitCount}
            onUpdateCollectedAmount={handleUpdateCollectedAmount}
            onToggleUtilityBill={handleToggleUtilityBill}
            onDeleteBill={handleDeleteBill}
          />
        )}

        {/* Tab 3: Roommates Directory */}
        {activeTab === 'members' && (
          <MembersTab
            members={members}
            currentCycle={currentCycle}
            isAdmin={isAdmin}
            isPending={isPending}
            newMemberName={newMemberName}
            newMemberPhone={newMemberPhone}
            memberError={memberError}
            setNewMemberName={setNewMemberName}
            setNewMemberPhone={setNewMemberPhone}
            onAddMember={handleAddMember}
            onDeleteMember={handleDeleteMember}
            onUpdateMember={handleUpdateMember}
            onSetMealManager={handleSetMealManager}
            onOpenPinModal={() => setPinModalOpen(true)}
          />
        )}

        {/* Tab 5: Important Contacts & Notes */}
        {activeTab === 'notes' && (
          <NotesTab
            importantNotes={importantNotes}
            copiedNoteId={copiedNoteId}
            onOpenAddNote={handleOpenAddNote}
            onOpenEditNote={handleOpenEditNote}
            onDeleteNote={handleDeleteNote}
            onCopyContact={handleCopyContact}
          />
        )}
      </main>

      {/* Mobile Slide-Over Drawer (☰) */}
      <MobileDrawer
        isOpen={mobileDrawerOpen}
        onClose={() => setMobileDrawerOpen(false)}
        activeTab={activeTab}
        onTabChange={handleTabSwitch}
        currentCycle={currentCycle}
        totalDuesPending={totalDuesPending}
        netUtilityAdjustment={netUtilityAdjustment}
        memberCount={memberCount}
        importantNotesCount={importantNotes.length}
        isAdmin={isAdmin}
        onOpenMobileCycleModal={() => {
          setMobileDrawerOpen(false);
          setMobileCycleModalOpen(true);
        }}
        onOpenPinModal={() => {
          setMobileDrawerOpen(false);
          setPinModalOpen(true);
        }}
        onOpenChangePinModal={() => {
          setMobileDrawerOpen(false);
          setChangePinModalOpen(true);
        }}
        onLock={() => {
          setMobileDrawerOpen(false);
          handleLock();
        }}
      />

      {/* Mobile Month Cycle Selector Bottom Sheet */}
      <MobileCycleModal
        isOpen={mobileCycleModalOpen}
        onClose={() => setMobileCycleModalOpen(false)}
        currentCycle={currentCycle}
        initialCycles={initialCycles}
        isAdmin={isAdmin}
        onSelectCycle={handleSelectCycle}
        onOpenNewMonthModal={() => {
          setMobileCycleModalOpen(false);
          setNewMonthModalOpen(true);
        }}
        onToggleCycleLock={handleToggleCycleLock}
      />

      {/* Add Utility Bill Modal */}
      <BillModal
        isOpen={billModalOpen}
        onClose={() => setBillModalOpen(false)}
        onSubmit={handleAddBill}
        isPending={isPending}
        newBillName={newBillName}
        setNewBillName={setNewBillName}
        newBillType={newBillType}
        setNewBillType={setNewBillType}
        newBillAmount={newBillAmount}
        newBillCollected={newBillCollected}
        setNewBillCollected={setNewBillCollected}
        newBillSplitCount={newBillSplitCount}
        memberCount={memberCount}
        onAmountChange={handleBillAmountChange}
        onSplitCountChange={handleSplitCountChange}
      />

      {/* New Month Cycle Modal */}
      <NewMonthModal
        isOpen={newMonthModalOpen}
        onClose={() => setNewMonthModalOpen(false)}
        initialCycles={initialCycles}
        selectedYear={selectedYear}
        setSelectedYear={setSelectedYear}
        selectedMonth={selectedMonth}
        setSelectedMonth={setSelectedMonth}
        onCreateMonth={handleCreateMonth}
        isPending={isPending}
      />

      {/* Admin Unlock Modal */}
      <PinModal
        isOpen={pinModalOpen}
        onClose={() => {
          setPinModalOpen(false);
          setPinError('');
          setPinInput('');
        }}
        pinInput={pinInput}
        setPinInput={setPinInput}
        pinError={pinError}
        onUnlock={handleUnlock}
        isPending={isPending}
      />

      {/* Admin Change PIN Modal */}
      <ChangePinModal
        isOpen={changePinModalOpen}
        onClose={() => {
          setChangePinModalOpen(false);
          setChangePinError('');
          setCurrentPinInput('');
          setNewPinInput('');
          setConfirmPinInput('');
        }}
        currentPinInput={currentPinInput}
        setCurrentPinInput={setCurrentPinInput}
        newPinInput={newPinInput}
        setNewPinInput={setNewPinInput}
        confirmPinInput={confirmPinInput}
        setConfirmPinInput={setConfirmPinInput}
        changePinError={changePinError}
        changePinSuccess={changePinSuccess}
        onChangePin={handleChangePin}
        isPending={isPending}
      />

      {/* Add / Edit Contact Note Modal */}
      <NoteModal
        isOpen={noteModalOpen}
        onClose={() => setNoteModalOpen(false)}
        editingNoteId={editingNoteId}
        noteTitle={noteTitle}
        setNoteTitle={setNoteTitle}
        noteContact={noteContact}
        setNoteContact={setNoteContact}
        noteDetails={noteDetails}
        setNoteDetails={setNoteDetails}
        noteCategory={noteCategory}
        setNoteCategory={setNoteCategory}
        onSaveNote={handleSaveNote}
        isPending={isPending}
      />

      {/* House Rent Paid Modal */}
      <HouseRentModal
        isOpen={houseRentModalOpen}
        onClose={() => setHouseRentModalOpen(false)}
        cycleName={currentCycle.name}
        totalRoomRent={totalRoomRent}
        houseRentNoteInput={houseRentNoteInput}
        setHouseRentNoteInput={setHouseRentNoteInput}
        onSaveHouseRentPayment={handleSaveHouseRentPayment}
        isPending={isPending}
      />

            {/* Modern Fintech Pro: Mobile Floating Bottom Navigation Dock */}
      <FloatingDock
        activeTab={activeTab}
        totalDuesPending={totalDuesPending}
        onTabChange={handleTabSwitch}
        onQuickAction={() => setQuickActionSheetOpen(true)}
      />

      {/* Modern Fintech Pro: Center FAB Quick Action Sheet */}
      <QuickActionSheet
        isOpen={quickActionSheetOpen}
        onClose={() => setQuickActionSheetOpen(false)}
        onAddBazar={() => {
          if (currentCycle.isClosed) {
            showToast('এই সাইকেলটি সংরক্ষিত (Archived)। বাজার খরচ লিখতে প্রথমে সাইকেল আনলক করুন।', 'info');
            return;
          }
          setMealSubView('daily');
          handleTabSwitch('meals');
        }}
        onRecordMeal={() => {
          if (currentCycle.isClosed) {
            showToast('এই সাইকেলটি সংরক্ষিত (Archived)। মিল পরিবর্তন করতে প্রথমে সাইকেল আনলক করুন।', 'info');
            return;
          }
          setMealSubView('daily');
          handleTabSwitch('meals');
        }}
        onAddDeposit={() => {
          setMealSubView('balances');
          handleTabSwitch('meals');
        }}
        onAddBill={() => {
          if (currentCycle.isClosed) {
            showToast('এই সাইকেলটি সংরক্ষিত (Archived)। বিল যোগ করতে প্রথমে সাইকেল আনলক করুন।', 'info');
            return;
          }
          handleTabSwitch('utilities');
          if (!isAdmin) {
            showToast('নতুন বিল যোগ করতে অ্যাডমিন পিন দিয়ে আনলক করুন 🔒', 'info');
            setPinModalOpen(true);
            return;
          }
          setBillModalOpen(true);
        }}
        onAddNote={handleOpenAddNote}
      />

      {/* Non-blocking Toast Alerts */}
      <Toast toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
