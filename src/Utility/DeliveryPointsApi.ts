import axios from 'axios';
import { ApiResponse, BASE_URL, getAuthHeaders } from './apiConfig';

export interface AvailablePickupOrder {
  orderId: number;
  orderNumber: string;
  storeName: string;
  storeAddress: string;
  sectionName: string;
  dropPoint: string;
  roomNumber: string;
  itemCount: number;
  deliveryType: string;
  amountToCollect: number;
  riderPayout: number;
  storeReadyAt: string;
}

export interface RiderDeliveryOrder {
  orderId: number;
  orderNumber: string;
  status: number;
  statusText: string;
  storeName: string;
  storeAddress: string;
  sectionName: string;
  customerName: string;
  customerPhone: string;
  dropPoint: string;
  roomNumber: string;
  itemCount: number;
  deliveryType: string;
  amountToCollect: number;
  riderPayout: number;
}

export const getAvailablePickupsApi = async (): Promise<ApiResponse<AvailablePickupOrder[]>> => {
  const headers = await getAuthHeaders();
  const res = await axios.get<ApiResponse<AvailablePickupOrder[]>>(`${BASE_URL}/Delivery/available-pickups`, { headers });
  return res.data;
};

export const getMyDeliveriesApi = async (): Promise<ApiResponse<RiderDeliveryOrder[]>> => {
  const headers = await getAuthHeaders();
  const res = await axios.get<ApiResponse<RiderDeliveryOrder[]>>(`${BASE_URL}/Delivery/my-deliveries`, { headers });
  return res.data;
};

export const acceptDeliveryOrderApi = async (orderId: number): Promise<ApiResponse<any>> => {
  const headers = await getAuthHeaders();
  const res = await axios.post<ApiResponse<any>>(`${BASE_URL}/Delivery/orders/${orderId}/accept`, {}, { headers });
  return res.data;
};

export const confirmPickupApi = async (orderId: number): Promise<ApiResponse<any>> => {
  const headers = await getAuthHeaders();
  const res = await axios.post<ApiResponse<any>>(`${BASE_URL}/Delivery/orders/${orderId}/pickup`, {}, { headers });
  return res.data;
};

export const completeDeliveryOrderApi = async (orderId: number, otpCode?: string): Promise<ApiResponse<any>> => {
  const headers = await getAuthHeaders();
  const res = await axios.post<ApiResponse<any>>(
    `${BASE_URL}/Delivery/orders/${orderId}/complete`,
    { otpCode },
    { headers }
  );
  return res.data;
};

// Verify OTP for an order
export const verifyOrderOtpApi = async ({
  orderId,
  otpCode,
}: {
  orderId: number;
  otpCode: string;
}): Promise<ApiResponse<null>> => {
  const endpoint = `${BASE_URL}/Delivery/verify-otp`;
  const headers = await getAuthHeaders();
  try {
    const response = await axios.post<ApiResponse<null>>(
      endpoint,
      { orderId, otpCode },
      { headers }
    );
    return response.data;
  } catch (error) {
    console.error('Error verifying order OTP:', error);
    throw error;
  }
};

// Resend OTP for an order
export const resendOrderOtpApi = async ({
  orderId,
}: {
  orderId: number;
}): Promise<ApiResponse<null>> => {
  const endpoint = `${BASE_URL}/Delivery/resend-otp`;
  const headers = await getAuthHeaders();
  try {
    const response = await axios.post<ApiResponse<null>>(
      endpoint,
      { orderId },
      { headers }
    );
    return response.data;
  } catch (error) {
    console.error('Error resending order OTP:', error);
    throw error;
  }
};

// Cancel an order
export const cancelOrderApi = async ({
  orderId,
}: {
  orderId: number;
}): Promise<ApiResponse<null>> => {
  const endpoint = `${BASE_URL}/Delivery/cancel-order`;
  const headers = await getAuthHeaders();
  try {
    const response = await axios.post<ApiResponse<null>>(endpoint, { orderId }, { headers });
    return response.data;
  } catch (error) {
    console.error('Error cancelling order:', error);
    throw error;
  }
};