'use server';

import { prisma } from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { cookies, headers } from 'next/headers';
import crypto from 'crypto';
import { cleanPhoneNumber, normalizeBanglaText, banglaToAsciiDigits } from '@/lib/banglaUtils';
import { computePeriodSpanDays } from '@/lib/mealCalculations';

const DEFAULT_ADMIN_PIN = '1234';
const DEFAULT_MEAL_MANAGER_PIN = '5678';
const SESSION_SECRET = process.env.ADMIN_SESSION_SECRET || 'bp_secret_bachelor_point_2026';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24; // 24 hours max session
const MAX_FAILED_PIN_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes lockout

// In-memory sliding rate limit store with sliding window decay
interface PinAttemptRecord {
  count: number;
  lockedUntil: number;
  lastAttemptAt: number;
}
const pinAttempts = new Map<string, PinAttemptRecord>();

async function getClientRateLimitKey(): Promise<string> {
  try {
    const headerList = await headers();
    const forwarded = headerList.get('x-forwarded-for');
    const ip = forwarded ? forwarded.split(',')[0].trim() : headerList.get('x-real-ip');
    return `pin_auth:${ip || 'default_client'}`;
  } catch {
    return 'pin_auth:default_client';
  }
}

function checkPinRateLimit(key: string): { allowed: boolean; remainingLockoutMinutes?: number } {
  const now = Date.now();
  const record = pinAttempts.get(key);

  if (record && record.lockedUntil > now) {
    const remainingMinutes = Math.ceil((record.lockedUntil - now) / 60000);
    return { allowed: false, remainingLockoutMinutes: remainingMinutes };
  }

  return { allowed: true };
}

function recordFailedPinAttempt(key: string) {
  const now = Date.now();
  const record = pinAttempts.get(key) || { count: 0, lockedUntil: 0, lastAttemptAt: now };

  // Reset count if previous attempts occurred outside the sliding attempt window
  if (now - record.lastAttemptAt > LOCKOUT_DURATION_MS) {
    record.count = 0;
  }

  record.count += 1;
  record.lastAttemptAt = now;

  if (record.count >= MAX_FAILED_PIN_ATTEMPTS) {
    record.lockedUntil = now + LOCKOUT_DURATION_MS;
    record.count = 0;
  }
  pinAttempts.set(key, record);
}

function resetPinAttempts(key: string) {
  pinAttempts.delete(key);
}

/**
 * Timing-safe string comparison using fixed-length SHA-256 digests
 */
function timingSafeCompare(a: string, b: string): boolean {
  const bufA = crypto.createHash('sha256').update(a).digest();
  const bufB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(bufA, bufB);
}

function hashPin(pin: string): string {
  // Normalize Bengali numerals to ASCII digits and strip non-digits
  const cleanPin = banglaToAsciiDigits(pin).replace(/\D/g, '').trim();
  return crypto.createHash('sha256').update(cleanPin).digest('hex');
}

function generateSessionToken(pinHash: string): string {
  const timestamp = Date.now().toString();
  const payload = `${timestamp}:${pinHash}`;
  const hmac = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('hex');
  return `${timestamp}.${hmac}`;
}

function verifySessionToken(token: string | undefined, currentPinHash: string): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [timestamp, hmac] = parts;
  const payload = `${timestamp}:${currentPinHash}`;
  const expectedHmac = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('hex');

  const hmacBuf = Buffer.from(hmac, 'utf-8');
  const expectedBuf = Buffer.from(expectedHmac, 'utf-8');
  if (hmacBuf.length !== expectedBuf.length) return false;
  if (!crypto.timingSafeEqual(hmacBuf, expectedBuf)) return false;

  // Ensure token is within 24 hours
  const age = Date.now() - parseInt(timestamp, 10);
  const maxAgeMs = SESSION_MAX_AGE_SECONDS * 1000;
  return age >= 0 && age < maxAgeMs;
}

// Cookie options helper for hardened session tokens
function getSessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict' as const,
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}

// Check if current user has full admin session
export async function getAdminStatus(): Promise<boolean> {
  const cookieStore = await cookies();
  const session = cookieStore.get('bp_admin_session');
  if (!session?.value) return false;

  const pinSetting = await prisma.setting.findUnique({
    where: { key: 'admin_pin' },
  });
  const storedVal = pinSetting?.value || DEFAULT_ADMIN_PIN;
  const currentPinHash = storedVal.length === 64 ? storedVal : hashPin(storedVal);
  return verifySessionToken(session.value, currentPinHash);
}

// Check if current user has meal manager session (full admin also qualifies)
export async function getMealManagerStatus(): Promise<boolean> {
  const isAdmin = await getAdminStatus();
  if (isAdmin) return true;

  const cookieStore = await cookies();
  const session = cookieStore.get('bp_meal_manager_session');
  if (!session?.value) return false;

  const pinSetting = await prisma.setting.findUnique({
    where: { key: 'meal_manager_pin' },
  });
  const storedVal = pinSetting?.value || DEFAULT_MEAL_MANAGER_PIN;
  const currentPinHash = storedVal.length === 64 ? storedVal : hashPin(storedVal);
  return verifySessionToken(session.value, currentPinHash);
}

