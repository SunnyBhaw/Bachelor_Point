'use client';

import React, { useState } from 'react';
import {
  Users,
  Phone,
  Plus,
  Lock,
  Trash2,
  Edit2,
  AlertCircle,
  ChefHat,
  UserPlus,
  X,
  ShieldCheck,
} from 'lucide-react';
import { Member, BillingCycle } from '../types';
import { WhatsAppIcon, formatWhatsAppNumber, isValidWhatsAppNumber } from '@/lib/whatsapp';

interface MembersTabProps {
  members: Member[];
  currentCycle: BillingCycle;
  isAdmin: boolean;
  isPending: boolean;
  newMemberName: string;
  newMemberPhone: string;
  memberError: string;
  setNewMemberName: (v: string) => void;
  setNewMemberPhone: (v: string) => void;
  onAddMember: (e: React.FormEvent) => void;
  onDeleteMember: (id: string, name: string) => void;
  onUpdateMember: (id: string, name: string, phone: string) => Promise<void>;
  onSetMealManager: (memberId: string | null, pin?: string) => Promise<void>;
  onOpenPinModal: () => void;
}

export default function MembersTab({
  members,
  currentCycle,
  isAdmin,
  isPending,
  newMemberName,
  newMemberPhone,
  memberError,
  setNewMemberName,
  setNewMemberPhone,
  onAddMember,
  onDeleteMember,
  onUpdateMember,
  onSetMealManager,
  onOpenPinModal,
}: MembersTabProps) {
  // Modal states for editing a member
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editError, setEditError] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Modal states for designating meal manager
  const [assigningMember, setAssigningMember] = useState<Member | null>(null);
  const [managerPin, setManagerPin] = useState('');
  const [managerPinError, setManagerPinError] = useState('');
  const [isAssigningManager, setIsAssigningManager] = useState(false);

  // Open Edit Modal
  const handleOpenEdit = (member: Member) => {
    if (!isAdmin) {
      onOpenPinModal();
      return;
    }
    setEditingMember(member);
    setEditName(member.name);
    setEditPhone(member.phone);
    setEditError('');
  };

  // Submit Edit Form
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;
    if (!editName.trim() || !editPhone.trim()) {
      setEditError('নাম এবং ফোন নম্বর উভয়ই আবশ্যক');
      return;
    }
    setIsSavingEdit(true);
    setEditError('');
    try {
      await onUpdateMember(editingMember.id, editName, editPhone);
      setEditingMember(null);
    } catch (err: unknown) {
      setEditError(err instanceof Error ? err.message : 'তথ্য আপডেট করতে ব্যর্থ হয়েছে');
    } finally {
      setIsSavingEdit(false);
    }
  };

  // Open Designate Meal Manager Modal
  const handleOpenAssignManager = (member: Member) => {
    if (!isAdmin) {
      onOpenPinModal();
      return;
    }
    setAssigningMember(member);
    setManagerPin('');
    setManagerPinError('');
  };

  // Submit Meal Manager Assignment
  const handleConfirmAssignManager = async () => {
    if (!assigningMember) return;
    if (managerPin.trim() && managerPin.trim().length < 4) {
      setManagerPinError('মিল ম্যানেজার পিন কমপক্ষে ৪ সংখ্যার হতে হবে');
      return;
    }
    setIsAssigningManager(true);
    setManagerPinError('');
    try {
      await onSetMealManager(assigningMember.id, managerPin.trim() || undefined);
      setAssigningMember(null);
    } catch (err: unknown) {
      setManagerPinError(err instanceof Error ? err.message : 'মিল ম্যানেজার নিযুক্ত করতে ব্যর্থ');
    } finally {
      setIsAssigningManager(false);
    }
  };

  // Revoke Meal Manager
  const handleRevokeMealManager = async () => {
    if (!isAdmin) {
      onOpenPinModal();
      return;
    }
    if (confirm('আপনি কি বর্তমান মিল ম্যানেজারের দায়িত্ব বাতিল করতে চান?')) {
      await onSetMealManager(null);
    }
  };

  // Active meal manager details
  const activeMealManager = members.find((m) => m.id === currentCycle.mealManagerId);
  const canModifyManager = isAdmin && !currentCycle.isClosed;

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* 1. Header Banner & Active Meal Manager Showcase */}
      <div className="bg-gradient-to-br from-indigo-50/70 via-white to-amber-50/50 rounded-2xl border border-indigo-100/90 p-4 sm:p-5 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="p-1.5 rounded-lg bg-indigo-600 text-white">
                <Users className="w-4 h-4" />
              </span>
              <h2 className="text-base font-bold text-slate-900">
                রুমমেট ডিরেক্টরি ও মেস সদস্যবৃন্দ
              </h2>
            </div>
            <p className="text-xs text-slate-500">
              সকল রুমমেটের মোবাইল নম্বর ও জরুরি যোগাযোগের তালিকা ({members.length} জন সক্রিয় সদস্য)
            </p>
          </div>

          {/* Active Meal Manager Pill / Card */}
          <div className="bg-white rounded-xl border border-amber-200/90 p-3 shadow-2xs min-w-[240px]">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-[11px] font-bold text-amber-900 flex items-center gap-1">
                <ChefHat className="w-3.5 h-3.5 text-amber-600" />
                চলতি মাসের মিল ম্যানেজার:
              </span>
              {canModifyManager && activeMealManager && (
                <button
                  type="button"
                  onClick={handleRevokeMealManager}
                  className="text-[10px] text-rose-600 hover:text-rose-700 font-semibold hover:underline cursor-pointer"
                  title="মিল ম্যানেজার পদ বাতিল করুন"
                >
                  বাতিল করুন
                </button>
              )}
            </div>

            {activeMealManager ? (
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-black text-slate-900 truncate">
                    {activeMealManager.name}
                  </p>
                  <p className="text-[11px] text-slate-500 font-medium truncate">
                    {activeMealManager.phone}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <a
                    href={`tel:${activeMealManager.phone}`}
                    className="p-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 transition-colors"
                    title="ফোন কল করুন"
                  >
                    <Phone className="w-3.5 h-3.5 text-slate-600" />
                  </a>
                  {isValidWhatsAppNumber(activeMealManager.phone) && (
                    <a
                      href={`https://wa.me/${formatWhatsAppNumber(activeMealManager.phone)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-600 transition-colors"
                      title="হোয়াটসঅ্যাপে চ্যাট করুন"
                    >
                      <WhatsAppIcon className="w-3.5 h-3.5 fill-current" />
                    </a>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 py-0.5">
                <span className="text-xs text-amber-700 font-medium">নির্ধারিত নেই</span>
                {isAdmin ? (
                  <span className="text-[10px] text-slate-400">
                    নিচের তালিকা হতে নির্বাচন করুন
                  </span>
                ) : (
                  <span className="text-[10px] text-slate-400">অ্যাডমিন নিযুক্ত করবেন</span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2. Main Layout Grid: Add Member Sidebar + Directory Cards */}
      <div className="grid md:grid-cols-3 gap-6 items-start">
        {/* Left Column: Add New Roommate Form or Locked Status */}
        <div className="md:col-span-1 space-y-4">
          {isAdmin ? (
            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs sticky top-24">
              <div className="flex items-center gap-2 mb-2 pb-2 border-b border-slate-100">
                <UserPlus className="w-4 h-4 text-indigo-600" />
                <h3 className="font-bold text-slate-900 text-sm">নতুন সদস্য যোগ করুন</h3>
              </div>
              <p className="text-xs text-slate-500 mb-4 leading-relaxed">
                রুমমেটের নাম এবং ১১ ডিজিটের বিডি মোবাইল নম্বর দিয়ে তালিকায় যোগ করুন।
              </p>

              {memberError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs mb-3 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{memberError}</span>
                </div>
              )}

              <form onSubmit={onAddMember} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    সদস্যের নাম (Full Name)
                  </label>
                  <input
                    type="text"
                    placeholder="যেমন: শুভ, নাফিস"
                    value={newMemberName}
                    onChange={(e) => setNewMemberName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-hidden"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    মোবাইল নম্বর (Phone Number)
                  </label>
                  <input
                    type="tel"
                    placeholder="যেমন: 017xxxxxxxx"
                    value={newMemberPhone}
                    onChange={(e) => setNewMemberPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-hidden"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={isPending}
                  className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs shadow-xs transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  {isPending ? 'যোগ করা হচ্ছে...' : 'সদস্য যোগ করুন'}
                </button>
              </form>
            </div>
          ) : (
            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs sticky top-24 text-center space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center mx-auto">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm mb-1">
                  সদস্য ব্যবস্থাপনা লক করা
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  শুধুমাত্র ফ্ল্যাট অ্যাডমিন নতুন রুমমেট যোগ করতে বা সদস্য তথ্য সংশোধন করতে পারবেন।
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenPinModal}
                className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold text-xs shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5 text-amber-400" />
                অ্যাডমিন মোড আনলক করুন
              </button>
            </div>
          )}
        </div>

        {/* Right Column: Roommates Directory List */}
        <div className="md:col-span-2 space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              সক্রিয় রুমমেট তালিকা ({members.length})
            </h3>
            <span className="text-[11px] text-slate-400">
              ভাড়া ও বিল ভাগ: {members.length} জনে সমবন্টন
            </span>
          </div>

          {members.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-12 text-center shadow-2xs">
              <Users className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <p className="text-slate-600 font-bold text-sm">কোনো সদস্য পাওয়া যায়নি</p>
              <p className="text-slate-400 text-xs mt-1">
                বাম পাশের ফর্ম ব্যবহার করে প্রথম রুমমেট যোগ করুন।
              </p>
            </div>
          ) : (
            <div className="grid gap-3">
              {members.map((member, index) => {
                const isCurrentMealManager = member.id === currentCycle.mealManagerId;

                // Color accent generator for avatar initials based on index
                const avatarColors = [
                  'bg-blue-100 text-blue-700 border-blue-200',
                  'bg-indigo-100 text-indigo-700 border-indigo-200',
                  'bg-purple-100 text-purple-700 border-purple-200',
                  'bg-emerald-100 text-emerald-700 border-emerald-200',
                  'bg-amber-100 text-amber-700 border-amber-200',
                  'bg-rose-100 text-rose-700 border-rose-200',
                  'bg-cyan-100 text-cyan-700 border-cyan-200',
                  'bg-teal-100 text-teal-700 border-teal-200',
                ];
                const colorClass = avatarColors[index % avatarColors.length];

                return (
                  <div
                    key={member.id}
                    className={`bg-white rounded-2xl border p-4 shadow-2xs transition-all hover:shadow-xs ${
                      isCurrentMealManager
                        ? 'border-amber-300 ring-1 ring-amber-200/60 bg-amber-50/20'
                        : 'border-slate-200/90'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      {/* Member Info */}
                      <div className="flex items-center gap-3 min-w-0">
                        {/* Avatar */}
                        <div
                          className={`w-10 h-10 rounded-xl border flex items-center justify-center font-black text-sm shrink-0 ${colorClass}`}
                        >
                          {member.name.slice(0, 2).toUpperCase()}
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="font-bold text-slate-900 text-sm truncate">
                              {member.name}
                            </h4>

                            {isCurrentMealManager && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 font-bold text-[10px] border border-amber-200">
                                <ChefHat className="w-3 h-3 text-amber-700" />
                                মিল ম্যানেজার 🧑‍🍳
                              </span>
                            )}
                          </div>

                          {/* Phone & Communication Links */}
                          <div className="flex items-center gap-3 text-xs text-slate-500 mt-0.5">
                            <a
                              href={`tel:${member.phone}`}
                              className="flex items-center gap-1 font-semibold text-slate-600 hover:text-indigo-600 hover:underline"
                              title="কল করতে ক্লিক করুন"
                            >
                              <Phone className="w-3 h-3 text-slate-400" />
                              <span>{member.phone}</span>
                            </a>

                            {isValidWhatsAppNumber(member.phone) && (
                              <a
                                href={`https://wa.me/${formatWhatsAppNumber(member.phone)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-semibold text-[#25D366] hover:text-[#1EBE5D] transition-colors"
                                title={`${member.name}-এর সাথে হোয়াটসঅ্যাপে চ্যাট করুন`}
                              >
                                <WhatsAppIcon className="w-3 h-3 fill-current" />
                                <span>WhatsApp</span>
                              </a>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Action Buttons: Calling / WhatsApp for Roommates + Admin Tools */}
                      <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                        {/* 1-Tap Call */}
                        <a
                          href={`tel:${member.phone}`}
                          className="p-2 text-slate-600 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl border border-slate-200/80 transition-colors"
                          title="সরাসরি কল দিন"
                        >
                          <Phone className="w-4 h-4" />
                        </a>

                        {/* 1-Tap WhatsApp */}
                        {isValidWhatsAppNumber(member.phone) && (
                          <a
                            href={`https://wa.me/${formatWhatsAppNumber(member.phone)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-2 text-[#25D366] hover:bg-emerald-50 rounded-xl border border-slate-200/80 transition-colors"
                            title="হোয়াটসঅ্যাপে মেসেজ পাঠান"
                          >
                            <WhatsAppIcon className="w-4 h-4 fill-current" />
                          </a>
                        )}

                        {/* Meal Manager Assignment (Admin only, disabled in closed cycle) */}
                        {canModifyManager && (
                          <>
                            {/* Designate Meal Manager */}
                            {!isCurrentMealManager ? (
                              <button
                                type="button"
                                onClick={() => handleOpenAssignManager(member)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200/90 rounded-xl transition-colors cursor-pointer"
                                title="এই সদস্যকে চলতি মাসের মিল ম্যানেজার করুন"
                              >
                                <ChefHat className="w-3.5 h-3.5 text-amber-600" />
                                <span className="hidden sm:inline">মিল ম্যানেজার</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={handleRevokeMealManager}
                                className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-colors cursor-pointer"
                                title="মিল ম্যানেজার পদ বাতিল করুন"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">পদ বাতিল</span>
                              </button>
                            )}
                          </>
                        )}

                        {/* Admin Exclusive Controls */}
                        {isAdmin && (
                          <>
                            {/* Edit Member */}
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(member)}
                              className="p-2 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl border border-slate-200/80 transition-colors cursor-pointer"
                              title="নাম বা ফোন নম্বর সম্পাদনা করুন"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>

                            {/* Delete Member */}
                            <button
                              type="button"
                              onClick={() => onDeleteMember(member.id, member.name)}
                              className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl border border-slate-200/80 transition-colors cursor-pointer"
                              title="সদস্য মুছে ফেলুন"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 3. Modal: Edit Roommate Name & Phone (Admin Only) */}
      {editingMember && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setEditingMember(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in"
        >
          <div
            className="w-full max-w-sm bg-white rounded-3xl p-5 shadow-2xl border border-slate-200/90 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
                  <Edit2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">সদস্য তথ্য সংশোধন</h3>
                  <p className="text-[11px] text-slate-500">নাম বা মোবাইল নম্বর পরিবর্তন করুন</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {editError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{editError}</span>
              </div>
            )}

            <form onSubmit={handleSaveEdit} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  সদস্যের নাম (Full Name)
                </label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  মোবাইল নম্বর (Phone Number)
                </label>
                <input
                  type="tel"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingMember(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {isSavingEdit ? 'সংরক্ষণ হচ্ছে...' : 'সংরক্ষণ করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. Modal: Designate Meal Manager & Set PIN (Admin Only) */}
      {assigningMember && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setAssigningMember(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in"
        >
          <div
            className="w-full max-w-sm bg-white rounded-3xl p-5 shadow-2xl border border-slate-200/90 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center font-bold">
                  <ChefHat className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">মিল ম্যানেজার নিযুক্ত করুন</h3>
                  <p className="text-[11px] text-slate-500">চলতি মাসের মিল ও বাজার তদারকি</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAssigningMember(null)}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3">
              <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-2xl flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-200/80 text-amber-900 flex items-center justify-center font-black text-xs shrink-0">
                  {assigningMember.name.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <h4 className="text-xs font-bold text-amber-950">{assigningMember.name}</h4>
                  <p className="text-[11px] text-amber-800">{assigningMember.phone}</p>
                </div>
              </div>

              {managerPinError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{managerPinError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  মিল ম্যানেজার পিন কোড (ঐচ্ছিক / নতুন পিন)
                </label>
                <input
                  type="password"
                  maxLength={6}
                  placeholder="ডিফল্ট 5678 (পরিবর্তন করতে চাইলে লিখুন)"
                  value={managerPin}
                  onChange={(e) => setManagerPin(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:border-amber-500 focus:outline-hidden"
                />
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-[11px] text-slate-600 leading-relaxed">
                💡 ইনি এই পিন দিয়ে লগইন করে দৈনিক মিল সংখ্যা, বাজার খরচ ও মিল ডিপোজিট পরিচালনা করতে পারবেন। বাসা ভাড়া বা অন্যান্য ইউটিলিটি বিল পরিবর্তন করতে পারবেন না।
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setAssigningMember(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="button"
                disabled={isAssigningManager}
                onClick={handleConfirmAssignManager}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white shadow-xs cursor-pointer disabled:opacity-50"
              >
                {isAssigningManager ? 'নিযুক্ত হচ্ছে...' : 'নিশ্চিত করুন 🧑‍🍳'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
