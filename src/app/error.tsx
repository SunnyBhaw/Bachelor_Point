'use client';

import { useEffect } from 'react';
import { AlertTriangle, RefreshCw, RotateCcw } from 'lucide-react';

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Safely log error in client console for debugging
    console.error('[Bachelor Point] Application error caught by error boundary:', error);
  }, [error]);

  return (
    <main className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200 shadow-xl p-6 sm:p-8 text-center animate-in fade-in zoom-in-95 duration-200">
        <div className="w-14 h-14 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-rose-100 shadow-xs">
          <AlertTriangle className="w-7 h-7" />
        </div>

        <h1 className="text-xl font-black text-slate-900 mb-1">
          সার্ভারের সাথে সংযোগে সমস্যা হয়েছে
        </h1>
        <p className="text-xs font-semibold text-slate-400 mb-3 uppercase tracking-wider">
          Temporary Server / Database Blip
        </p>

        <p className="text-xs text-slate-600 leading-relaxed mb-6">
          ডাটাবেজ বা নেটওয়ার্কের সাময়িক সংযোগ বিভ্রাট হতে পারে। নিচের বাটনে চাপ দিয়ে তথ্য পুনরায় লোড করার চেষ্টা করুন।
        </p>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => reset()}
            className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white rounded-2xl text-xs font-bold shadow-md shadow-indigo-600/20 transition-all flex items-center justify-center gap-2 cursor-pointer touch-manipulation"
          >
            <RotateCcw className="w-4 h-4 pointer-events-none" />
            <span>পুনরায় চেষ্টা করুন (Try Again)</span>
          </button>

          <button
            type="button"
            onClick={() => window.location.reload()}
            className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 active:bg-slate-300 text-slate-700 rounded-2xl text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer touch-manipulation"
          >
            <RefreshCw className="w-3.5 h-3.5 pointer-events-none" />
            <span>পেজ রিলোড করুন (Reload Page)</span>
          </button>
        </div>

        {process.env.NODE_ENV === 'development' && error?.message && (
          <div className="mt-6 p-3 bg-slate-100 rounded-xl text-left border border-slate-200">
            <p className="text-[10px] font-mono font-bold text-slate-500 uppercase tracking-wider mb-1">
              Dev Diagnostics
            </p>
            <p className="text-xs font-mono text-rose-700 break-all line-clamp-3">
              {error.message}
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