// Smart Unified PIN verification (Admin PIN or Meal Manager PIN)
export async function verifyPin(pin: string): Promise<{
  success: boolean;
  role?: 'ADMIN' | 'MEAL_MANAGER';
  error?: string;
}> {
  // 1. Rate Limit / Lockout Check per Client Key
  const rateLimitKey = await getClientRateLimitKey();
  const rateLimit = checkPinRateLimit(rateLimitKey);
  if (!rateLimit.allowed) {
    return {
      success: false,
      error: `অনেক বেশি ভুল চেষ্টা হয়েছে! অনুগ্রহ করে ${rateLimit.remainingLockoutMinutes} মিনিট পর আবার চেষ্টা করুন।`,
    };
  }

  // 2. Normalize Bengali numerals to ASCII digits and strip non-digits
  const cleanInput = banglaToAsciiDigits(pin).replace(/\D/g, '').trim();
  if (!cleanInput) {
    return { success: false, error: 'পিন কোড লিখুন' };
  }
  const inputHash = hashPin(cleanInput);

  // 3. Fetch Admin & Meal Manager Settings in parallel
  const [adminPinSetting, mmPinSetting] = await Promise.all([
    prisma.setting.findUnique({ where: { key: 'admin_pin' } }),
    prisma.setting.findUnique({ where: { key: 'meal_manager_pin' } }),
  ]);

  const storedAdminVal = adminPinSetting?.value || DEFAULT_ADMIN_PIN;
  const isAdminMatch =
    timingSafeCompare(storedAdminVal, inputHash) ||
    timingSafeCompare(storedAdminVal, cleanInput) ||
    (storedAdminVal === DEFAULT_ADMIN_PIN && cleanInput === DEFAULT_ADMIN_PIN);

  if (isAdminMatch) {
    resetPinAttempts(rateLimitKey);
    if (storedAdminVal !== inputHash) {
      await prisma.setting.upsert({
        where: { key: 'admin_pin' },
        update: { value: inputHash },
        create: { key: 'admin_pin', value: inputHash },
      });
    }

    const cookieStore = await cookies();
    cookieStore.set('bp_admin_session', generateSessionToken(inputHash), getSessionCookieOptions());
    cookieStore.delete('bp_meal_manager_session');

    revalidatePath('/');
    return { success: true, role: 'ADMIN' };
  }

  const storedMMVal = mmPinSetting?.value || DEFAULT_MEAL_MANAGER_PIN;
  const isMMMatch =
    timingSafeCompare(storedMMVal, inputHash) ||
    timingSafeCompare(storedMMVal, cleanInput) ||
    (storedMMVal === DEFAULT_MEAL_MANAGER_PIN && cleanInput === DEFAULT_MEAL_MANAGER_PIN);

  if (isMMMatch) {
    resetPinAttempts(rateLimitKey);
    if (storedMMVal !== inputHash) {
      await prisma.setting.upsert({
        where: { key: 'meal_manager_pin' },
        update: { value: inputHash },
        create: { key: 'meal_manager_pin', value: inputHash },
      });
    }

    const cookieStore = await cookies();
    cookieStore.set('bp_meal_manager_session', generateSessionToken(inputHash), getSessionCookieOptions());
    cookieStore.delete('bp_admin_session');

    revalidatePath('/');
    return { success: true, role: 'MEAL_MANAGER' };
  }

  // Artificial jitter delay + register failure
  await new Promise((resolve) => setTimeout(resolve, 400));
  recordFailedPinAttempt(rateLimitKey);

  return { success: false, error: 'ভুল পিন কোড! সঠিক ৪-সংখ্যার পিন দিন।' };
}

// Lock all sessions (Admin and Meal Manager)
export async function lockSession() {
  const cookieStore = await cookies();
  cookieStore.delete('bp_admin_session');
  cookieStore.delete('bp_meal_manager_session');
  revalidatePath('/');
  return { success: true };
}

// Change the admin PIN
export async function changeAdminPin(currentPin: string, newPin: string, confirmPin?: string) {
  await requireAdmin();

  const cleanCurrent = banglaToAsciiDigits(currentPin).replace(/\D/g, '').trim();
  const cleanNew = banglaToAsciiDigits(newPin).replace(/\D/g, '').trim();

  if (confirmPin !== undefined) {
    const cleanConfirm = banglaToAsciiDigits(confirmPin).replace(/\D/g, '').trim();
    if (cleanNew !== cleanConfirm) {
      return { success: false, error: 'নতুন পিন এবং নিশ্চিতকরণ পিন মিলছে না।' };
    }
  }

  const pinSetting = await prisma.setting.findUnique({
    where: { key: 'admin_pin' },
  });
  const storedVal = pinSetting?.value || DEFAULT_ADMIN_PIN;
  const currentHash = hashPin(cleanCurrent);

  const isMatch =
    timingSafeCompare(storedVal, currentHash) ||
    timingSafeCompare(storedVal, cleanCurrent) ||
    (storedVal === DEFAULT_ADMIN_PIN && cleanCurrent === DEFAULT_ADMIN_PIN);

  if (!isMatch) {
    return { success: false, error: 'বর্তমান পিনটি সঠিক নয়।' };
  }

  if (cleanNew.length < 4 || cleanNew.length > 8) {
    return { success: false, error: 'নতুন পিন অবশ্যই ৪ থেকে ৮ সংখ্যার হতে হবে।' };
  }

  const newHash = hashPin(cleanNew);
  await prisma.setting.upsert({
    where: { key: 'admin_pin' },
    update: { value: newHash },
    create: { key: 'admin_pin', value: newHash },
  });

  // Re-issue active session with the new PIN hash so the current admin stays authenticated
  const cookieStore = await cookies();
  cookieStore.set('bp_admin_session', generateSessionToken(newHash), getSessionCookieOptions());

  revalidatePath('/');
  return { success: true };
}

