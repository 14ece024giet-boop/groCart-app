import axios from 'axios';
import { BASE_URL, getAuthHeaders } from './apiConfig';

export interface WalletTransactionDto {
  id: number;
  orderId?: number | null;
  orderNumber?: string | null;
  category: string;
  direction: 'Credit' | 'Debit' | 'Info';
  amount: number;
  balanceAfter: number;
  codCashAfter: number;
  note?: string;
  createdAt: string;
}

export interface MyWalletDto {
  balance: number;
  codCashInHand: number;
  maxRiderCodLimit: number;
  isOverCodLimit: boolean;
  defaultProductCommissionPercent: number;
  isFrozen: boolean;
  updatedAt: string;
  transactions: WalletTransactionDto[];
}

export interface AdminWalletRow {
  userId: string;
  name: string;
  phoneNumber?: string;
  roles: string[];
  storeName?: string | null;
  balance: number;
  codCashInHand: number;
  isOverCodLimit: boolean;
  isFrozen: boolean;
}

export interface AdminFinanceSummaryDto {
  totalWalletLiability: number;
  totalRiderCodHeld: number;
  totalPlatformCommission: number;
  maxRiderCodLimit: number;
  defaultProductCommissionPercent: number;
  wallets: AdminWalletRow[];
}

export const getMyWalletApi = async (): Promise<{ success: boolean; data?: MyWalletDto }> => {
  const headers = await getAuthHeaders();
  const res = await axios.get(`${BASE_URL}/Wallet/my-wallet`, { headers });
  return res.data;
};

export const getAdminFinanceSummaryApi = async (): Promise<{ success: boolean; data?: AdminFinanceSummaryDto }> => {
  const headers = await getAuthHeaders();
  const res = await axios.get(`${BASE_URL}/Wallet/admin/summary`, { headers });
  return res.data;
};

export const adminAdjustWalletApi = async (payload: {
  userId: string;
  amount: number;
  direction: 'Credit' | 'Debit';
  note: string;
}) => {
  const headers = await getAuthHeaders();
  const res = await axios.post(`${BASE_URL}/Wallet/admin/adjust`, payload, { headers });
  return res.data;
};

export const adminSettleRiderCodApi = async (payload: {
  riderUserId: string;
  amount: number;
  note?: string;
}) => {
  const headers = await getAuthHeaders();
  const res = await axios.post(`${BASE_URL}/Wallet/admin/settle-cod`, payload, { headers });
  return res.data;
};

export const updateProductCommissionAdminApi = async (
  productId: number,
  commissionPercent: number | null
) => {
  const headers = await getAuthHeaders();
  const res = await axios.put(
    `${BASE_URL}/Wallet/admin/product-commission`,
    { productId, commissionPercent },
    { headers }
  );
  return res.data;
};

export const updateMasterProductCommissionAdminApi = async (
  masterProductId: number,
  commissionPercent: number | null
) => {
  const headers = await getAuthHeaders();
  const res = await axios.put(
    `${BASE_URL}/Wallet/admin/master-product-commission`,
    { masterProductId, commissionPercent },
    { headers }
  );
  return res.data;
};
