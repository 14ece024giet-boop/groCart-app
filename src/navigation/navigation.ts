export type RootStackParamList = {
  Welcome: undefined;
  CreateAccount: undefined;
  SignIn: undefined;
  Cart: undefined;
  Main: undefined;
  PromoDetails: undefined;
  PromoCarousel: undefined;
  Favorites: undefined;
  Search: undefined;
  Profile: undefined;
  EditProfile: undefined;
  ManageAddress: undefined;
  Orders: undefined;
  OrderTracking: { orderId: string };
  // ✅ fixed name below
  ProductDetails: { productId: string; sectionType?: 'bestSelling' | 'exclusive' };
  PhoneVerification: undefined;
  OtpVerification: {
    phoneNumber?: string; // For login flow
    userData?: {
      Name: string;
      Email: string;
      PhoneNumber: string;
      Password?: string;
    }; // For registration flow
  };
  CheckoutDetails: { couponCode?: string };
  OrderConfirmation: { qrCodeUrl: string; orders?: any[]; combinedTotalAmount?: number };
  DeliveryOrderDetails: { orderId: number };
  QRScanner: undefined;
  TestQRScannerButton: undefined;
  TestQRScannerButtonScreen: undefined;
  SellerInventory: undefined;
  SellerAddProduct: undefined;
  SellerOrders: undefined;
  RiderDashboard: undefined;
  AdminMasterCatalog: undefined;
  Wallet: undefined;
  ServiceUnavailable: {
    pinCode?: string;
    localityName?: string;
    message?: string;
  } | undefined;
};
