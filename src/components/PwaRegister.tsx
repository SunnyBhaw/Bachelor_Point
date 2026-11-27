'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { WifiOff, Wifi } from 'lucide-react';

function subscribeOnline(callback: () => void) {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}

export default function PwaRegister() {
  const isOnline = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true
  );
  const [showReconnected, setShowReconnected] = useState(false);

  useEffect(() => {
    // Register Service Worker
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js').catch((err) => {
        console.warn('[PWA] Service Worker registration failed:', err);
      });
    }

    let timer: ReturnType<typeof setTimeout> | undefined;
    const handleOnline = () => {
      setShowReconnected(true);
      clearTimeout(timer);
      timer = setTimeout(() => setShowReconnected(false), 3000);
    };

    window.addEventListener('online', handleOnline);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  if (isOnline && !showReconnected) return null;

  return (
    <aside
      aria-label="Network Status"
      role="status"
      aria-live="polite"
      className="fixed top-14 left-1/2 -translate-x-1/2 z-50 pointer-events-none px-4 w-full max-w-md animate-in slide-in-from-top-2 duration-200"
    >
      <div
        className={`pointer-events-auto flex items-center justify-between gap-2 px-3.5 py-2 rounded-2xl shadow-lg border text-xs font-bold ${
          isOnline
            ? 'bg-emerald-600 text-white border-emerald-500 shadow-emerald-600/20'
            : 'bg-slate-900 text-slate-100 border-slate-700 shadow-slate-900/30'
        }`}
      >
        <div className="flex items-center gap-2">
          {isOnline ? (
            <>
              <Wifi className="w-4 h-4 shrink-0 text-white" />
              <span>ইন্টারনেট সংযুক্ত • ডেটা সিঙ্ক হয়েছে (Online)</span>
            </>
          ) : (
            <>
              <WifiOff className="w-4 h-4 shrink-0 text-amber-400" />
              <span>অফলাইন মোড • ডেটা ফোনে সংরক্ষিত হচ্ছে (Offline)</span>
            </>
          )}
        </div>

        {!isOnline && (
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700 shrink-0">
            Auto-Sync
          </span>
        )}
      </div>
    </aside>
  );
}
