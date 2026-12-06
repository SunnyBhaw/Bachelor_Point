import { MemberBilling, DailyMeal, DailyBazar } from '@/components/dashboard/types';

export interface MemberMealSummary {
  memberId: string;
  memberName: string;
  memberPhone: string;
  totalMeals: number;
  mealCost: number;
  mealDeposit: number;
  mealBalance: number; // deposit - mealCost: >0 is refund/surplus, <0 is due
  isSurplus: boolean;
}

export interface MessMealReport {
  totalBazar: number;
  totalMeals: number;
  millRate: number;
  totalDeposits: number;
  inhandCash: number;
  memberSummaries: MemberMealSummary[];
  dailyMealsByDateAndMember: Map<string, Map<string, number>>;
  dailyBazarByDate: Map<string, DailyBazar[]>;
  totalDailyMealsByDate: Map<string, number>;
  totalDailyBazarByDate: Map<string, number>;
}

export function computeMessMealReport(
  memberBillings: MemberBilling[],
  dailyMeals: DailyMeal[] = [],
  dailyBazars: DailyBazar[] = []
): MessMealReport {
  // 1. Total Daily Bazar & map by date
  let totalBazar = 0;
  const dailyBazarByDate = new Map<string, DailyBazar[]>();
  const totalDailyBazarByDate = new Map<string, number>();

  for (const b of dailyBazars) {
    totalBazar += b.amount;
    const existing = dailyBazarByDate.get(b.date) ?? [];
    existing.push(b);
    dailyBazarByDate.set(b.date, existing);

    const currentTotal = totalDailyBazarByDate.get(b.date) ?? 0;
    totalDailyBazarByDate.set(b.date, currentTotal + b.amount);
  }

  // 2. Total Daily Meals & map by date & member
  let totalMeals = 0;
  const dailyMealsByDateAndMember = new Map<string, Map<string, number>>();
  const totalDailyMealsByDate = new Map<string, number>();
  const mealsByMemberId = new Map<string, number>();

  for (const m of dailyMeals) {
    totalMeals += m.mealCount;

    // By date & member
    if (!dailyMealsByDateAndMember.has(m.date)) {
      dailyMealsByDateAndMember.set(m.date, new Map());
    }
    dailyMealsByDateAndMember.get(m.date)!.set(m.memberId, m.mealCount);

    // Sum by date
    const dateSum = totalDailyMealsByDate.get(m.date) ?? 0;
    totalDailyMealsByDate.set(m.date, dateSum + m.mealCount);

    // Sum by member
    const memberSum = mealsByMemberId.get(m.memberId) ?? 0;
    mealsByMemberId.set(m.memberId, memberSum + m.mealCount);
  }

  // 3. Mill Rate (Meal Rate)
  const millRate = totalMeals > 0 ? totalBazar / totalMeals : 0;

  // 4. Member Summaries
  let totalDeposits = 0;
  const memberSummaries: MemberMealSummary[] = memberBillings.map((mb) => {
    const memberTotalMeals = mealsByMemberId.get(mb.memberId) ?? 0;
    const mealCost = memberTotalMeals * millRate;
    const mealDeposit = mb.mealDeposit ?? 0;
    totalDeposits += mealDeposit;
    const mealBalance = mealDeposit - mealCost;

    return {
      memberId: mb.memberId,
      memberName: mb.member.name,
      memberPhone: mb.member.phone,
      totalMeals: Math.round(memberTotalMeals * 10) / 10,
      mealCost: Math.round(mealCost * 100) / 100,
      mealDeposit,
      mealBalance: Math.round(mealBalance * 100) / 100,
      isSurplus: mealBalance >= 0,
    };
  });

  // 5. In-hand cash (Manager's surplus pool)
  const inhandCash = totalDeposits - totalBazar;

  return {
    totalBazar: Math.round(totalBazar * 100) / 100,
    totalMeals: Math.round(totalMeals * 10) / 10,
    millRate: Math.round(millRate * 10000) / 10000,
    totalDeposits,
    inhandCash: Math.round(inhandCash * 100) / 100,
    memberSummaries,
    dailyMealsByDateAndMember,
    dailyBazarByDate,
    totalDailyMealsByDate,
    totalDailyBazarByDate,
  };
}

/**
 * Generates an array of all "YYYY-MM-DD" string dates for a given year and month (1-12)
 */
function getDaysInCycle(year: number, month: number): string[] {
  const daysCount = new Date(year, month, 0).getDate();
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  const days: string[] = [];
  for (let d = 1; d <= daysCount; d++) {
    days.push(`${year}-${pad(month)}-${pad(d)}`);
  }
  return days;
}

/**
 * Parses a strict "YYYY-MM-DD" string anchored at local noon (12:00:00)
 * to prevent UTC midnight or DST boundary date shifts. Returns null if invalid.
 */
export function parseLocalNoonDate(isoDate?: string | null): Date | null {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const [y, m, d] = isoDate.split('-').map(Number);
  const parsed = new Date(y, m - 1, d, 12, 0, 0);
  if (
    isNaN(parsed.getTime()) ||
    parsed.getFullYear() !== y ||
    parsed.getMonth() !== m - 1 ||
    parsed.getDate() !== d
  ) {
    return null;
  }
  return parsed;
}

/**
 * Returns the inclusive number of days between two "YYYY-MM-DD" dates, or null if invalid.
 */
export function computePeriodSpanDays(startIso?: string | null, endIso?: string | null): number | null {
  const start = parseLocalNoonDate(startIso);
  const end = parseLocalNoonDate(endIso);
  if (!start || !end) return null;
  return Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
}

/**
 * Generates an array of "YYYY-MM-DD" dates for arbitrary start and end dates (e.g. 15 Oct to 30 Nov)
 */
export function getDaysInDateRange(
  startDate?: string | null,
  endDate?: string | null,
  fallbackYear: number = new Date().getFullYear(),
  fallbackMonth: number = new Date().getMonth() + 1
): string[] {
  const current = parseLocalNoonDate(startDate);
  const end = parseLocalNoonDate(endDate);
  if (current && end && current <= end) {
    const days: string[] = [];
    const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
    let count = 0;
    while (current <= end && count < 90) {
      const y = current.getFullYear();
      const m = pad(current.getMonth() + 1);
      const d = pad(current.getDate());
      days.push(`${y}-${m}-${d}`);
      current.setDate(current.getDate() + 1);
      count++;
    }
    if (days.length > 0) return days;
  }
  return getDaysInCycle(fallbackYear, fallbackMonth);
}
