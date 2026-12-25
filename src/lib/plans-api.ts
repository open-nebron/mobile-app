import { apiRequest } from './api-client';

export type PlanId = 'free' | 'crystel_lite' | 'crystel';

export interface NebronPlan {
  id: PlanId;
  enabled: boolean;
  highlighted: boolean;
  sortOrder: number;
  name: string;
  tagline: string;
  badgeLabel: string;
  badgeColor: string;
  monthlyPriceInr: number;
  yearlyPriceInr: number;
  monthlyPriceUsd: number;
  yearlyPriceUsd: number;
  trialDays: number;
  features: string[];
  limits: {
    maxFileUploadMb?: number;
    maxStreamQuality?: string;
    maxStreamFps?: number;
    includedBoosts?: number;
    boostDiscountPct?: number;
    zenuxsDriveBoostGb?: number;
    [key: string]: unknown;
  };
}

export interface MyPlanStatus {
  planId: PlanId;
  planName: string;
  badgeLabel: string;
  badgeColor: string;
  billingCycle: 'monthly' | 'yearly' | 'lifetime' | 'custom' | null;
  expiresAt: string | null;
  driveBoostGb: number;
  includedBoosts: number;
  wallet: {
    connected: boolean;
    balance: number;
    currency: string;
    error?: string;
  };
  plans: NebronPlan[];
}

export interface PurchasePlanResult {
  ok: boolean;
  planId: 'crystel_lite' | 'crystel';
  planName: string;
  billingCycle: 'monthly' | 'yearly';
  amountPaid: number;
  currency: string;
  walletBalance: number;
  expiresAt: string;
  driveBoostGb: number;
  driveBoostSynced: boolean;
  includedBoosts: number;
}

export const ZENUXS_WALLET_URL = 'https://auth.zenuxs.in/wallet';

export const plansApi = {
  getPlans: () => apiRequest<{ plans: NebronPlan[] }>('core', '/plans'),
  getMyPlan: () => apiRequest<MyPlanStatus>('core', '/plans/me'),
  purchase: (planId: 'crystel_lite' | 'crystel', billingCycle: 'monthly' | 'yearly') =>
    apiRequest<PurchasePlanResult>('core', '/plans/purchase', {
      method: 'POST',
      body: JSON.stringify({ planId, billingCycle }),
    }),
};
