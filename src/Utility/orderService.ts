import axios from 'axios';
import { ApiResponse, BASE_URL, getAuthHeaders } from './apiConfig';

// --- Types ---
export interface OrderItem {
  productId: string;
  quantity: number;
}

export interface CreateOrderPayload {
  items: OrderItem[];
  deliveryType: 'COD' | 'Wallet';
  couponCode?: string;

  // ✅ Add these
  deliveryPointId: number;
  recipientName: string;
  roomNumber: string;
  additionalInfo: string;
  pinCode?: string;
  latitude?: number;
  longitude?: number;
}


export interface SplitOrderSummary {
  orderId: number;
  orderNumber: string;
  storeName: string;
  sectionName: string;
  deliveryFee: number;
  totalAmount: number;
  deliveryPin?: string;
  distanceKm?: number;
  qrCodeUrl: string;
  QRCodeUrl?: string;
}

export interface StoreCheckoutBreakdown {
  sellerId: string;
  storeName: string;
  sectionName: string;
  itemCount: number;
  subtotal: number;
  discount: number;
  deliveryFee: number;
  baseDeliveryFee?: number;
  extraDistanceFee?: number;
  baseDistanceKm?: number;
  distanceKm?: number;
  maxDeliveryRadiusKm?: number;
  perKmFeeAfterBase?: number;
  isDeliverable?: boolean;
  restrictionReason?: string | null;
  localityName?: string | null;
  pinCode?: string | null;
  freeDeliveryThreshold: number;
  freeDeliveryRemaining: number;
  storeTotal: number;
}

export interface CheckoutSummaryResponse {
  subtotal: number;
  discount: number;
  deliveryFee: number;
  grandTotal: number;
  storeOrderCount: number;
  allStoresDeliverable?: boolean;
  deliveryRestrictionMessage?: string | null;
  customerLocalityName?: string | null;
  customerPinCode?: string | null;
  storeBreakdowns: StoreCheckoutBreakdown[];
}

export interface OrderResponse {
  orderId?: number;
  qrCodeUrl: string;
  QRCodeUrl?: string;
  checkoutBatchId?: string;
  orderCount?: number;
  combinedDeliveryFee?: number;
  combinedTotalAmount?: number;
  orders?: SplitOrderSummary[];
}

export const getCheckoutSummaryApi = async (
  cartItems: OrderItem[],
  deliveryType: string = 'COD',
  couponCode?: string,
  location?: {
    deliveryPointId?: number;
    pinCode?: string;
    latitude?: number;
    longitude?: number;
  }
): Promise<ApiResponse<CheckoutSummaryResponse>> => {
  const endpoint = `${BASE_URL}/Checkout/summary`;
  const headers = await getAuthHeaders();
  const response = await axios.post<ApiResponse<CheckoutSummaryResponse>>(
    endpoint,
    {
      cartItems,
      deliveryType,
      couponCode,
      ...(location?.deliveryPointId ? { deliveryPointId: location.deliveryPointId } : {}),
      ...(location?.pinCode ? { pinCode: location.pinCode } : {}),
      ...(location?.latitude !== undefined ? { latitude: location.latitude } : {}),
      ...(location?.longitude !== undefined ? { longitude: location.longitude } : {}),
    },
    { headers }
  );
  return response.data;
};



// --- API Function ---
export const createOrderApi = async (
  payload: CreateOrderPayload
): Promise<ApiResponse<OrderResponse>> => {
  const endpoint = `${BASE_URL}/Order/place-order`;

 const headers = await getAuthHeaders();

console.log('Order Payload:', JSON.stringify(payload, null, 2));

  try {
    const response = await axios.post<ApiResponse<OrderResponse>>(endpoint, payload, { headers });
    return response.data;
  } catch (error: any) {
    // Optionally, you could normalize the error shape here
    console.error('Error placing order:', error);
    throw new Error(
      error?.response?.data?.message || 'Failed to place order. Please try again.'
    );
  }
};
