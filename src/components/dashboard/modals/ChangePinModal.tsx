'use client';

import React, { useState } from 'react';
import { KeyRound, AlertCircle, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { banglaToAsciiDigits } from '@/lib/banglaUtils';

interface ChangePinModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentPinInput: string;
  setCurrentPinInput: (v: string) => void;
  newPinInput: string;
  setNewPinInput: (v: string) => void;
  confirmPinInput: string;
  setConfirmPinInput: (v: string) => void;
  changePinError: string;
  changePinSuccess: boolean;
  onChangePin: (e: React.FormEvent) => void;
  isPending: boolean;
}

export default function ChangePinModal({
  isOpen,
  onClose,
  currentPinInput,
  setCurrentPinInput,
  newPinInput,
  setNewPinInput,
  confirmPinInput,
  setConfirmPinInput,
  changePinError,
  changePinSuccess,
  onChangePin,
  isPending,
}: ChangePinModalProps) {
  const [showPin, setShowPin] = useState(false);

  const handleClose = React.useCallback(() => {
    setShowPin(false);
    onClose();
  }, [onClose]);

  React.useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handleClose]);

  if (!isOpen) return null;

  const isMismatch = newPinInput && confirmPinInput && newPinInput !== confirmPinInput;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="change-pin-modal-title"
        className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-100 animate-in fade-in zoom-in-95 duration-150"
      >
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h3 id="change-pin-modal-title" className="text-base font-bold text-slate-900">
                অ্যাডমিন পিন পরিবর্তন
              </h3>
              <p className="text-xs text-slate-500">মাস্টার সিকিউরিটি পিন আপডেট করুন</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center text-sm font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>

        <form onSubmit={onChangePin} className="space-y-3.5 pt-4">
          {changePinError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {changePinError}
            </div>
          )}

          {changePinSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              পিন সফলভাবে আপডেট হয়েছে!
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              বর্তমান পিন (Current PIN)
            </label>
            <input
              type={showPin ? 'text' : 'password'}
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={8}
              placeholder="e.g. 1234"
              value={currentPinInput}
              onChange={(e) => setCurrentPinInput(banglaToAsciiDigits(e.target.value).replace(/\D/g, ''))}
              className="w-full text-center text-lg tracking-widest font-mono font-bold py-2 px-3 rounded-xl border border-slate-200 focus:border-indigo-500 outline-hidden bg-slate-50"
              required
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold text-slate-700">
                নতুন পিন (New PIN - ৪ থেকে ৮ সংখ্যা)
              </label>
              <button
                type="button"
                onClick={() => setShowPin(!showPin)}
                className="text-[11px] text-indigo-600 hover:text-indigo-800 flex items-center gap-1 font-medium cursor-pointer"
              >
                {showPin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {showPin ? 'লুকান' : 'দেখান'}
              </button>
            </div>
            <input
              type={showPin ? 'text' : 'password'}
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={8}
              placeholder="e.g. 5678"
              value={newPinInput}
              onChange={(e) => setNewPinInput(banglaToAsciiDigits(e.target.value).replace(/\D/g, ''))}
              className="w-full text-center text-lg tracking-widest font-mono font-bold py-2 px-3 rounded-xl border border-slate-200 focus:border-indigo-500 outline-hidden bg-slate-50"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              নতুন পিন নিশ্চিত করুন (Confirm New PIN)
            </label>
            <input
              type={showPin ? 'text' : 'password'}
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={8}
              placeholder="e.g. 5678"
              value={confirmPinInput}
              onChange={(e) => setConfirmPinInput(banglaToAsciiDigits(e.target.value).replace(/\D/g, ''))}
              className={`w-full text-center text-lg tracking-widest font-mono font-bold py-2 px-3 rounded-xl border outline-hidden bg-slate-50 ${
                isMismatch ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-indigo-500'
              }`}
              required
            />
            {isMismatch && (
              <p className="text-[11px] text-rose-600 mt-1">নতুন পিন দুটি মেলেনি!</p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              বাতিল
            </button>
            <button
              type="submit"
              disabled={isPending || Boolean(isMismatch) || !currentPinInput || !newPinInput || !confirmPinInput}
              className="px-5 py-2.5 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition-all shadow-md shadow-indigo-100 disabled:opacity-50 cursor-pointer"
            >
              পিন সংরক্ষণ করুন
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
