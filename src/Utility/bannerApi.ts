import axios from 'axios';
import { BASE_URL, getAuthHeaders } from './apiConfig';

export interface BannerDto {
  id: number;
  title: string;
  discountText: string;
  badgeText: string;
  buttonText: string;
  imageUrl: string;
  bgColor: string;
  accentColor: string;
  targetCategory?: string;
  isActive: boolean;
}

export interface FlashSaleDto {
  id?: number;
  title: string;
  badgeText: string;
  startTime?: string;
  endTime: string;
  claimedPercentage: number;
  minDiscountPercent?: number;
  maxItems?: number;
  isActive?: boolean;
}

export interface FlashSalePinnedProductDto {
  id: number;
  productId: number;
  productName: string;
  normalPrice: number;
  dealPrice?: number | null;
  allocatedQuantity: number;
  soldQuantity: number;
  maxPerUser: number;
}

export interface FlashSaleAdminCampaignDto {
  id: number;
  title: string;
  badgeText: string;
  startTime: string;
  endTime: string;
  claimedPercentage: number;
  minDiscountPercent: number;
  maxItems: number;
  isActive: boolean;
  productCount: number;
  createdAt: string;
  products?: FlashSalePinnedProductDto[];
}

export const getActiveBannersApi = async () => {
  const response = await axios.get<{ success: boolean; data: BannerDto[] }>(`${BASE_URL}/Banner`);
  return response.data;
};

export const getActiveFlashSaleApi = async () => {
  const response = await axios.get<{
    success: boolean;
    data: { flashSale: FlashSaleDto | null; items: any[] };
  }>(`${BASE_URL}/FlashSale`);
  return response.data;
};

export const getAllFlashSalesAdminApi = async () => {
  const headers = await getAuthHeaders();
  const response = await axios.get<{ success: boolean; data: FlashSaleAdminCampaignDto[] }>(
    `${BASE_URL}/FlashSale/all`,
    { headers }
  );
  return response.data;
};

export const createFlashSaleAdminApi = async (payload: {
  title: string;
  badgeText: string;
  startTime: string;
  endTime: string;
  claimedPercentage: number;
  minDiscountPercent: number;
  maxItems: number;
  isActive: boolean;
}) => {
  const headers = await getAuthHeaders();
  const response = await axios.post(`${BASE_URL}/FlashSale`, payload, { headers });
  return response.data;
};

export const updateFlashSaleAdminApi = async (
  id: number,
  payload: {
    title: string;
    badgeText: string;
    startTime?: string;
    endTime: string;
    claimedPercentage: number;
    minDiscountPercent: number;
    maxItems: number;
    isActive: boolean;
  }
) => {
  const headers = await getAuthHeaders();
  const response = await axios.put(`${BASE_URL}/FlashSale/${id}`, payload, { headers });
  return response.data;
};

export const toggleFlashSaleAdminApi = async (id: number) => {
  const headers = await getAuthHeaders();
  const response = await axios.post(`${BASE_URL}/FlashSale/${id}/toggle`, {}, { headers });
  return response.data;
};

export const deleteFlashSaleAdminApi = async (id: number) => {
  const headers = await getAuthHeaders();
  const response = await axios.delete(`${BASE_URL}/FlashSale/${id}`, { headers });
  return response.data;
};

export const addFlashSaleProductAdminApi = async (
  campaignId: number,
  payload: { productId: number; dealPrice?: number | null; allocatedQuantity: number; maxPerUser: number }
) => {
  const headers = await getAuthHeaders();
  const response = await axios.post(`${BASE_URL}/FlashSale/${campaignId}/products`, payload, { headers });
  return response.data;
};

export const removeFlashSaleProductAdminApi = async (campaignId: number, productId: number) => {
  const headers = await getAuthHeaders();
  const response = await axios.delete(`${BASE_URL}/FlashSale/${campaignId}/products/${productId}`, { headers });
  return response.data;
};