// Change the Meal Manager PIN (Admin only)
export async function changeMealManagerPin(newPin: string) {
  await requireAdmin();
  const trimmed = banglaToAsciiDigits(newPin).replace(/\D/g, '').trim();
  if (trimmed.length < 4 || trimmed.length > 8) {
    return { success: false, error: 'মিল ম্যানেজার পিন অবশ্যই ৪ থেকে ৮ সংখ্যার হতে হবে।' };
  }

  const newHash = hashPin(trimmed);
  await prisma.setting.upsert({
    where: { key: 'meal_manager_pin' },
    update: { value: newHash },
    create: { key: 'meal_manager_pin', value: newHash },
  });

  revalidatePath('/');
  return { success: true };
}

async function requireAdmin() {
  const isAdmin = await getAdminStatus();
  if (!isAdmin) {
    throw new Error('Admin privileges required. Please unlock admin mode.');
  }
}

async function requireMealManagerOrAdmin() {
  const isAuthorized = await getMealManagerStatus();
  if (!isAuthorized) {
    throw new Error('Meal Manager or Admin privileges required. Please unlock with your PIN.');
  }
}

// Month names helper
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export async function getMembers() {
  return await prisma.member.findMany({
    where: { isActive: true },
    orderBy: { createdAt: 'asc' },
  });
}

export async function addMember(name: string, phone: string) {
  await requireAdmin();
  const trimmedName = normalizeBanglaText(name);
  const trimmedPhone = phone.trim();

  if (!trimmedName) {
    throw new Error('Member name is required');
  }
  if (!trimmedPhone) {
    throw new Error('Phone number is required');
  }

  // Validate Bangladesh mobile number format (converting any Bengali digits ০-৯ to 0-9 first)
  const cleanDigits = cleanPhoneNumber(trimmedPhone);
  const isValidBd =
    (cleanDigits.length === 11 && cleanDigits.startsWith('01')) ||
    (cleanDigits.length === 13 && cleanDigits.startsWith('8801')) ||
    (cleanDigits.length === 10 && cleanDigits.startsWith('1'));

  if (!isValidBd && (cleanDigits.length < 10 || cleanDigits.length > 15)) {
    throw new Error('Please enter a valid mobile number (e.g. 017xxxxxxxx)');
  }

  // Normalize to standard 11-digit representation (01XXXXXXXXX)
  let normalizedPhone = cleanDigits;
  if (cleanDigits.startsWith('880')) {
    normalizedPhone = '0' + cleanDigits.slice(3);
  } else if (cleanDigits.length === 10 && cleanDigits.startsWith('1')) {
    normalizedPhone = '0' + cleanDigits;
  }

  const member = await prisma.$transaction(async (tx) => {
    const created = await tx.member.create({
      data: {
        name: trimmedName,
        phone: normalizedPhone,
        isActive: true,
      },
    });

    // Auto-add this member to all open/active billing cycles only
    const cycles = await tx.billingCycle.findMany({
      where: { isClosed: false },
      select: { id: true },
    });

    if (cycles.length > 0) {
      await tx.memberBilling.createMany({
        data: cycles.map((cycle) => ({
          billingCycleId: cycle.id,
          memberId: created.id,
          roomRent: 0,
          paidAmount: 0,
        })),
        skipDuplicates: true,
      });
    }

    return created;
  });

  revalidatePath('/');
  return member;
}

export async function updateMember(id: string, name: string, phone: string) {
  await requireAdmin();
  const trimmedName = normalizeBanglaText(name);
  const trimmedPhone = phone.trim();

  if (!id) throw new Error('Member ID is required');
  if (!trimmedName) throw new Error('Member name is required');
  if (!trimmedPhone) throw new Error('Phone number is required');

  const cleanDigits = cleanPhoneNumber(trimmedPhone);
  const isValidBd =
    (cleanDigits.length === 11 && cleanDigits.startsWith('01')) ||
    (cleanDigits.length === 13 && cleanDigits.startsWith('8801')) ||
    (cleanDigits.length === 10 && cleanDigits.startsWith('1'));

  if (!isValidBd && (cleanDigits.length < 10 || cleanDigits.length > 15)) {
    throw new Error('Please enter a valid mobile number (e.g. 017xxxxxxxx)');
  }

  let normalizedPhone = cleanDigits;
  if (cleanDigits.startsWith('880')) {
    normalizedPhone = '0' + cleanDigits.slice(3);
  } else if (cleanDigits.length === 10 && cleanDigits.startsWith('1')) {
    normalizedPhone = '0' + cleanDigits;
  }

  const updated = await prisma.$transaction(async (tx) => {
    const member = await tx.member.update({
      where: { id },
      data: {
        name: trimmedName,
        phone: normalizedPhone,
      },
    });

    // Keep active cycle meal manager name synchronized if this member is currently assigned
    await tx.billingCycle.updateMany({
      where: { mealManagerId: id },
      data: { mealManagerName: trimmedName },
    });

    return member;
  });

  revalidatePath('/');
  return updated;
}

