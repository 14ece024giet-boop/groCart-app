import axios from 'axios';
import { BASE_URL, getAuthHeaders } from './apiConfig';

export interface DeliveryFeeConfigDto {
  id?: number;
  freeDeliveryThreshold: number;
  standardDeliveryFee: number;
  baseDistanceKm: number;
  perKmFeeAfterBase: number;
  maxDeliveryRadiusKm: number;
  roadWindingFactor: number;
  minRiderPayout: number;
  defaultProductCommissionPercent: number;
  maxRiderCodLimit: number;
  freeOverBaseDistanceOnly: boolean;
  chargeRoundUpPerKm: boolean;
  isActive: boolean;
}

export const DEFAULT_DELIVERY_CONFIG: DeliveryFeeConfigDto = {
  freeDeliveryThreshold: 499,
  standardDeliveryFee: 20,
  baseDistanceKm: 2,
  perKmFeeAfterBase: 6,
  maxDeliveryRadiusKm: 5,
  roadWindingFactor: 1.25,
  minRiderPayout: 25,
  defaultProductCommissionPercent: 5,
  maxRiderCodLimit: 2000,
  freeOverBaseDistanceOnly: true,
  chargeRoundUpPerKm: true,
  isActive: true,
};

export const getDeliveryFeeConfigApi = async (): Promise<{ success: boolean; data: DeliveryFeeConfigDto }> => {
  try {
    const response = await axios.get(`${BASE_URL}/Delivery/fee-config`, { timeout: 3000 });
    if (response.data && response.data.data) {
      return {
        success: true,
        data: { ...DEFAULT_DELIVERY_CONFIG, ...response.data.data },
      };
    }
    return { success: true, data: DEFAULT_DELIVERY_CONFIG };
  } catch {
    return { success: true, data: DEFAULT_DELIVERY_CONFIG };
  }
};

export const updateDeliveryFeeConfigApi = async (
  config: DeliveryFeeConfigDto
): Promise<{ success: boolean; message?: string; data?: DeliveryFeeConfigDto }> => {
  const headers = await getAuthHeaders();
  const response = await axios.put(`${BASE_URL}/Delivery/fee-config`, config, { headers });
  return response.data;
};

export const checkServiceabilityApi = async (params?: {
  pinCode?: string;
  deliveryPointId?: number;
  latitude?: number;
  longitude?: number;
}) => {
  const headers = await getAuthHeaders().catch(() => ({}));
  const response = await axios.get(`${BASE_URL}/Delivery/serviceability`, {
    params: params || {},
    headers,
    timeout: 5000,
  });
  return response.data;
};

/**
 * Checks whether the currently logged-in user's saved location is serviceable.
 * Never throws on network errors so login doesn't hang.
 */
export const checkMyAreaServiceabilityApi = async (): Promise<{
  serviceable: boolean;
  hasSavedAddress?: boolean;
  needsLocationSetup?: boolean;
  pinCode?: string;
  localityName?: string;
  message?: string;
}> => {
  try {
    const res = await checkServiceabilityApi();
    return {
      serviceable: res?.serviceable !== false,
      hasSavedAddress: Boolean(res?.hasSavedAddress),
      needsLocationSetup: Boolean(res?.needsLocationSetup),
      pinCode: res?.pinCode || res?.locality?.pinCode,
      localityName: res?.locality?.name,
      message: res?.message,
    };
  } catch {
    return { serviceable: true };
  }
};

export const updateDeliveryPointAdminApi = async (
  id: number,
  payload: {
    name: string;
    address: string;
    pinCode?: string;
    city?: string;
    latitude?: number;
    longitude?: number;
    isActive: boolean;
  }
) => {
  const headers = await getAuthHeaders();
  const response = await axios.put(`${BASE_URL}/DeliveryPoint/${id}`, payload, { headers });
  return response.data;
};

export const createDeliveryPointAdminApi = async (payload: {
  name: string;
  address: string;
  pinCode?: string;
  city?: string;
  latitude?: number;
  longitude?: number;
  isActive: boolean;
}) => {
  const headers = await getAuthHeaders();
  const response = await axios.post(`${BASE_URL}/DeliveryPoint/add`, payload, { headers });
  return response.data;
};

export const getAdminSellersApi = async () => {
  const headers = await getAuthHeaders();
  const response = await axios.get(`${BASE_URL}/admin/sellers`, { headers });
  return response.data;
};

export const updateSellerLocationAdminApi = async (
  sellerId: string,
  payload: {
    address?: string;
    pinCode?: string;
    city?: string;
    latitude?: number;
    longitude?: number;
    deliveryRadiusKm?: number | null;
    restrictToAllowedZones: boolean;
    allowedDeliveryPointIds?: number[];
  }
) => {
  const headers = await getAuthHeaders();
  const response = await axios.put(`${BASE_URL}/admin/sellers/${sellerId}/location`, payload, { headers });
  return response.data;
};

export const getAdminUsersApi = async () => {
  const headers = await getAuthHeaders();
  const response = await axios.get(`${BASE_URL}/admin/sellers/users`, { headers });
  return response.data;
};

export const updateUserRolesAdminApi = async (
  userId: string,
  payload: { roles: string[]; storeName?: string; allowedSectionIds?: number[] }
) => {
  const headers = await getAuthHeaders();
  const response = await axios.put(`${BASE_URL}/admin/sellers/users/${userId}/roles`, payload, { headers });
  return response.data;
};

export const approveSellerAdminApi = async (sellerId: string, allowedSectionIds?: number[]) => {
  const headers = await getAuthHeaders();
  const response = await axios.put(
    `${BASE_URL}/admin/sellers/approve/${sellerId}`,
    { allowedSectionIds },
    { headers }
  );
  return response.data;
};

export const updateSellerSectionsAdminApi = async (sellerId: string, sectionIds: number[]) => {
  const headers = await getAuthHeaders();
  const response = await axios.put(
    `${BASE_URL}/admin/sellers/${sellerId}/sections`,
    { sectionIds },
    { headers }
  );
  return response.data;
};

export const getAllSectionsAdminApi = async () => {
  const response = await axios.get(`${BASE_URL}/Section`);
  return response.data;
};
