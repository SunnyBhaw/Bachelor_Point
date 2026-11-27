export interface Member {
  id: string;
  name: string;
  phone: string;
  isActive?: boolean;
  leftAt?: Date | string | null;
}

export interface UtilityBill {
  id: string;
  name: string;
  billType: string;
  totalAmount: number;
  collectedPerPerson: number;
  splitCount?: number | null;
  isPaid?: boolean;
  paidAt?: Date | string | null;
  paidNote?: string | null;
}

export interface MemberBilling {
  id: string;
  memberId: string;
  roomRent: number;
  paidAmount: number;
  mealDeposit?: number;
  member: Member;
}

export interface BillingCycleSummary {
  id: string;
  month: number;
  year: number;
  name: string;
  isClosed?: boolean;
}

export interface DailyMeal {
  id: string;
  billingCycleId: string;
  memberId: string;
  date: string; // "YYYY-MM-DD"
  mealCount: number;
}

export interface DailyBazar {
  id: string;
  billingCycleId: string;
  date: string; // "YYYY-MM-DD"
  amount: number;
  description?: string | null;
  shopperMemberId?: string | null;
  shopperName?: string | null;
}

export interface BillingCycle {
  id: string;
  month: number;
  year: number;
  name: string;
  isClosed?: boolean;
  houseRentPaid?: boolean;
  houseRentPaidAt?: Date | string | null;
  houseRentPaidNote?: string | null;
  mealStartDate?: string | null;
  mealEndDate?: string | null;
  mealManagerId?: string | null;
  mealManagerName?: string | null;
  bills: UtilityBill[];
  memberBillings: MemberBilling[];
  dailyMeals?: DailyMeal[];
  dailyBazars?: DailyBazar[];
}

export interface ImportantNote {
  id: string;
  title: string;
  contactNumber?: string | null;
  details?: string | null;
  category: string;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}

export type TabType = 'meals' | 'dues' | 'utilities' | 'members' | 'notes';

export const COMMON_BILLS_SUGGESTIONS = [
  { name: 'কারেন্ট বিল', type: 'VARIABLE' as const, defaultAmount: '2640', defaultCollected: '440' },
  { name: 'বুয়া খরচ', type: 'FIXED' as const, defaultAmount: '3600', defaultCollected: '600' },
  { name: 'ময়লা খরচ', type: 'FIXED' as const, defaultAmount: '150', defaultCollected: '25' },
  { name: 'নেট বিল', type: 'FIXED' as const, defaultAmount: '1050', defaultCollected: '175' },
  { name: 'গ্যাস বিল', type: 'VARIABLE' as const, defaultAmount: '1700', defaultCollected: '285' },
];

export const COMMON_NOTE_SUGGESTIONS = [
  { title: 'বুয়ার নাম্বার', category: 'CONTACT', icon: '🧹', placeholderNumber: '017xxxxxxxx', placeholderDetails: 'সকাল ৭টায় আসে, রান্নার দায়িত্ব' },
  { title: 'গ্যাস সিলিন্ডার ডেলিভারি', category: 'CONTACT', icon: '🔥', placeholderNumber: '018xxxxxxxx', placeholderDetails: 'দোকান: ভাই ভাই গ্যাস, দিতে ৩০ মিনিট সময় লাগে' },
  { title: 'ওয়াইফাই সাপোর্ট (ISP)', category: 'CONTACT', icon: '📶', placeholderNumber: '019xxxxxxxx', placeholderDetails: 'User ID: 10425, প্যাকেজ: 30 Mbps' },
  { title: 'বাড়িওয়ালা (মালিক)', category: 'CONTACT', icon: '🏠', placeholderNumber: '017xxxxxxxx', placeholderDetails: 'ভাড়া প্রতি মাসের ১-৭ তারিখের মধ্যে পরিশোধ' },
  { title: 'ইলেকট্রিশিয়ান', category: 'CONTACT', icon: '⚡', placeholderNumber: '016xxxxxxxx', placeholderDetails: 'জরুরি বিদ্যুৎ মেরামতের জন্য' },
  { title: 'প্লাম্বার (পানি/পাইপ)', category: 'CONTACT', icon: '🔧', placeholderNumber: '018xxxxxxxx', placeholderDetails: 'পানি লাইনে সমস্যা হলে' },
];
