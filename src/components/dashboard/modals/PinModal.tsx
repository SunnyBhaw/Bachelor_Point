'use client';

import React, { useState } from 'react';
import { Lock, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { banglaToAsciiDigits } from '@/lib/banglaUtils';

interface PinModalProps {
  isOpen: boolean;
  onClose: () => void;
  pinInput: string;
  setPinInput: (v: string) => void;
  pinError: string;
  onUnlock: (e: React.FormEvent) => void;
  isPending: boolean;
}

export default function PinModal({
  isOpen,
  onClose,
  pinInput,
  setPinInput,
  pinError,
  onUnlock,
  isPending,
}: PinModalProps) {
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
        aria-labelledby="pin-modal-title"
        className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-100 animate-in fade-in zoom-in-95 duration-150"
      >
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h3 id="pin-modal-title" className="text-base font-bold text-slate-900">লগইন / আনলক করুন</h3>
              <p className="text-xs text-slate-500">অ্যাডমিন বা মিল ম্যানেজার পিন কোড দিন</p>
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

        <form onSubmit={onUnlock} className="space-y-4 pt-4">
          {pinError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {pinError}
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                ৪-সংখ্যার পিন কোড (4-Digit PIN)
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
              placeholder="••••"
              value={pinInput}
              autoFocus
              onChange={(e) => {
                const normalized = banglaToAsciiDigits(e.target.value).replace(/\D/g, '');
                setPinInput(normalized);
              }}
              className="w-full text-center text-2xl tracking-widest font-mono font-bold py-2.5 px-3 rounded-xl border border-slate-200 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-hidden bg-slate-50"
              required
            />
            <div className="mt-2.5 p-2.5 bg-slate-50 rounded-xl border border-slate-200/80 text-[11px] text-slate-600 space-y-1">
              <div className="flex items-center gap-1.5">
                <span>👑</span>
                <span><strong>অ্যাডমিন পিন:</strong> পুরো মেসের সব কিছু পরিচালনা (ডিফল্ট: 1234)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span>🧑‍🍳</span>
                <span><strong>মিল ম্যানেজার পিন:</strong> শুধু মিল ও বাজার খাতা পরিচালনা (ডিফল্ট: 5678)</span>
              </div>
            </div>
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
              disabled={isPending}
              className="px-5 py-2.5 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition-all shadow-md shadow-indigo-100 disabled:opacity-50 cursor-pointer"
            >
              আনলক করুন
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