export async function deleteMember(id: string) {
  await requireAdmin();

  await prisma.$transaction(async (tx) => {
    // 0. Reset meal manager if this member is currently assigned in any billing cycle
    await tx.billingCycle.updateMany({
      where: { mealManagerId: id },
      data: { mealManagerId: null, mealManagerName: null },
    });

    // 1. Remove 0-balance entries in open cycles only if they have no payments and no meal deposits
    await tx.memberBilling.deleteMany({
      where: {
        memberId: id,
        paidAmount: 0,
        roomRent: 0,
        mealDeposit: 0,
        billingCycle: { isClosed: false },
      },
    });

    // 2. Check if member has historical billing records, recorded meals, or logged bazaar entries
    const [remainingBillingCount, mealCount, bazarCount] = await Promise.all([
      tx.memberBilling.count({ where: { memberId: id } }),
      tx.dailyMeal.count({ where: { memberId: id } }),
      tx.dailyBazar.count({ where: { shopperMemberId: id } }),
    ]);

    if (remainingBillingCount > 0 || mealCount > 0 || bazarCount > 0) {
      // Soft-deactivate to safely preserve historical ledger, meals, and receipts
      await tx.member.update({
        where: { id },
        data: {
          isActive: false,
          leftAt: new Date(),
        },
      });
    } else {
      // Member was added by mistake and has zero history; safe to delete permanently
      await tx.member.delete({
        where: { id },
      });
    }
  });

  revalidatePath('/');
}

export async function getBillingCycles() {
  return await prisma.billingCycle.findMany({
    orderBy: [{ year: 'desc' }, { month: 'desc' }],
  });
}

export async function getOrCreateCurrentCycle(year?: number, month?: number) {
  const now = new Date();
  const targetYear = year ?? now.getFullYear();
  const targetMonth = month ?? now.getMonth() + 1; // 1-12
  const name = `${MONTH_NAMES[targetMonth - 1]} ${targetYear}`;

  const cycleInclude = {
    bills: {
      orderBy: { createdAt: 'asc' as const },
    },
    memberBillings: {
      include: {
        member: true,
      },
      orderBy: { member: { name: 'asc' as const } },
    },
    dailyMeals: {
      orderBy: { date: 'asc' as const },
    },
    dailyBazars: {
      orderBy: [{ date: 'asc' as const }, { createdAt: 'asc' as const }],
    },
  };

  let cycle = await prisma.billingCycle.findUnique({
    where: {
      year_month: {
        year: targetYear,
        month: targetMonth,
      },
    },
    include: cycleInclude,
  });

  if (!cycle) {
    try {
      cycle = await prisma.billingCycle.create({
        data: {
          year: targetYear,
          month: targetMonth,
          name,
        },
        include: cycleInclude,
      });
    } catch (err: unknown) {
      if ((err as { code?: string })?.code === 'P2002') {
        // Handled race condition: another concurrent request created the cycle
        cycle = await prisma.billingCycle.findUnique({
          where: {
            year_month: {
              year: targetYear,
              month: targetMonth,
            },
          },
          include: cycleInclude,
        });
      } else {
        throw err;
      }
    }
  }

  if (!cycle) {
    throw new Error('Failed to initialize or retrieve billing cycle');
  }

  // Ensure all current active members have a MemberBilling record for this cycle in a single batch
  const members = await prisma.member.findMany({
    where: { isActive: true },
  });
  const existingMemberIds = new Set(cycle.memberBillings.map((b) => b.memberId));
  const missingMembers = members.filter((m) => !existingMemberIds.has(m.id));

  if (missingMembers.length > 0) {
    await prisma.memberBilling.createMany({
      data: missingMembers.map((m) => ({
        billingCycleId: cycle.id,
        memberId: m.id,
        roomRent: 0,
        paidAmount: 0,
        mealDeposit: 0,
      })),
      skipDuplicates: true,
    });

    // Fetch refreshed cycle with new member billings
    const updatedCycle = await prisma.billingCycle.findUnique({
      where: { id: cycle.id },
      include: cycleInclude,
    });
    return updatedCycle;
  }

  return cycle;
}

