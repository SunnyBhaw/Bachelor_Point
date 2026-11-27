'use client';

import {
  Users,
  CheckCircle2,
  Phone,
  Check,
  RotateCcw,
  CreditCard,
  AlertCircle,
  Wallet,
} from 'lucide-react';
import { BillingCycle, MemberBilling } from '../types';
import AccessibleTaka from '../AccessibleTaka';
import {
  WhatsAppIcon,
  formatWhatsAppNumber,
  isValidWhatsAppNumber,
  buildWhatsAppReminderMessage,
  buildWhatsAppReceiptMessage,
} from '@/lib/whatsapp';

interface DuesTabProps {
  currentCycle: BillingCycle;
  totalUtilitySharePerMember: number;
  isAdmin: boolean;
  onUpdateBilling: (billingId: string, field: 'roomRent' | 'paidAmount', value: number) => void;
  onQuickFullPay: (mb: MemberBilling, totalDue: number) => void;
  onQuickResetPay: (mb: MemberBilling) => void;
  onNavigateToMembers: () => void;
  onShowToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export default function DuesTab({
  currentCycle,
  totalUtilitySharePerMember,
  isAdmin,
  onUpdateBilling,
  onQuickFullPay,
  onQuickResetPay,
  onNavigateToMembers,
  onShowToast,
}: DuesTabProps) {
  const memberBillings = currentCycle.memberBillings || [];

  const handleSendWhatsAppReminder = (mb: MemberBilling, totalDue: number, balance: number) => {
    if (!isValidWhatsAppNumber(mb.member.phone)) {
      onShowToast(`Cannot send WhatsApp: ${mb.member.name}'s phone number is invalid.`, 'error');
      return;
    }
    const phone = formatWhatsAppNumber(mb.member.phone);
    const msg = buildWhatsAppReminderMessage({
      memberName: mb.member.name,
      cycleName: currentCycle.name,
      roomRent: mb.roomRent,
      utilityShare: totalUtilitySharePerMember,
      totalDue,
      paidAmount: mb.paidAmount,
      balance,
    });

    if (typeof window !== 'undefined' && navigator?.clipboard) {
      navigator.clipboard.writeText(msg).catch(() => {});
    }

    const url = `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    onShowToast(`Opening WhatsApp reminder for ${mb.member.name}! 💬 (Text copied to clipboard)`, 'success');
  };

  const handleSendWhatsAppReceipt = (mb: MemberBilling, totalDue: number) => {
    if (!isValidWhatsAppNumber(mb.member.phone)) {
      onShowToast(`Cannot send WhatsApp: ${mb.member.name}'s phone number is invalid.`, 'error');
      return;
    }
    const phone = formatWhatsAppNumber(mb.member.phone);
    const msg = buildWhatsAppReceiptMessage({
      memberName: mb.member.name,
      cycleName: currentCycle.name,
      roomRent: mb.roomRent,
      utilityShare: totalUtilitySharePerMember,
      totalDue,
      paidAmount: mb.paidAmount,
    });

    if (typeof window !== 'undefined' && navigator?.clipboard) {
      navigator.clipboard.writeText(msg).catch(() => {});
    }

    const url = `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    onShowToast(`Opening WhatsApp receipt for ${mb.member.name}! 🧾 (Text copied to clipboard)`, 'success');
  };

  // Context-Aware Dues Metrics for Top Summary Cards
  const totalCollected = memberBillings.reduce((acc, mb) => acc + mb.paidAmount, 0);
  const totalExpected = memberBillings.reduce(
    (acc, mb) => acc + mb.roomRent + totalUtilitySharePerMember,
    0
  );
  const totalRemaining = Math.max(0, totalExpected - totalCollected);
  const unpaidCount = memberBillings.filter(
    (mb) => mb.roomRent + totalUtilitySharePerMember - mb.paidAmount > 0
  ).length;

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* 1. Dues Context Summary Cards (Feature 1 & Feature 2) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Card 1: Expected Collection */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs relative overflow-hidden group">
          <div className="flex items-center justify-between pb-1">
            <span className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-indigo-600" />
              মোট পাওনা (Expected)
            </span>
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              ৳{Math.round(totalExpected)}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1 truncate">
            {memberBillings.length} জন রুমমেটের সর্বমোট
          </p>
        </div>

        {/* Card 2: Total Collected */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs relative overflow-hidden group">
          <div className="flex items-center justify-between pb-1">
            <span className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              মোট আদায়কৃত (Collected)
            </span>
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-2xl sm:text-3xl font-black text-emerald-600 tracking-tight">
              ৳{Math.round(totalCollected)}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1 truncate">
            {memberBillings.length - unpaidCount} জন সম্পূর্ণ পরিশোধ করেছেন
          </p>
        </div>

        {/* Card 3: Remaining Due */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs relative overflow-hidden group">
          <div className="flex items-center justify-between pb-1">
            <span className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
              মোট বকেয়া (Due)
            </span>
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-2xl sm:text-3xl font-black text-rose-600 tracking-tight">
              ৳{Math.round(totalRemaining)}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1 truncate">
            {unpaidCount} জনের বকেয়া রয়েছে
          </p>
        </div>

        {/* Card 4: Utility Share / Person */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs relative overflow-hidden group">
          <div className="flex items-center justify-between pb-1">
            <span className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
              <Wallet className="w-3.5 h-3.5 text-sky-600" />
              বিল শেয়ার / ব্যক্তি
            </span>
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              ৳{Math.round(totalUtilitySharePerMember)}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1 truncate">
            {currentCycle.bills.length} টি ইউটিলিটি বিলের ভাগ
          </p>
        </div>
      </div>

      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-1">
        <div>
          <h2 className="text-lg font-bold text-slate-900">সদস্যদের ভাড়া ও বিল খাতা</h2>
          <p className="text-xs text-slate-500">
            রুম ভাড়া + ইউটিলিটি বিল শেয়ার (৳{Math.round(totalUtilitySharePerMember)}) = মোট প্রদেয়
          </p>
        </div>
      </div>

      {memberBillings.length === 0 ? (
        <div className="bg-white rounded-xl border border-dashed border-slate-300 p-10 text-center">
          <Users className="w-12 h-12 text-slate-400 mx-auto mb-3" />
          <h3 className="font-bold text-slate-800 text-base">No members registered yet</h3>
          <p className="text-sm text-slate-500 mt-1 mb-4">
            Add members in the Members tab to start managing dues.
          </p>
          <button
            type="button"
            onClick={onNavigateToMembers}
            className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-semibold hover:bg-indigo-700 cursor-pointer"
          >
            Go to Members
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="divide-y divide-slate-100">
            {memberBillings.map((mb) => {
              const totalDue = mb.roomRent + totalUtilitySharePerMember;
              const balance = totalDue - mb.paidAmount;
              const isPaid = balance <= 0 && totalDue > 0;
              const isPartial = balance > 0 && mb.paidAmount > 0;

              return (
                <div
                  key={mb.id}
                  className="p-4 sm:p-5 hover:bg-slate-50/60 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  {/* Member Info */}
                  <div className="min-w-[170px]">
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-slate-900 text-base">{mb.member.name}</h3>
                      {isPaid && (
                        <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded-full font-bold">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Paid
                        </span>
                      )}
                      {isPartial && (
                        <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 bg-amber-100 text-amber-800 rounded-full font-bold">
                          Partial
                        </span>
                      )}
                      {!isPaid && !isPartial && totalDue > 0 && (
                        <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 bg-rose-100 text-rose-800 rounded-full font-bold">
                          Unpaid
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 mt-1">
                      <div className="flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5 text-slate-400" />
                        <a
                          href={`tel:${mb.member.phone}`}
                          className="hover:text-indigo-600 hover:underline"
                        >
                          {mb.member.phone}
                        </a>
                      </div>
                      {isValidWhatsAppNumber(mb.member.phone) && (
                        <a
                          href={`https://wa.me/${formatWhatsAppNumber(mb.member.phone)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={`Chat with ${mb.member.name} on WhatsApp`}
                          className="p-1 text-[#25D366] hover:bg-emerald-50 rounded-md transition-colors"
                        >
                          <WhatsAppIcon className="w-3.5 h-3.5 fill-current" />
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Financial Breakup & Inputs */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1 items-center">
                    {/* Room Rent */}
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Room Rent (৳)
                      </label>
                      {isAdmin ? (
                        <input
                          key={`rent-${mb.id}-${mb.roomRent}`}
                          type="number"
                          defaultValue={mb.roomRent === 0 ? '' : mb.roomRent}
                          placeholder="0"
                          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                          onBlur={(e) => {
                            const val = parseFloat(e.target.value) || 0;
                            if (val !== mb.roomRent) {
                              onUpdateBilling(mb.id, 'roomRent', val);
                            }
                          }}
                          className="w-full px-3 py-1.5 text-sm font-semibold rounded-lg border border-slate-200 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-hidden bg-slate-50/50"
                        />
                      ) : (
                        <div className="px-3 py-1.5 text-sm font-semibold rounded-lg bg-slate-50 text-slate-800 border border-slate-200">
                          ৳{mb.roomRent || 0}
                        </div>
                      )}
                    </div>

                    {/* Utility Share */}
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Utility Share (৳)
                      </label>
                      <div className="px-3 py-1.5 text-sm font-semibold rounded-lg bg-slate-100 text-slate-700 border border-slate-200">
                        ৳{Math.round(totalUtilitySharePerMember)}
                      </div>
                    </div>

                    {/* Total Due */}
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Total Due (৳)
                      </label>
                      <div className="px-3 py-1.5 text-sm font-bold text-slate-900 bg-slate-100 rounded-lg border border-slate-200">
                        ৳{Math.round(totalDue)}
                      </div>
                    </div>

                    {/* Paid Amount */}
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Paid Amount (৳)
                      </label>
                      {isAdmin ? (
                        <input
                          key={`paid-${mb.id}-${mb.paidAmount}`}
                          type="number"
                          defaultValue={mb.paidAmount === 0 ? '' : mb.paidAmount}
                          placeholder="0"
                          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                          onBlur={(e) => {
                            const val = parseFloat(e.target.value) || 0;
                            if (val !== mb.paidAmount) {
                              onUpdateBilling(mb.id, 'paidAmount', val);
                            }
                          }}
                          className="w-full px-3 py-1.5 text-sm font-semibold rounded-lg border border-slate-200 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-hidden bg-white text-emerald-700 font-mono"
                        />
                      ) : (
                        <div className="px-3 py-1.5 text-sm font-bold rounded-lg bg-slate-50 text-emerald-700 border border-slate-200 font-mono">
                          ৳{mb.paidAmount || 0}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Balance Due & 1-Tap Quick Actions */}
                  <div className="flex items-center justify-between md:justify-end gap-3 pt-2 md:pt-0 border-t md:border-t-0 border-slate-100">
                    <div className="text-right">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">
                        {balance > 0 ? 'বকেয়া (Due)' : balance < 0 ? 'অগ্রিম জমা (Advance)' : 'পরিশোধিত (Paid)'}
                      </span>
                      <span
                        className={`text-base font-extrabold ${
                          balance > 0
                            ? 'text-rose-600'
                            : balance < 0
                            ? 'text-blue-600'
                            : 'text-emerald-600'
                        }`}
                      >
                        {balance < 0 ? (
                          <span>+৳{Math.abs(Math.round(balance))} (জমা)</span>
                        ) : (
                          <AccessibleTaka amount={balance} />
                        )}
                      </span>
                    </div>

                    {/* Action Buttons: Strictly Admin Only */}
                    {isAdmin && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        {balance > 0 && (
                          <button
                            type="button"
                            onClick={() => handleSendWhatsAppReminder(mb, totalDue, balance)}
                            title={`Send 1-Tap WhatsApp Dues Reminder to ${mb.member.name}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[#25D366] hover:bg-[#1EBE5D] active:scale-95 text-white rounded-xl shadow-xs transition-all cursor-pointer touch-manipulation whitespace-nowrap"
                          >
                            <WhatsAppIcon className="w-3.5 h-3.5 fill-current" />
                            <span>Remind</span>
                          </button>
                        )}

                        {isPaid && (
                          <button
                            type="button"
                            onClick={() => handleSendWhatsAppReceipt(mb, totalDue)}
                            title={`Send WhatsApp Payment Receipt to ${mb.member.name}`}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 rounded-xl transition-all active:scale-95 cursor-pointer touch-manipulation whitespace-nowrap"
                          >
                            <WhatsAppIcon className="w-3.5 h-3.5 fill-emerald-600" />
                            <span>Receipt</span>
                          </button>
                        )}

                        {/* Admin Specific Actions */}
                        {balance > 0 && (
                          <button
                            type="button"
                            onClick={() => onQuickFullPay(mb, totalDue)}
                            title="Mark as 100% Fully Paid"
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-xs transition-colors cursor-pointer touch-manipulation whitespace-nowrap active:scale-95"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Mark Full</span>
                          </button>
                        )}
                        {mb.paidAmount > 0 && (
                          <button
                            type="button"
                            onClick={() => onQuickResetPay(mb)}
                            title="Reset payment to 0"
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