export async function createBillingCycle(year: number, month: number) {
  await requireAdmin();
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12 || year < 2020 || year > 2100) {
    throw new Error('Invalid year or month');
  }
  const name = `${MONTH_NAMES[month - 1]} ${year}`;
  const existing = await prisma.billingCycle.findUnique({
    where: {
      year_month: { year, month },
    },
  });

  if (existing) {
    return existing;
  }

  // Find previous billing cycle to carry over room rents and fixed utility bills
  const previousCycle = await prisma.billingCycle.findFirst({
    where: {
      OR: [
        { year: { lt: year } },
        { year: year, month: { lt: month } },
      ],
    },
    orderBy: [{ year: 'desc' }, { month: 'desc' }],
    include: {
      memberBillings: true,
      bills: true,
    },
  });

  // Fetch active members before transaction to keep transaction fast
  const members = await prisma.member.findMany({
    where: { isActive: true },
  });

  let cycle;
  try {
    const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
    const daysInMonthCount = new Date(year, month, 0).getDate();
    const defaultStart = `${year}-${pad(month)}-01`;
    const defaultEnd = `${year}-${pad(month)}-${pad(daysInMonthCount)}`;

    cycle = await prisma.$transaction(async (tx) => {
      const newCycle = await tx.billingCycle.create({
        data: {
          year,
          month,
          name,
          mealStartDate: defaultStart,
          mealEndDate: defaultEnd,
        },
      });

      // 1. Carry over room rents for all active members
      if (members.length > 0) {
        const memberBillingsData = members.map((m) => {
          const prevBilling = previousCycle?.memberBillings.find((pb) => pb.memberId === m.id);
          return {
            billingCycleId: newCycle.id,
            memberId: m.id,
            roomRent: prevBilling ? prevBilling.roomRent : 0,
            paidAmount: 0,
          };
        });

        await tx.memberBilling.createMany({
          data: memberBillingsData,
          skipDuplicates: true,
        });
      }

      // 2. Automatically carry over recurring FIXED bills (WiFi, Maid, Dust, etc.) from previous cycle
      if (previousCycle && previousCycle.bills.length > 0) {
        const fixedBills = previousCycle.bills.filter((b) => b.billType === 'FIXED');
        if (fixedBills.length > 0) {
          await tx.utilityBill.createMany({
            data: fixedBills.map((b) => ({
              billingCycleId: newCycle.id,
              name: b.name,
              billType: b.billType,
              totalAmount: b.totalAmount,
              collectedPerPerson: b.collectedPerPerson,
              splitCount: b.splitCount ?? 0,
              isPaid: false,
            })),
          });
        }
      }

      return newCycle;
    });
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === 'P2002') {
      const existingCycle = await prisma.billingCycle.findUnique({
        where: { year_month: { year, month } },
      });
      if (existingCycle) return existingCycle;
    }
    throw err;
  }

  revalidatePath('/');
  return cycle;
}

export async function toggleCycleLock(cycleId: string) {
  await requireAdmin();
  if (!cycleId) throw new Error('Missing cycle ID');

  const existing = await prisma.billingCycle.findUnique({
    where: { id: cycleId },
    select: { isClosed: true, name: true },
  });
  if (!existing) throw new Error('Billing cycle not found');

  const updated = await prisma.billingCycle.update({
    where: { id: cycleId },
    data: { isClosed: !existing.isClosed },
  });

  revalidatePath('/');
  return updated;
}

function sanitizeAmount(val: unknown, min = 0): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num) || isNaN(num) || num < min) {
    return min;
  }
  return Math.round(num * 100) / 100;
}

export async function addUtilityBill(
  billingCycleId: string,
  data: {
    name: string;
    billType: 'FIXED' | 'VARIABLE';
    totalAmount: number;
    collectedPerPerson: number;
    splitCount?: number;
  }
) {
  await requireAdmin();
  const cycle = await prisma.billingCycle.findUnique({
    where: { id: billingCycleId },
    select: { isClosed: true },
  });
  if (cycle?.isClosed) {
    throw new Error('Cannot add utility bill to a closed billing cycle');
  }

  const name = data.name?.trim();
  if (!name) {
    throw new Error('Bill name is required');
  }

  const totalAmount = sanitizeAmount(data.totalAmount, 0);
  const collectedPerPerson = sanitizeAmount(data.collectedPerPerson, 0);
  const splitCount = data.splitCount !== undefined ? Math.max(0, Math.floor(sanitizeAmount(data.splitCount, 0))) : 0;
  const billType = data.billType === 'FIXED' ? 'FIXED' : 'VARIABLE';

  const bill = await prisma.utilityBill.create({
    data: {
      billingCycleId,
      name,
      billType,
      totalAmount,
      collectedPerPerson,
      splitCount,
    },
  });

  revalidatePath('/');
  return bill;
}

export async function updateUtilityBill(
  billId: string,
  data: {
    name: string;
    billType: 'FIXED' | 'VARIABLE';
    totalAmount: number;
    collectedPerPerson: number;
    splitCount?: number;
  }
) {
  await requireAdmin();
  const existingBill = await prisma.utilityBill.findUnique({
    where: { id: billId },
    include: { billingCycle: { select: { isClosed: true } } },
  });
  if (existingBill?.billingCycle?.isClosed) {
    throw new Error('Cannot update bill in a closed billing cycle');
  }

  const name = data.name?.trim();
  if (!name) {
    throw new Error('Bill name cannot be empty');
  }

  const totalAmount = sanitizeAmount(data.totalAmount, 0);
  const collectedPerPerson = sanitizeAmount(data.collectedPerPerson, 0);
  const splitCount = data.splitCount !== undefined ? Math.max(0, Math.floor(sanitizeAmount(data.splitCount, 0))) : undefined;
  const billType = data.billType === 'FIXED' ? 'FIXED' : 'VARIABLE';

  const bill = await prisma.utilityBill.update({
    where: { id: billId },
    data: {
      name,
      billType,
      totalAmount,
      collectedPerPerson,
      ...(splitCount !== undefined ? { splitCount } : {}),
    },
  });

  revalidatePath('/');
  return bill;
}

export async function deleteUtilityBill(billId: string) {
  await requireAdmin();
  const existingBill = await prisma.utilityBill.findUnique({
    where: { id: billId },
    include: { billingCycle: { select: { isClosed: true } } },
  });
  if (existingBill?.billingCycle?.isClosed) {
    throw new Error('Cannot delete bill in a closed billing cycle');
  }

  await prisma.utilityBill.delete({
    where: { id: billId },
  });
  revalidatePath('/');
}

export async function updateMemberBilling(
  memberBillingId: string,
  data: {
    roomRent?: number;
    paidAmount?: number;
    mealDeposit?: number;
  }
) {
  await requireAdmin();
  const existing = await prisma.memberBilling.findUnique({
    where: { id: memberBillingId },
    include: { billingCycle: { select: { isClosed: true } } },
  });
  if (existing?.billingCycle?.isClosed) {
    throw new Error('Cannot update billing in a closed billing cycle');
  }

  const updateData: { roomRent?: number; paidAmount?: number; mealDeposit?: number } = {};
  if (data.roomRent !== undefined) updateData.roomRent = sanitizeAmount(data.roomRent, 0);
  if (data.paidAmount !== undefined) updateData.paidAmount = sanitizeAmount(data.paidAmount, 0);
  if (data.mealDeposit !== undefined) updateData.mealDeposit = sanitizeAmount(data.mealDeposit, 0);

  const billing = await prisma.memberBilling.update({
    where: { id: memberBillingId },
    data: updateData,
  });

  revalidatePath('/');
  return billing;
}

export async function quickSetMemberPayment(
  memberBillingId: string,
  paidAmount: number
) {
  await requireAdmin();
  const existing = await prisma.memberBilling.findUnique({
    where: { id: memberBillingId },
    include: { billingCycle: { select: { isClosed: true } } },
  });
  if (existing?.billingCycle?.isClosed) {
    throw new Error('Cannot update payment in a closed billing cycle');
  }

  const sanitized = sanitizeAmount(paidAmount, 0);

  const billing = await prisma.memberBilling.update({
    where: { id: memberBillingId },
    data: {
      paidAmount: sanitized,
    },
    include: {
      member: true,
    },
  });

  revalidatePath('/');
  return billing;
}

// Important Contacts & Notes (Public access for all roommates - No Admin PIN required)
export async function getImportantNotes() {
  return await prisma.importantNote.findMany({
    orderBy: { createdAt: 'desc' },
  });
}

const ALLOWED_NOTE_CATEGORIES = new Set(['CONTACT', 'NOTE', 'RULES', 'EMERGENCY', 'SERVICES', 'GENERAL']);

export async function addImportantNote(data: {
  title: string;
  contactNumber?: string;
  details?: string;
  category?: string;
}) {
  const trimmedTitle = normalizeBanglaText(data.title);
  if (!trimmedTitle) {
    throw new Error('Title is required');
  }
  if (trimmedTitle.length > 100) {
    throw new Error('Title cannot exceed 100 characters');
  }

  const rawContact = data.contactNumber?.trim();
  const trimmedContact = rawContact ? banglaToAsciiDigits(rawContact) : null;
  if (trimmedContact && trimmedContact.length > 35) {
    throw new Error('Contact number cannot exceed 35 characters');
  }

  const trimmedDetails = data.details ? normalizeBanglaText(data.details) : null;
  if (trimmedDetails && trimmedDetails.length > 1000) {
    throw new Error('Details cannot exceed 1000 characters');
  }

  const rawCat = data.category?.trim().toUpperCase() || 'CONTACT';
  const category = ALLOWED_NOTE_CATEGORIES.has(rawCat) ? rawCat : 'CONTACT';

  const note = await prisma.importantNote.create({
    data: {
      title: trimmedTitle,
      contactNumber: trimmedContact,
      details: trimmedDetails,
      category,
    },
  });

  revalidatePath('/');
  return note;
}

export async function updateImportantNote(
  id: string,
  data: {
    title: string;
    contactNumber?: string;
    details?: string;
    category?: string;
  }
) {
  const trimmedTitle = normalizeBanglaText(data.title);
  if (!trimmedTitle) {
    throw new Error('Title is required');
  }
  if (trimmedTitle.length > 100) {
    throw new Error('Title cannot exceed 100 characters');
  }

  const rawContact = data.contactNumber?.trim();
  const trimmedContact = rawContact ? banglaToAsciiDigits(rawContact) : null;
  if (trimmedContact && trimmedContact.length > 35) {
    throw new Error('Contact number cannot exceed 35 characters');
  }

  const trimmedDetails = data.details ? normalizeBanglaText(data.details) : null;
  if (trimmedDetails && trimmedDetails.length > 1000) {
    throw new Error('Details cannot exceed 1000 characters');
  }

  const rawCat = data.category?.trim().toUpperCase() || 'CONTACT';
  const category = ALLOWED_NOTE_CATEGORIES.has(rawCat) ? rawCat : 'CONTACT';

  const note = await prisma.importantNote.update({
    where: { id },
    data: {
      title: trimmedTitle,
      contactNumber: trimmedContact,
      details: trimmedDetails,
      category,
    },
  });

  revalidatePath('/');
  return note;
}

export async function deleteImportantNote(id: string) {
  await prisma.importantNote.delete({
    where: { id },
  });
  revalidatePath('/');
}

// Toggle House Rent Payment to Landlord (Open to all roommates, restricted on closed cycles)
export async function toggleHouseRentPayment(
  billingCycleId: string,
  houseRentPaid: boolean,
  note?: string
) {
  if (!billingCycleId || typeof billingCycleId !== 'string') {
    throw new Error('Valid billing cycle ID is required');
  }

  const existingCycle = await prisma.billingCycle.findUnique({
    where: { id: billingCycleId },
    select: { id: true, isClosed: true },
  });

  if (!existingCycle) {
    throw new Error('Billing cycle not found');
  }
  if (existingCycle.isClosed) {
    throw new Error('Cannot modify payments on a closed billing cycle');
  }

  const sanitizedNote = note ? note.trim().slice(0, 200) : null;

  const cycle = await prisma.billingCycle.update({
    where: { id: billingCycleId },
    data: {
      houseRentPaid: Boolean(houseRentPaid),
      houseRentPaidAt: houseRentPaid ? new Date() : null,
      houseRentPaidNote: houseRentPaid ? sanitizedNote : null,
    },
  });

  revalidatePath('/');
  return cycle;
}

// Toggle Utility Bill Payment to Vendor/Provider (Open to all roommates, restricted on closed cycles)
export async function toggleUtilityBillPayment(
  billId: string,
  isPaid: boolean,
  note?: string
) {
  if (!billId || typeof billId !== 'string') {
    throw new Error('Valid utility bill ID is required');
  }

  const existingBill = await prisma.utilityBill.findUnique({
    where: { id: billId },
    include: {
      billingCycle: {
        select: { isClosed: true },
      },
    },
  });

  if (!existingBill) {
    throw new Error('Utility bill not found');
  }
  if (existingBill.billingCycle?.isClosed) {
    throw new Error('Cannot modify utility bills on a closed billing cycle');
  }

  const sanitizedNote = note ? note.trim().slice(0, 200) : null;

  const bill = await prisma.utilityBill.update({
    where: { id: billId },
    data: {
      isPaid: Boolean(isPaid),
      paidAt: isPaid ? new Date() : null,
      paidNote: isPaid ? sanitizedNote : null,
    },
  });

  revalidatePath('/');
  return bill;
}

// ------------------------------------------------------------------
// Daily Meals & Bazar Actions (Option 1: Mess Operating System)
// ------------------------------------------------------------------

export async function recordDailyMeal(
  billingCycleId: string,
  memberId: string,
  date: string,
  mealCount: number
) {
  await requireMealManagerOrAdmin();
  if (!billingCycleId || !memberId || !date) {
    throw new Error('Missing required fields for meal entry');
  }

  const cycle = await prisma.billingCycle.findUnique({
    where: { id: billingCycleId },
    select: { isClosed: true },
  });
  if (cycle?.isClosed) {
    throw new Error('Cannot edit meals in a closed billing cycle');
  }

  const sanitizedCount = Math.max(0, Math.min(20, Number(mealCount) || 0));

  const meal = await prisma.dailyMeal.upsert({
    where: {
      billingCycleId_memberId_date: {
        billingCycleId,
        memberId,
        date,
      },
    },
    update: {
      mealCount: sanitizedCount,
    },
    create: {
      billingCycleId,
      memberId,
      date,
      mealCount: sanitizedCount,
    },
  });

  revalidatePath('/');
  return meal;
}

export async function addDailyBazar(
  billingCycleId: string,
  data: {
    date: string;
    amount: number;
    description?: string;
    shopperMemberId?: string;
    shopperName?: string;
  }
) {
  await requireMealManagerOrAdmin();
  if (!billingCycleId || !data.date) {
    throw new Error('Missing cycle ID or date');
  }

  const cycle = await prisma.billingCycle.findUnique({
    where: { id: billingCycleId },
    select: { isClosed: true },
  });
  if (cycle?.isClosed) {
    throw new Error('Cannot add bazaar to a closed billing cycle');
  }

  const amount = sanitizeAmount(data.amount, 0);
  const description = data.description ? normalizeBanglaText(data.description) : null;
  const shopperName = data.shopperName ? normalizeBanglaText(data.shopperName) : null;

  const item = await prisma.dailyBazar.create({
    data: {
      billingCycleId,
      date: data.date,
      amount,
      description,
      shopperMemberId: data.shopperMemberId || null,
      shopperName,
    },
  });

  revalidatePath('/');
  return item;
}

export async function updateDailyBazar(
  bazarId: string,
  data: {
    amount?: number;
    description?: string;
    shopperMemberId?: string;
    shopperName?: string;
  }
) {
  await requireMealManagerOrAdmin();
  if (!bazarId) throw new Error('Missing bazaar ID');

  const existing = await prisma.dailyBazar.findUnique({
    where: { id: bazarId },
    include: { billingCycle: { select: { isClosed: true } } },
  });
  if (!existing) throw new Error('Bazaar record not found');
  if (existing.billingCycle?.isClosed) {
    throw new Error('Cannot edit bazaar in a closed billing cycle');
  }

  const updateData: {
    amount?: number;
    description?: string | null;
    shopperMemberId?: string | null;
    shopperName?: string | null;
  } = {};

  if (data.amount !== undefined) updateData.amount = sanitizeAmount(data.amount, 0);
  if (data.description !== undefined) {
    updateData.description = data.description ? normalizeBanglaText(data.description) : null;
  }
  if (data.shopperMemberId !== undefined) updateData.shopperMemberId = data.shopperMemberId || null;
  if (data.shopperName !== undefined) {
    updateData.shopperName = data.shopperName ? normalizeBanglaText(data.shopperName) : null;
  }

  const updated = await prisma.dailyBazar.update({
    where: { id: bazarId },
    data: updateData,
  });

  revalidatePath('/');
  return updated;
}

export async function deleteDailyBazar(bazarId: string) {
  await requireMealManagerOrAdmin();
  if (!bazarId) throw new Error('Missing bazaar ID');

  const existing = await prisma.dailyBazar.findUnique({
    where: { id: bazarId },
    include: { billingCycle: { select: { isClosed: true } } },
  });
  if (!existing) throw new Error('Bazaar record not found');
  if (existing.billingCycle?.isClosed) {
    throw new Error('Cannot delete bazaar in a closed billing cycle');
  }

  await prisma.dailyBazar.delete({
    where: { id: bazarId },
  });

  revalidatePath('/');
  return { success: true };
}

export async function updateMemberMealDeposit(
  memberBillingId: string,
  mealDeposit: number
) {
  await requireMealManagerOrAdmin();
  if (!memberBillingId) throw new Error('Missing memberBillingId');

  const existing = await prisma.memberBilling.findUnique({
    where: { id: memberBillingId },
    include: { billingCycle: { select: { isClosed: true } } },
  });
  if (!existing) throw new Error('Billing record not found');
  if (existing.billingCycle?.isClosed) {
    throw new Error('Cannot update deposit in a closed billing cycle');
  }

  const sanitized = sanitizeAmount(mealDeposit, 0);

  const updated = await prisma.memberBilling.update({
    where: { id: memberBillingId },
    data: { mealDeposit: sanitized },
  });

  revalidatePath('/');
  return updated;
}

export async function updateMealPeriod(
  cycleId: string,
  mealStartDate: string,
  mealEndDate: string
) {
  await requireMealManagerOrAdmin();
  if (!cycleId) throw new Error('Missing cycle ID');

  const trimmedStart = mealStartDate.trim();
  const trimmedEnd = mealEndDate.trim();
  const dayCount = computePeriodSpanDays(trimmedStart, trimmedEnd);

  if (dayCount === null) {
    throw new Error('শুরুর ও শেষের সঠিক তারিখ নির্বাচন করুন (YYYY-MM-DD)');
  }
  if (dayCount < 1) {
    throw new Error('শেষের তারিখ অবশ্যই শুরুর তারিখের পর হতে হবে');
  }
  if (dayCount > 90) {
    throw new Error('একটি মিল খাতা পর্ব সর্বোচ্চ ৯০ দিনের হতে পারবে');
  }

  const existing = await prisma.billingCycle.findUnique({
    where: { id: cycleId },
    select: { isClosed: true },
  });
  if (!existing) throw new Error('Billing cycle not found');
  if (existing.isClosed) {
    throw new Error('সংরক্ষিত (Archived) সাইকেলের তারিখ পরিবর্তন করা সম্ভব নয় 🔒');
  }

  const updated = await prisma.billingCycle.update({
    where: { id: cycleId },
    data: {
      mealStartDate: trimmedStart,
      mealEndDate: trimmedEnd,
    },
  });
  revalidatePath('/');
  return updated;
}

export async function setMealManager(cycleId: string, memberId: string | null) {
  await requireAdmin();
  if (!cycleId) throw new Error('Missing cycle ID');

  const existingCycle = await prisma.billingCycle.findUnique({
    where: { id: cycleId },
    select: { isClosed: true },
  });
  if (existingCycle?.isClosed) {
    throw new Error('Cannot change meal manager in a closed billing cycle');
  }

  let memberName: string | null = null;
  if (memberId) {
    const member = await prisma.member.findUnique({
      where: { id: memberId },
      select: { name: true },
    });
    if (!member) throw new Error('Member not found');
    memberName = member.name;
  }

  const updated = await prisma.billingCycle.update({
    where: { id: cycleId },
    data: {
      mealManagerId: memberId || null,
      mealManagerName: memberName || null,
    },
  });

  revalidatePath('/');
  return updated;
}
