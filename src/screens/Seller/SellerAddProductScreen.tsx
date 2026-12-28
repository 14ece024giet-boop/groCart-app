import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Image,
  ScrollView,
  ActivityIndicator,
  Alert,
  SafeAreaView,
  KeyboardAvoidingView,
  Platform,
  Animated,
  Modal,
  StatusBar,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import axios from 'axios';
import { BASE_URL, getAuthHeaders, resolveImageUrl } from '../../Utility/apiConfig';
import { RestrictedAccessView, RoleCheckingView, useRoleAccess } from '../../components/RoleGuard';
import { buildStudioSearchQuery, searchBingProductImagesFromPhone } from '../../Services/phoneBingImageSearch';

interface SelectedProductModel {
  name: string;
  brandName: string;
  categoryName: string;
  unitSize: string;
  imageUrl: string;
  rawUploadedFrontImage?: string;
  backImageUrl?: string;
  suggestedImages?: string[];
  description: string;
  barcode: string;
  source?: string;
  promoOffer?: string;
  mrp?: number;
  manufacturer?: string;
  hsnCode?: string;
  ingredients?: string;
  mfgDate?: string;
  expiryDate?: string;
  batchNumber?: string;
  reviewRequired?: boolean;
  masterProductId?: number;
  sellerProductId?: number;
  inSellerStore?: boolean;
  currentStorePrice?: number;
  currentStoreDiscountPrice?: number;
  currentStoreStock?: number;
  sectionId?: number;
  sectionName?: string;
  isSectionAllowed?: boolean;
  sectionRestrictionMessage?: string;
}

interface AllowedSectionModel {
  id: number;
  name: string;
  slug: string;
  categories?: Array<{ id: number; name: string; sectionId: number; sectionName: string }>;
}

export default function SellerAddProductScreen() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { checking, authorized, authenticated, userRoles, primaryRole } = useRoleAccess(['Seller']);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isAiScanning, setIsAiScanning] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showManualInput, setShowManualInput] = useState(false);

  // Camera Live Barcode Scanner State
  const [isCameraScannerOpen, setIsCameraScannerOpen] = useState(false);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [hasScannedBarcode, setHasScannedBarcode] = useState(false);

  // Progress Bar & Step States for AI Fallback
  const [scanStep, setScanStep] = useState('');
  const [scanPercent, setScanPercent] = useState(0);
  const progressAnim = useRef(new Animated.Value(0)).current;

  // Selected Product Data to Publish
  const [selectedProduct, setSelectedProduct] = useState<SelectedProductModel | null>(null);

  // Seller Admin-Allowed Sections State
  const [allowedSections, setAllowedSections] = useState<AllowedSectionModel[]>([]);
  const [loadingSections, setLoadingSections] = useState(true);
  const [hasSellerProfile, setHasSellerProfile] = useState(true);

  useEffect(() => {
    if (!authorized) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    (async () => {
      try {
        const headers = await getAuthHeaders();
        const res = await fetch(`${BASE_URL}/Section/my-allowed`, { headers, signal: controller.signal });
        const json = await res.json();
        if (json?.success && json?.data) {
          setHasSellerProfile(json.data.hasSellerProfile !== false);
          setAllowedSections(Array.isArray(json.data.allowedSections) ? json.data.allowedSections : []);
        }
      } catch (e) {
        console.log('Notice loading allowed seller sections:', e);
      } finally {
        clearTimeout(timer);
        setLoadingSections(false);
      }
    })();
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [authorized]);

  // Packaging Photos Preview
  const [frontPhotoUri, setFrontPhotoUri] = useState<string | null>(null);
  const [backPhotoUri, setBackPhotoUri] = useState<string | null>(null);

  // Rich Visual Product Showcase State (Replaces text notification dialog)
  const [showProductShowcase, setShowProductShowcase] = useState(false);
  const [showcasePhotoTab, setShowcasePhotoTab] = useState<'front' | 'back'>('front');
  const [showFullscreenPhoto, setShowFullscreenPhoto] = useState(false);
  const [fullscreenUri, setFullscreenUri] = useState<string | null>(null);
  const [imageSearchQuery, setImageSearchQuery] = useState('');
  const [isSearchingImages, setIsSearchingImages] = useState(false);
  const scrollViewRef = useRef<any>(null);

  // Seller Editable Pricing & Stock
  const [price, setPrice] = useState('');
  const [discountPrice, setDiscountPrice] = useState('');
  const [stockQuantity, setStockQuantity] = useState('50');
  const [isNewPackSize, setIsNewPackSize] = useState(false);

  // "Already in Your Store" Restock & Update Modal State
  const [showRestockModal, setShowRestockModal] = useState(false);
  const [restockAddQty, setRestockAddQty] = useState('10');
  const [restockMrp, setRestockMrp] = useState('');
  const [restockSellingPrice, setRestockSellingPrice] = useState('');
  const [restockBatch, setRestockBatch] = useState('');
  const [restockMfgDate, setRestockMfgDate] = useState('');
  const [restockExpiryDate, setRestockExpiryDate] = useState('');
  const [isRestocking, setIsRestocking] = useState(false);

  const updateProgress = (stepText: string, percent: number) => {
    setScanStep(stepText);
    setScanPercent(percent);
    Animated.timing(progressAnim, {
      toValue: percent,
      duration: 350,
      useNativeDriver: false,
    }).start();
  };

  // =========================================================================
  // OPTION 1: LIVE CAMERA BARCODE SCANNER
  // =========================================================================
  const openLiveCameraScanner = async () => {
    if (!cameraPermission?.granted) {
      const res = await requestCameraPermission();
      if (!res.granted) {
        Alert.alert('Camera Permission Required', 'Please enable camera permission in your phone settings to scan barcodes.');
        return;
      }
    }
    setHasScannedBarcode(false);
    setIsCameraScannerOpen(true);
  };

  const handleLiveBarcodeScanned = (scanEvent: { data: string; type?: string }) => {
    if (hasScannedBarcode) return;
    const scannedDigits = scanEvent?.data?.trim().replace(/[^0-9]/g, '');
    if (!scannedDigits || scannedDigits.length < 6) return;

    setHasScannedBarcode(true);
    setIsCameraScannerOpen(false);
    setBarcodeInput(scannedDigits);

    // Immediately trigger Master DB lookup
    executeBarcodeLookup(scannedDigits);
  };

  // =========================================================================
  // OPTION 2: MANUAL BARCODE DIGITS SUBMISSION
  // =========================================================================
  const handleManualBarcodeSubmit = () => {
    const cleanDigits = barcodeInput.trim().replace(/[^0-9]/g, '');
    if (!cleanDigits || cleanDigits.length < 6) {
      Alert.alert(
        'Valid Barcode Required',
        'Please enter a valid 8 to 14 digit barcode number (EAN/UPC), or tap "Scan Barcode with Camera".'
      );
      return;
    }
    executeBarcodeLookup(cleanDigits);
  };

  // =========================================================================
  // STEP 2: LOOKUP MASTER DATABASE (SQL Server • 0 AI Cost)
  // =========================================================================
  const executeBarcodeLookup = async (barcode: string) => {
    setIsLoading(true);
    setSelectedProduct(null);
    setFrontPhotoUri(null);
    setBackPhotoUri(null);

    try {
      setIsNewPackSize(false);
      const headers = await getAuthHeaders();
      const res = await fetch(`${BASE_URL}/v2/product-identity/lookup/${encodeURIComponent(barcode)}`, { headers });
      const resJson = await res.json();

      if (resJson && resJson.success && resJson.data) {
        const item = resJson.data;

        if (item.isFound) {
          const model: SelectedProductModel = {
            name: item.productName || '',
            brandName: item.brandName || 'Generic',
            categoryName: item.categoryName || 'Groceries',
            unitSize: item.unitSize || '1 Unit',
            imageUrl: item.imageUrl || '',
            backImageUrl: item.backImageUrl || '',
            description: item.description || '',
            barcode: barcode,
            source: item.inSellerStore
              ? 'Already in Your Store'
              : 'Master Product Database (Instant • 0 AI Cost)',
            mrp: item.mrp,
            manufacturer: item.manufacturer,
            hsnCode: item.hsnCode,
            ingredients: item.ingredients,
            mfgDate: item.mfgDate,
            expiryDate: item.expiryDate,
            batchNumber: item.batchNumber,
            reviewRequired: false,
            masterProductId: item.masterProductId,
            sellerProductId: item.sellerProductId,
            inSellerStore: Boolean(item.inSellerStore),
            currentStorePrice: item.currentStorePrice,
            currentStoreDiscountPrice: item.currentStoreDiscountPrice,
            currentStoreStock: item.currentStoreStock,
            sectionId: item.sectionId,
            sectionName: item.sectionName,
            isSectionAllowed: item.isSectionAllowed !== false,
            sectionRestrictionMessage: item.sectionRestrictionMessage,
          };

          selectProduct(model);

          if (model.isSectionAllowed === false && model.sectionRestrictionMessage) {
            Alert.alert('Section Restricted', model.sectionRestrictionMessage);
          }

          const effectiveMrp = item.currentStorePrice || item.mrp;
          if (effectiveMrp && effectiveMrp > 0) {
            setPrice(effectiveMrp.toString());
            setDiscountPrice((item.currentStoreDiscountPrice || effectiveMrp).toString());
          }

          if (item.inSellerStore && item.sellerProductId) {
            openRestockModalForItem(model);
          } else {
            setShowcasePhotoTab('front');
            setShowProductShowcase(true);
          }

          setIsLoading(false);
          return;
        } else if (item.promptPhotos) {
          // Barcode not in Master DB -> Trigger Step 3 (Dual-Photo AI fallback)
          setIsLoading(false);
          handleBarcodeNotFound(barcode);
          return;
        }
      }
      setIsLoading(false);
      handleBarcodeNotFound(barcode);
    } catch (e) {
      console.log('Master barcode lookup error:', e);
      setIsLoading(false);
      handleBarcodeNotFound(barcode);
    }
  };

  const handleBarcodeNotFound = (scannedCode: string) => {
    Alert.alert(
      'Barcode Not in Master Database',
      `Barcode "${scannedCode}" was not found in the catalog.\n\nPlease snap the Front photo (and optional Back photo) of the physical packet so AI can extract the product facts for your review.`,
      [
        {
          text: '📸 Snap Packaging Photos',
          onPress: () => promptCapturePackagingPhotos(scannedCode),
        },
        {
          text: 'Enter Details Manually',
          onPress: () => {
            selectProduct({
              name: '',
              barcode: scannedCode,
              brandName: '',
              categoryName: 'General Grocery',
              unitSize: '1 Unit',
              imageUrl: '',
              description: 'Custom store item.',
              source: 'Manual Barcode Entry',
              reviewRequired: false,
            });
          },
        },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  // =========================================================================
  // CAPTURE PACKAGING PHOTOS (Strictly 2 Choices: Gallery or Camera 1-4)
  // =========================================================================
  const promptCapturePackagingPhotos = async (code: string) => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        const libPermission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!libPermission.granted) {
          Alert.alert('Permission Needed', 'Camera permission is required to capture packaging photos.');
          return;
        }
      }

      Alert.alert(
        'Add Packaging Photos',
        'Choose how you want to add product packaging photos:',
        [
          {
            text: '🖼️ 1. Choose from Gallery',
            onPress: () => pickPhotosFromGallery(code),
          },
          {
            text: '📸 2. Camera (1 to 4 Photos)',
            onPress: () => startMultiCameraCapture(code),
          },
          { text: 'Cancel', style: 'cancel' },
        ]
      );
    } catch (err: any) {
      Alert.alert('Camera Error', err.message || 'Unable to open camera.');
    }
  };

  // Option 2: Camera Multi-Photo Capture (1 to 4 photos with prompt after each)
  const startMultiCameraCapture = async (code: string) => {
    const collectedPhotos: ImagePicker.ImagePickerAsset[] = [];

    const snapNextPhoto = async (photoIndex: number) => {
      try {
        const res = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          quality: 0.8,
          base64: true,
        });

        if (!res.canceled && res.assets && res.assets[0]) {
          const newAsset = res.assets[0];
          collectedPhotos.push(newAsset);

          if (photoIndex === 1) {
            setFrontPhotoUri(newAsset.uri);
          } else if (photoIndex === 2) {
            setBackPhotoUri(newAsset.uri);
          }

          if (photoIndex < 4) {
            Alert.alert(
              `Photo ${photoIndex} Captured!`,
              `Would you like to snap another angle (e.g. back label, ingredients, MRP)?\n\n(${collectedPhotos.length}/4 photos captured)`,
              [
                {
                  text: `📸 Take Photo ${photoIndex + 1} of 4`,
                  onPress: () => snapNextPhoto(photoIndex + 1),
                },
                {
                  text: '✨ Done (Analyze Now)',
                  onPress: () => processCapturedPhotosWithAi(code, collectedPhotos),
                },
              ],
              { cancelable: false }
            );
          } else {
            // Reached maximum 4 photos
            processCapturedPhotosWithAi(code, collectedPhotos);
          }
        } else if (collectedPhotos.length > 0) {
          // User backed out of taking next photo; proceed with existing ones
          processCapturedPhotosWithAi(code, collectedPhotos);
        }
      } catch (err: any) {
        Alert.alert('Camera Error', err.message || 'Unable to take photo.');
      }
    };

    snapNextPhoto(1);
  };

  // Option 1: Gallery Multi-Select (up to 4 photos)
  const pickPhotosFromGallery = async (code: string) => {
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: 4,
        quality: 0.8,
        base64: true,
      });

      if (!res.canceled && res.assets && res.assets.length > 0) {
        setFrontPhotoUri(res.assets[0].uri);
        if (res.assets.length > 1) {
          setBackPhotoUri(res.assets[1].uri);
        }
        processCapturedPhotosWithAi(code, res.assets.slice(0, 4));
      }
    } catch (err: any) {
      Alert.alert('Gallery Error', err.message || 'Unable to select images.');
    }
  };

  // =========================================================================
  // AI PACKAGING EXTRACTION + MASTER DB PRE-CHECK + STUDIO PACKSHOT
  // =========================================================================
  const processCapturedPhotosWithAi = async (
    barcode: string,
    photos: ImagePicker.ImagePickerAsset[]
  ) => {
    if (!photos || photos.length === 0) return;

    const frontAsset = photos[0];
    const backAsset = photos.length > 1 ? photos[1] : null;

    setIsAiScanning(true);
    updateProgress('🔍 Checking Master Database...', 15);

    try {
      const authHeaders = await getAuthHeaders();

      // 1. MASTER DB PRE-CHECK: If barcode is already known & valid, query Master DB first (0 AI cost, instant return!)
      if (barcode && !barcode.startsWith('PACK-') && barcode.replace(/[^0-9]/g, '').length >= 6) {
        try {
          const lookupRes = await fetch(`${BASE_URL}/v2/product-identity/lookup/${encodeURIComponent(barcode)}`, {
            headers: authHeaders,
          });
          const lookupJson = await lookupRes.json();
          if (lookupJson?.success && lookupJson.data?.isFound) {
            const item = lookupJson.data;
            console.log('⚡ [Master DB Pre-Check] Found product in catalog, skipping AI extraction:', item.productName);
            selectProduct({
              name: item.productName || '',
              brandName: item.brandName || 'Generic',
              categoryName: item.categoryName || 'Groceries',
              unitSize: item.unitSize || '1 Unit',
              imageUrl: item.imageUrl || '',
              backImageUrl: item.backImageUrl || '',
              description: item.description || '',
              barcode: barcode,
              source: 'Master Product Database (Instant • 0 AI Cost)',
              mrp: item.mrp,
              manufacturer: item.manufacturer,
              hsnCode: item.hsnCode,
              ingredients: item.ingredients,
              mfgDate: item.mfgDate,
              expiryDate: item.expiryDate,
              batchNumber: item.batchNumber,
              reviewRequired: false,
            });

            if (item.mrp && item.mrp > 0) {
              setPrice(item.mrp.toString());
              setDiscountPrice((item.mrp * 0.95).toFixed(0));
            }

            setShowcasePhotoTab('front');
            setShowProductShowcase(true);
            return;
          }
        } catch (checkErr) {
          console.log('[Master DB Pre-Check] Error, proceeding to AI extraction:', checkErr);
        }
      }

      updateProgress('📷 Uploading packaging photos...', 35);
      let json: any = null;

      setTimeout(() => updateProgress('🧠 AI reading product details & brand...', 65), 1000);
      setTimeout(() => updateProgress('✨ Preparing studio packshot review...', 90), 2500);

      // Strategy A: Base64 JSON (Reliable, avoids React Native FormData bugs)
      if (frontAsset.base64) {
        try {
          const b64Res = await axios.post(
            `${BASE_URL}/v2/product-identity/extract-from-base64`,
            {
              barcode,
              frontBase64: frontAsset.base64,
              backBase64: backAsset?.base64 || null,
            },
            {
              headers: {
                ...authHeaders,
                'Content-Type': 'application/json',
              },
              timeout: 60000,
            }
          );
          json = b64Res.data;
        } catch (b64Err: any) {
          console.log('[Base64 upload attempt notice]:', b64Err?.message);
        }
      }

      // Strategy B: Axios Multipart FormData Fallback
      if (!json || !json.success) {
        const formData = new FormData();
        formData.append('barcode', barcode);

        const frontParts = frontAsset.uri.split('.');
        const frontExt = frontParts[frontParts.length - 1] || 'jpeg';
        formData.append('frontPhoto', {
          uri: frontAsset.uri,
          name: `front_${barcode}.${frontExt}`,
          type: `image/${frontExt === 'jpg' ? 'jpeg' : frontExt}`,
        } as any);

        if (backAsset) {
          const backParts = backAsset.uri.split('.');
          const backExt = backParts[backParts.length - 1] || 'jpeg';
          formData.append('backPhoto', {
            uri: backAsset.uri,
            name: `back_${barcode}.${backExt}`,
            type: `image/${backExt === 'jpg' ? 'jpeg' : backExt}`,
          } as any);
        }

        const multipartRes = await axios.post(
          `${BASE_URL}/v2/product-identity/extract-from-photos`,
          formData,
          {
            headers: {
              ...authHeaders,
              'Content-Type': 'multipart/form-data',
            },
            timeout: 60000,
          }
        );
        json = multipartRes.data;
      }

      console.log('[AI Mobile Flow] Response payload from API:', JSON.stringify(json, null, 2));
      updateProgress('✅ Done!', 100);

      if (json && json.success && json.data && json.data.productName) {
        const d = json.data;
        const packSize = d.netContent?.value
          ? `${d.netContent.value} ${d.netContent.unit || ''}`.trim()
          : '1 Unit';

        console.log('[AI Mobile Flow] Successfully extracted packaging details:', {
          productName: d.productName,
          brand: d.brand,
          category: d.category,
          packSize,
          mrp: d.mrp,
          manufacturer: d.manufacturer
        });

        const pLower = (d.productName || '').toLowerCase();
        const bLower = (d.brand || '').toLowerCase();
        const serverRawFront = d.rawUploadedFrontImage
          ? resolveImageUrl(d.rawUploadedFrontImage)
          : '';
        const isPermanentCdnRaw =
          serverRawFront.includes('cloudinary.com') ||
          serverRawFront.includes('.blob.core.windows.net');
        const rawUploadedFront = isPermanentCdnRaw ? serverRawFront : frontAsset.uri;

        let finalImageUrl = d.frontImage ? resolveImageUrl(d.frontImage) : rawUploadedFront;
        const isEphemeralServerUpload =
          finalImageUrl.includes('/uploads/products/') &&
          !finalImageUrl.includes('cloudinary.com') &&
          !finalImageUrl.includes('.blob.core.windows.net');
        if (isEphemeralServerUpload && finalImageUrl === serverRawFront) {
          finalImageUrl = rawUploadedFront;
        }

        // 🌟 Identical Professional Studio Packshot Fallback for Known Seed Assets
        if (pLower.includes('catch') && (pLower.includes('raita') || pLower.includes('sprinkler') || pLower.includes('masala'))) {
          finalImageUrl = resolveImageUrl('/uploads/products/catch_sprinkler_raita_masala.jpg');
        } else if ((pLower.includes('boroplus') || bLower.includes('boroplus')) && (pLower.includes('lotion') || pLower.includes('doodh') || pLower.includes('kesar') || pLower.includes('body'))) {
          finalImageUrl = resolveImageUrl('/uploads/products/boroplus_doodh_kesar_body_lotion_400ml.jpg');
        } else if (pLower.includes('parachute') || bLower.includes('parachute') || (pLower.includes('coconut') && pLower.includes('oil'))) {
          finalImageUrl = resolveImageUrl('/uploads/products/parachute_pure_coconut_oil_600ml.jpg');
        }

        const defaultSearchText = buildStudioSearchQuery(d.productName || '', d.brand, packSize);
        setImageSearchQuery(defaultSearchText);

        const rawSuggested: string[] = Array.isArray(d.suggestedImages) ? d.suggestedImages : [];
        let normalizedSuggested = Array.from(
          new Set(
            [finalImageUrl, ...rawSuggested.map((u) => resolveImageUrl(u))]
              .filter((u): u is string => Boolean(u))
          )
        );

        const hasServerStudioPackshot = normalizedSuggested.some((u) => {
          if (!u || u === rawUploadedFront || u === serverRawFront || u.startsWith('file://')) return false;
          return !u.includes('/uploads/products/') || u.includes('cloudinary.com') || u.includes('.blob.core.windows.net');
        });
        if (!hasServerStudioPackshot && defaultSearchText) {
          updateProgress('Searching studio packshots on device...', 96);
          const phoneBingHits = await searchBingProductImagesFromPhone(defaultSearchText, d.brand, 5);
          if (phoneBingHits.length > 0) {
            finalImageUrl = phoneBingHits[0];
            normalizedSuggested = Array.from(new Set([...phoneBingHits, ...normalizedSuggested]));
          }
        }

        // If AI extracted a physical barcode from the package back panel, resolve it
        const resolvedBarcode = (d.barcode && !d.barcode.startsWith('PACK') && d.barcode.replace(/[^0-9]/g, '').length >= 6)
          ? d.barcode
          : barcode;

        const extractedModel: SelectedProductModel = {
          name: d.productName,
          brandName: d.brand || 'Generic',
          categoryName: d.category || 'General Grocery',
          unitSize: packSize,
          imageUrl: finalImageUrl,
          rawUploadedFrontImage: rawUploadedFront,
          backImageUrl: d.backImage || (backAsset ? backAsset.uri : undefined),
          suggestedImages: normalizedSuggested,
          description: d.notes || `${d.productName} by ${d.brand || 'Generic'}`,
          barcode: resolvedBarcode,
          source: d.inSellerStore ? 'Already in Your Store' : 'AI Verified Product Packaging',
          mrp: d.mrp || undefined,
          manufacturer: d.manufacturer || undefined,
          hsnCode: d.hsnCode || undefined,
          ingredients: d.ingredients || undefined,
          mfgDate: d.mfgDate || undefined,
          expiryDate: d.expiryDate || undefined,
          batchNumber: d.batchNumber || undefined,
          reviewRequired: true,
          masterProductId: d.masterProductId || undefined,
          sellerProductId: d.sellerProductId || undefined,
          inSellerStore: Boolean(d.inSellerStore),
          currentStorePrice: d.currentStorePrice || undefined,
          currentStoreDiscountPrice: d.currentStoreDiscountPrice || undefined,
          currentStoreStock: d.currentStoreStock ?? undefined,
          sectionId: d.sectionId || undefined,
          sectionName: d.sectionName || d.section || undefined,
          isSectionAllowed: d.isSectionAllowed !== false,
          sectionRestrictionMessage: d.sectionRestrictionMessage || undefined,
        };

        setIsNewPackSize(false);
        selectProduct(extractedModel);

        if (extractedModel.isSectionAllowed === false && extractedModel.sectionRestrictionMessage) {
          Alert.alert('Section Not Allowed', extractedModel.sectionRestrictionMessage);
        }

        if (d.mrp && d.mrp > 0) {
          setPrice(d.mrp.toString());
          // Set default selling price to printed MRP - seller decides final price
          setDiscountPrice(d.mrp.toString());
        } else {
          setPrice('');
          setDiscountPrice('');
        }

        // If already in this seller's store (caught via barcode OR Brand+Name+Size), open Restock & Update modal
        if (d.inSellerStore && d.sellerProductId) {
          openRestockModalForItem(extractedModel);
        } else {
          // ✨ Show Rich Visual Product Showcase with Searched Studio Packshot
          setShowcasePhotoTab('front');
          setShowProductShowcase(true);
        }
      } else {
        const errorDetail = json?.message || (json?.data && !json.data.productName ? 'AI could not read the product name from the image. Ensure the packaging text is sharp, well-lit, and facing the camera.' : 'Could not auto-extract fields.');
        console.warn('[AI Mobile Flow] Extraction failed or incomplete:', errorDetail, json);
        setPrice('');
        setDiscountPrice('');
        selectProduct({
          name: '',
          brandName: '',
          categoryName: 'General Grocery',
          unitSize: '1 Unit',
          imageUrl: frontAsset.uri,
          rawUploadedFrontImage: frontAsset.uri,
          barcode: barcode,
          description: 'Packaged grocery item.',
          source: 'Manual Photo Entry',
          reviewRequired: true,
        });
        Alert.alert('AI Extraction Notice', `${errorDetail}\n\nPlease fill in the details and Printed MRP manually or retake a sharper photo.`);
      }
    } catch (e: any) {
      console.error('[AI Mobile Flow Error]', e);
      setPrice('');
      setDiscountPrice('');
      selectProduct({
        name: '',
        brandName: '',
        categoryName: 'General Grocery',
        unitSize: '1 Unit',
        imageUrl: frontAsset.uri,
        rawUploadedFrontImage: frontAsset.uri,
        barcode: barcode,
        description: 'Packaged grocery item.',
        source: 'Manual Photo Entry',
        reviewRequired: true,
      });
      Alert.alert('AI Service Notice', `Unable to extract details from AI: ${e?.message || 'Network error'}. Please fill in product details and Printed MRP manually.`);
    } finally {
      setIsAiScanning(false);
      setScanStep('');
      setScanPercent(0);
      progressAnim.setValue(0);
    }
  };

  const selectProduct = (item: SelectedProductModel) => {
    setSelectedProduct(item);
    if (item.mrp) setPrice(item.mrp.toString());
    if (item.rawUploadedFrontImage) {
      setFrontPhotoUri(item.rawUploadedFrontImage);
    } else if (item.imageUrl) {
      setFrontPhotoUri(item.imageUrl);
    }
    if (item.backImageUrl) setBackPhotoUri(item.backImageUrl);
  };

  const openRestockModalForItem = (item: SelectedProductModel) => {
    const existingMrp = item.currentStorePrice || item.mrp || 0;
    const existingSell = item.currentStoreDiscountPrice || existingMrp;
    setRestockAddQty('10');
    setRestockMrp(existingMrp > 0 ? existingMrp.toString() : '');
    setRestockSellingPrice(existingSell > 0 ? existingSell.toString() : '');
    setRestockBatch(item.batchNumber || '');
    setRestockMfgDate(item.mfgDate || '');
    setRestockExpiryDate(item.expiryDate || '');
    setShowRestockModal(true);
  };

  const handleConfirmRestock = async () => {
    if (!selectedProduct?.sellerProductId) {
      setShowRestockModal(false);
      return;
    }

    const addQty = parseInt(restockAddQty, 10) || 0;
    const newMrp = parseFloat(restockMrp);
    const newSell = parseFloat(restockSellingPrice);

    if (addQty < 0) {
      Alert.alert('Invalid Quantity', 'Added stock cannot be negative.');
      return;
    }

    setIsRestocking(true);
    try {
      const headers = await getAuthHeaders();
      const response = await fetch(
        `${BASE_URL}/seller/inventory/${selectedProduct.sellerProductId}/restock`,
        {
          method: 'PUT',
          headers: {
            ...headers,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            addStockQuantity: addQty,
            price: !isNaN(newMrp) && newMrp > 0 ? newMrp : undefined,
            discountPrice: !isNaN(newSell) && newSell > 0 ? newSell : undefined,
            batchNumber: restockBatch.trim() || undefined,
            mfgDate: restockMfgDate.trim() || undefined,
            expiryDate: restockExpiryDate.trim() || undefined,
          }),
        }
      );

      const resJson = await response.json();
      if (response.ok && resJson.success) {
        setShowRestockModal(false);
        Alert.alert(
          'Store Updated 📦',
          resJson.message || `Updated stock to ${resJson.stockQuantity} units!`,
          [{ text: 'Done', onPress: () => navigation.goBack() }]
        );
      } else {
        Alert.alert('Update Failed', resJson.message || 'Could not update store product.');
      }
    } catch (err: any) {
      Alert.alert('Network Error', err?.message || 'Failed to update store product.');
    } finally {
      setIsRestocking(false);
    }
  };

  const handleSearchOnlineImages = async (customQuery?: string) => {
    const queryToRun = (customQuery ?? imageSearchQuery).trim();
    if (!queryToRun) {
      Alert.alert('Enter Search Text', 'Please type product name & size to search images.');
      return;
    }

    setIsSearchingImages(true);
    try {
      let foundList: string[] = [];
      try {
        const headers = await getAuthHeaders();
        const res = await fetch(
          `${BASE_URL}/v2/product-identity/search-images?query=${encodeURIComponent(queryToRun)}`,
          { headers }
        );
        if (res.ok) {
          const json = await res.json();
          if (Array.isArray(json?.images)) {
            foundList = json.images.map((u: string) => resolveImageUrl(u)).filter(Boolean);
          }
        }
      } catch {
        // Fall through to phone-side Bing image search below.
      }

      if (foundList.length === 0) {
        foundList = await searchBingProductImagesFromPhone(queryToRun, selectedProduct?.brandName, 6);
      }

      if (foundList.length > 0 && selectedProduct) {
        const merged = Array.from(new Set([...foundList, ...(selectedProduct.suggestedImages || [])]));
        setSelectedProduct({
          ...selectedProduct,
          imageUrl: foundList[0],
          suggestedImages: merged,
        });
        setShowcasePhotoTab('front');
      } else {
        Alert.alert('No Images Found', `No clean product images matched "${queryToRun}". Try shortening the product name.`);
      }
    } catch (err: any) {
      Alert.alert('Search Error', err?.message || 'Could not search product images.');
    } finally {
      setIsSearchingImages(false);
    }
  };

  // =========================================================================
  // STEP 4 & 5: VALIDATE & SAVE TO MASTER DB + LOCAL STORE
  // =========================================================================
  const handleSaveProduct = async () => {
    if (!selectedProduct?.name) {
      Alert.alert('Required', 'Please enter product name.');
      return;
    }
    if (!price || parseFloat(price) <= 0) {
      Alert.alert('Required', 'Please enter a valid MRP.');
      return;
    }
    if (selectedProduct.isSectionAllowed === false) {
      Alert.alert(
        'Section Not Allowed',
        selectedProduct.sectionRestrictionMessage ||
          `Your store is only permitted to sell in: ${allowedSections.map((s) => s.name).join(', ') || 'Admin-approved sections'}.`
      );
      return;
    }
    if (hasSellerProfile && allowedSections.length === 0) {
      Alert.alert('No Allowed Section', 'Admin has not assigned any allowed sections to your store yet.');
      return;
    }

    setIsSaving(true);
    try {
      const headers = await getAuthHeaders();

      // Step 5: Always commit/update Master DB with barcode & studio packshot so future scans are instant
      let resolvedMasterId = selectedProduct.masterProductId;
      let savedMasterImageUrl = selectedProduct.imageUrl || '';
      if (selectedProduct.barcode || selectedProduct.name) {
        try {
          const masterPayload = {
            barcode: selectedProduct.barcode || `PACK${Date.now().toString().slice(-6)}`,
            productName: selectedProduct.name,
            brandName: selectedProduct.brandName || 'Generic',
            categoryName: selectedProduct.categoryName || 'General Grocery',
            sectionId: selectedProduct.sectionId ?? allowedSections[0]?.id,
            sectionName: selectedProduct.sectionName ?? allowedSections[0]?.name,
            unitSize: selectedProduct.unitSize || '1 Unit',
            mrp: parseFloat(price) || selectedProduct.mrp || undefined,
            imageUrl: selectedProduct.imageUrl || '',
            backImageUrl: selectedProduct.backImageUrl || '',
            description: selectedProduct.description || `${selectedProduct.name} - Official Catalog`,
            manufacturer: selectedProduct.manufacturer,
            hsnCode: selectedProduct.hsnCode,
            ingredients: selectedProduct.ingredients,
            mfgDate: selectedProduct.mfgDate,
            expiryDate: selectedProduct.expiryDate,
            batchNumber: selectedProduct.batchNumber,
          };

          const masterController = new AbortController();
          const masterTimer = setTimeout(() => masterController.abort(), 20000);
          try {
            const masterRes = await fetch(`${BASE_URL}/v2/product-identity/save-master`, {
              method: 'POST',
              headers: {
                ...headers,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(masterPayload),
              signal: masterController.signal,
            });
            const masterJson = await masterRes.json();
            if (masterJson?.masterProductId) {
              resolvedMasterId = masterJson.masterProductId;
            }
            if (masterJson?.data?.imageUrl) {
              savedMasterImageUrl = masterJson.data.imageUrl;
            }
          } finally {
            clearTimeout(masterTimer);
          }
        } catch (masterErr) {
          console.log('Notice: Auto-saving to master database caught:', masterErr);
        }
      }

      // Add to Seller's Store Catalog (linked to MasterProductId, real Brand/Category, Stock, and Batch/Expiry)
      const payload = {
        title: selectedProduct.name,
        description: selectedProduct.description || `${selectedProduct.name} - Fresh pack`,
        price: parseFloat(price),
        discountPrice: discountPrice ? parseFloat(discountPrice) : parseFloat(price),
        stockQuantity: parseInt(stockQuantity, 10) || 50,
        unitSize: selectedProduct.unitSize || '1 Unit',
        brandName: selectedProduct.brandName || 'Generic',
        categoryName: selectedProduct.categoryName || 'General Grocery',
        sectionId: selectedProduct.sectionId ?? allowedSections[0]?.id,
        sectionName: selectedProduct.sectionName ?? allowedSections[0]?.name,
        imageUrl: savedMasterImageUrl,
        barcode: selectedProduct.barcode,
        masterProductId: resolvedMasterId,
        batchNumber: selectedProduct.batchNumber,
        mfgDate: selectedProduct.mfgDate,
        expiryDate: selectedProduct.expiryDate,
        isNewPackSize,
      };

      const saveController = new AbortController();
      const saveTimer = setTimeout(() => saveController.abort(), 25000);
      let response: Response;
      try {
        response = await fetch(`${BASE_URL}/Product`, {
          method: 'POST',
          headers: {
            ...headers,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
          signal: saveController.signal,
        });
      } finally {
        clearTimeout(saveTimer);
      }

      const resJson = await response.json();
      if (resJson?.alreadyInStore && !resJson?.success && resJson?.productId) {
        const duplicateModel: SelectedProductModel = {
          ...selectedProduct,
          masterProductId: resJson.masterProductId ?? resolvedMasterId,
          sellerProductId: resJson.productId,
          inSellerStore: true,
          currentStorePrice: resJson.currentPrice,
          currentStoreDiscountPrice: resJson.currentDiscountPrice,
          currentStoreStock: resJson.currentStock,
        };
        setSelectedProduct(duplicateModel);
        openRestockModalForItem(duplicateModel);
        return;
      }

      if (response.ok && resJson.success) {
        Alert.alert(
          'Product Added 🎉',
          selectedProduct.barcode
            ? 'Product saved to your store and linked to Master Database! Future scans of this barcode will be instant with 0 AI cost.'
            : 'Product registered in your store successfully!',
          [{ text: 'OK', onPress: () => navigation.goBack() }]
        );
      } else {
        Alert.alert('Save Notice', resJson.message || 'Could not save product.');
      }
    } catch (err: any) {
      Alert.alert('Save Error', err?.message || 'Failed to save product to your store.');
    } finally {
      setIsSaving(false);
    }
  };

  if (checking) {
    return <RoleCheckingView label="Verifying seller section permissions..." />;
  }

  if (!authorized) {
    return <RestrictedAccessView requiredRoles={['Seller']} authenticated={authenticated} userRoles={userRoles} primaryRole={primaryRole} />;
  }

  const topPad = Math.max(insets.top, Platform.OS === 'android' ? (StatusBar.currentHeight ?? 24) : 16) + 12;
  const modalTopPad = Platform.OS === 'android' ? topPad : 14;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" {...({ backgroundColor: '#034833' } as any)} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <View style={[styles.header, { paddingTop: topPad }]}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Text style={styles.backBtnText}>&lt;</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Scan Barcode & Add Product</Text>
        </View>

        <ScrollView ref={scrollViewRef} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {/* ADMIN-APPROVED STORE SECTIONS BANNER */}
          <View style={{ backgroundColor: allowedSections.length > 0 ? '#ECFDF5' : '#FEF2F2', borderColor: allowedSections.length > 0 ? '#A7F3D0' : '#FECACA', borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12 }}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: allowedSections.length > 0 ? '#065F46' : '#991B1B' }}>
              {loadingSections
                ? 'Checking store section permissions...'
                : allowedSections.length > 0
                  ? `Allowed Store Sections: ${allowedSections.map((s) => s.name).join(' • ')}`
                  : 'No Sections Approved Yet — Contact Admin to allow Grocery, Stationery, Sports, etc.'}
            </Text>
          </View>

          {/* STEP 1: SCAN PRODUCT BARCODE OR SNAP PHOTOS */}
          <View style={styles.searchCard}>
            <Text style={styles.sectionLabel}>Add Product</Text>
            <Text style={styles.sectionSubtitle}>
              Scan barcode or snap packaging photos to auto-fill details
            </Text>

            {/* SINGLE HERO BUTTON: SCAN NOW */}
            <TouchableOpacity
              style={styles.heroScanBtn}
              onPress={openLiveCameraScanner}
              disabled={isLoading || isAiScanning}
              activeOpacity={0.8}
            >
              <View style={styles.heroScanIconWrapper}>
                <Text style={{ fontSize: 26 }}>📷</Text>
              </View>
              <View style={{ flex: 1, marginLeft: 14 }}>
                <Text style={styles.heroScanTitle}>Scan Now</Text>
                <Text style={styles.heroScanSubtitle}>
                  Scan packaging barcode or snap product photos with camera
                </Text>
              </View>
              <View style={styles.heroScanActionBadge}>
                <Text style={styles.heroScanActionText}>START &gt;</Text>
              </View>
            </TouchableOpacity>

            {/* QUICK SECONDARY ACTIONS (Clean & compact) */}
            <View style={styles.quickActionRow}>
              <TouchableOpacity
                style={styles.quickActionBtn}
                onPress={() => promptCapturePackagingPhotos(barcodeInput.trim() || 'PACK-' + Date.now().toString().slice(-6))}
                disabled={isLoading || isAiScanning}
              >
                <Text style={styles.quickActionText}>📸 Snap Photos (1-4)</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.quickActionBtn}
                onPress={() => setShowManualInput(!showManualInput)}
              >
                <Text style={styles.quickActionText}>⌨️ {showManualInput ? 'Hide Barcode Input' : 'Type Barcode Digits'}</Text>
              </TouchableOpacity>
            </View>

            {/* OPTIONAL MANUAL INPUT (Only shown if seller clicks 'Type Barcode Digits') */}
            {showManualInput && (
              <View style={{ marginTop: 12 }}>
                <Text style={styles.subFieldLabel}>Enter Barcode Digits (EAN-13 / UPC / GTIN)</Text>
                <View style={styles.searchRow}>
                  <View style={styles.barcodeIconPrefix}>
                    <Text style={{ fontSize: 16 }}>🏷️</Text>
                  </View>
                  <TextInput
                    style={styles.inputField}
                    placeholder="Enter 8-14 digits (e.g. 8901030383708)"
                    placeholderTextColor="#94A3B8"
                    value={barcodeInput}
                    onChangeText={(text) => setBarcodeInput(text.replace(/[^0-9]/g, ''))}
                    onSubmitEditing={handleManualBarcodeSubmit}
                    keyboardType="numeric"
                    maxLength={16}
                  />
                  <TouchableOpacity
                    style={styles.searchBtn}
                    onPress={handleManualBarcodeSubmit}
                    disabled={isLoading || isAiScanning}
                  >
                    {isLoading ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <Text style={styles.searchBtnText}>Lookup</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* Live Progress Bar */}
            {isAiScanning && (
              <View style={styles.progressCard}>
                <View style={styles.progressHeader}>
                  <Text style={styles.progressStepText}>{scanStep}</Text>
                  <Text style={styles.progressPercentText}>{scanPercent}%</Text>
                </View>
                <View style={styles.progressBarTrack}>
                  <Animated.View
                    style={[
                      styles.progressBarFill,
                      {
                        width: progressAnim.interpolate({
                          inputRange: [0, 100],
                        outputRange: ['0%', '100%'],
                      }),
                    },
                  ]}
                />
              </View>
            </View>
          )}

          <Text style={styles.helpText}>
            Instant SQL Master DB Lookup (0 AI Cost) &bull; AI Packaging Vision for new items
          </Text>
        </View>

          {/* STEP 4: Selected Product Form & Review */}
          {selectedProduct && (
            <View style={styles.formCard}>
              {/* Review Warning Banner if AI Extracted */}
              {selectedProduct.reviewRequired && (
                <View style={styles.reviewBanner}>
                  <Text style={styles.reviewBannerTitle}>⚠️ Step 4: AI Extraction Review</Text>
                  <Text style={styles.reviewBannerText}>
                    Please verify that all packaging fields (Name, Brand, Pack Size, MRP) match the physical packet before adding to your store.
                  </Text>
                </View>
              )}

              {/* Source Badge */}
              <View style={styles.badgeRow}>
                {selectedProduct.source && (
                  <View style={styles.sourceTag}>
                    <Text style={styles.sourceTagText}>✨ {selectedProduct.source}</Text>
                  </View>
                )}
                <View style={styles.barcodeTag}>
                  <Text style={styles.barcodeTagText}>🏷️ Barcode: {selectedProduct.barcode}</Text>
                </View>
              </View>

              {/* Rich Visual Showcase Banner & Inspect Button */}
              <TouchableOpacity
                style={styles.openShowcaseCardBtn}
                onPress={() => {
                  setShowcasePhotoTab('front');
                  setShowProductShowcase(true);
                }}
                activeOpacity={0.85}
              >
                <View style={styles.openShowcaseIconWrap}>
                  <Text style={{ fontSize: 22 }}>✨</Text>
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.openShowcaseCardTitle}>View Rich Product Showcase</Text>
                  <Text style={styles.openShowcaseCardSub}>Preview high-res packaging & buyer store card</Text>
                </View>
                <View style={styles.openShowcaseBadge}>
                  <Text style={styles.openShowcaseBadgeText}>SHOWCASE &gt;</Text>
                </View>
              </TouchableOpacity>

              {/* Front & Back Packaging Photos Preview */}
              <View style={styles.photosRow}>
                <TouchableOpacity
                  style={styles.photoContainer}
                  activeOpacity={0.85}
                  onPress={() => {
                    const uri = selectedProduct.imageUrl || frontPhotoUri;
                    if (uri) {
                      setFullscreenUri(resolveImageUrl(uri));
                      setShowFullscreenPhoto(true);
                    }
                  }}
                >
                  <View style={styles.photoHeaderRow}>
                    <Text style={styles.photoLabel}>📸 Front Packaging</Text>
                    <Text style={styles.photoZoomIcon}>🔍 Zoom</Text>
                  </View>
                  {selectedProduct.imageUrl || frontPhotoUri ? (
                    <Image
                      source={{ uri: resolveImageUrl(selectedProduct.imageUrl || frontPhotoUri) }}
                      style={styles.productImg}
                    />
                  ) : (
                    <View style={styles.imgPlaceholder}>
                      <Text style={{ fontSize: 32 }}>🛍️</Text>
                      <Text style={{ fontSize: 11, color: '#94A3B8', marginTop: 4 }}>No Photo</Text>
                    </View>
                  )}
                </TouchableOpacity>

                {(backPhotoUri || selectedProduct.backImageUrl) && (
                  <TouchableOpacity
                    style={[styles.photoContainer, { marginLeft: 12 }]}
                    activeOpacity={0.85}
                    onPress={() => {
                      const uri = backPhotoUri || selectedProduct.backImageUrl;
                      if (uri) {
                        setFullscreenUri(resolveImageUrl(uri));
                        setShowFullscreenPhoto(true);
                      }
                    }}
                  >
                    <View style={styles.photoHeaderRow}>
                      <Text style={styles.photoLabel}>📋 Back Facts</Text>
                      <Text style={styles.photoZoomIcon}>🔍 Zoom</Text>
                    </View>
                    <Image
                      source={{ uri: resolveImageUrl(backPhotoUri || selectedProduct.backImageUrl) }}
                      style={styles.productImg}
                    />
                  </TouchableOpacity>
                )}
              </View>

              {/* Product Title */}
              <View style={{ marginTop: 12 }}>
                <Text style={styles.fieldLabel}>Product Name *</Text>
                <TextInput
                  style={styles.input}
                  value={selectedProduct.name}
                  onChangeText={(t) => setSelectedProduct({ ...selectedProduct, name: t })}
                  placeholder="Product Name"
                />
              </View>

              {/* Brand & Pack Size */}
              <View style={styles.row}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.fieldLabel}>Brand *</Text>
                  <TextInput
                    style={styles.input}
                    value={selectedProduct.brandName}
                    onChangeText={(t) => setSelectedProduct({ ...selectedProduct, brandName: t })}
                    placeholder="Brand"
                  />
                </View>
                <View style={{ flex: 1, marginLeft: 8 }}>
                  <Text style={styles.fieldLabel}>Net Content / Pack Size *</Text>
                  <TextInput
                    style={styles.input}
                    value={selectedProduct.unitSize}
                    onChangeText={(t) => setSelectedProduct({ ...selectedProduct, unitSize: t })}
                    placeholder="e.g. 500g, 1L, 250ml"
                  />
                </View>
              </View>

              {/* Section & Category */}
              <View style={{ marginTop: 10 }}>
                <Text style={styles.fieldLabel}>Allowed Store Section *</Text>
                {selectedProduct.isSectionAllowed !== false && (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
                    {allowedSections.map((sec) => {
                      const active = (selectedProduct.sectionId ?? allowedSections[0]?.id) === sec.id;
                      return (
                        <TouchableOpacity
                          key={sec.id}
                          onPress={() =>
                            setSelectedProduct({
                              ...selectedProduct,
                              sectionId: sec.id,
                              sectionName: sec.name,
                            })
                          }
                          style={{
                            paddingHorizontal: 12,
                            paddingVertical: 7,
                            borderRadius: 16,
                            marginRight: 8,
                            backgroundColor: active ? '#034833' : '#F1F5F9',
                            borderWidth: 1,
                            borderColor: active ? '#034833' : '#CBD5E1',
                          }}
                        >
                          <Text style={{ fontSize: 12, fontWeight: '700', color: active ? '#FFFFFF' : '#334155' }}>
                            {sec.name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                )}

                {selectedProduct.isSectionAllowed === false && (
                  <View style={{ backgroundColor: '#FEF2F2', borderColor: '#FCA5A5', borderWidth: 1, borderRadius: 8, padding: 10, marginBottom: 8 }}>
                    <Text style={{ color: '#B91C1C', fontSize: 12, fontWeight: '700' }}>
                      🚫 {selectedProduct.sectionRestrictionMessage || `Restricted Section (${selectedProduct.sectionName}). Select an allowed section above or cancel.`}
                    </Text>
                  </View>
                )}

                <Text style={styles.fieldLabel}>Category</Text>
                <TextInput
                  style={styles.input}
                  value={selectedProduct.categoryName}
                  onChangeText={(t) => setSelectedProduct({ ...selectedProduct, categoryName: t })}
                  placeholder="Category (e.g. Dairy, Snacks, Notebooks)"
                />
              </View>

              {/* Packaging Details Card (Manufacturer, HSN, Dates) */}
              {(selectedProduct.manufacturer || selectedProduct.hsnCode || selectedProduct.ingredients || selectedProduct.expiryDate) && (
                <View style={styles.metaDetailsCard}>
                  <Text style={styles.metaDetailsHeader}>📋 Packaging Details (From Packet):</Text>
                  {selectedProduct.manufacturer ? (
                    <Text style={styles.metaRow}><Text style={styles.metaBold}>Manufacturer:</Text> {selectedProduct.manufacturer}</Text>
                  ) : null}
                  {selectedProduct.hsnCode ? (
                    <Text style={styles.metaRow}><Text style={styles.metaBold}>HSN Code:</Text> {selectedProduct.hsnCode}</Text>
                  ) : null}
                  {selectedProduct.expiryDate ? (
                    <Text style={styles.metaRow}><Text style={styles.metaBold}>Expiry Date:</Text> {selectedProduct.expiryDate}</Text>
                  ) : null}
                  {selectedProduct.batchNumber ? (
                    <Text style={styles.metaRow}><Text style={styles.metaBold}>Batch:</Text> {selectedProduct.batchNumber}</Text>
                  ) : null}
                  {selectedProduct.ingredients ? (
                    <Text style={styles.metaRow} numberOfLines={2}><Text style={styles.metaBold}>Ingredients:</Text> {selectedProduct.ingredients}</Text>
                  ) : null}
                </View>
              )}

              {/* Store Pricing & Stock Section */}
              <View style={styles.pricingSection}>
                <Text style={styles.pricingHeader}>Store Price & Stock</Text>
                <View style={styles.row}>
                  <View style={{ flex: 1, marginRight: 8 }}>
                    <Text style={styles.fieldLabel}>Official MRP (₹) *</Text>
                    <TextInput
                      style={styles.input}
                      value={price}
                      onChangeText={setPrice}
                      placeholder="100"
                      keyboardType="numeric"
                    />
                  </View>
                  <View style={{ flex: 1, marginLeft: 8 }}>
                    <Text style={styles.fieldLabel}>Your Selling Price (₹) *</Text>
                    <TextInput
                      style={[styles.input, { borderColor: '#059669', borderWidth: 1.5 }]}
                      value={discountPrice}
                      onChangeText={setDiscountPrice}
                      placeholder="90"
                      keyboardType="numeric"
                    />
                  </View>
                </View>

                <View style={{ marginTop: 12 }}>
                  <Text style={styles.fieldLabel}>Initial Stock (Units)</Text>
                  <TextInput
                    style={styles.input}
                    value={stockQuantity}
                    onChangeText={setStockQuantity}
                    placeholder="50"
                    keyboardType="numeric"
                  />
                </View>
              </View>

              {/* Step 5: Save Button */}
              <TouchableOpacity
                style={[styles.saveBtn, selectedProduct.isSectionAllowed === false && { backgroundColor: '#94A3B8' }]}
                onPress={handleSaveProduct}
                disabled={isSaving || selectedProduct.isSectionAllowed === false}
              >
                {isSaving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.saveBtnText}>
                    {selectedProduct.isSectionAllowed === false
                      ? `Blocked (${selectedProduct.sectionName || 'Section'} Not Allowed)`
                      : selectedProduct.reviewRequired
                        ? 'Save & Add to Store (Step 5)'
                        : 'Add to My Store'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* ========================================================================= */}
      {/* FULLSCREEN CAMERA BARCODE SCANNER MODAL                                  */}
      {/* ========================================================================= */}
      <Modal
        visible={isCameraScannerOpen}
        animationType="slide"
        onRequestClose={() => setIsCameraScannerOpen(false)}
      >
        <View style={styles.scannerModalContainer}>
          <View style={[styles.scannerModalHeader, { paddingTop: topPad }]}>
            <Text style={styles.scannerModalTitle}>Point Camera at Barcode</Text>
            <TouchableOpacity
              style={styles.scannerCloseBtn}
              onPress={() => setIsCameraScannerOpen(false)}
            >
              <Text style={styles.scannerCloseBtnText}>✕ Close</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.cameraContainer}>
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              barcodeScannerSettings={{
                barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39', 'qr'],
              }}
              onBarcodeScanned={hasScannedBarcode ? undefined : handleLiveBarcodeScanned}
            />

            {/* Aiming Reticle / Viewfinder Overlay */}
            <View style={styles.reticleOverlay}>
              <View style={styles.reticleBox}>
                <View style={[styles.corner, styles.cornerTL]} />
                <View style={[styles.corner, styles.cornerTR]} />
                <View style={[styles.corner, styles.cornerBL]} />
                <View style={[styles.corner, styles.cornerBR]} />
                <View style={styles.laserLine} />
              </View>
              <Text style={styles.reticleInstruction}>
                Align barcode within the green frame to scan automatically
              </Text>
              <TouchableOpacity
                style={styles.scannerFallbackSnapBtn}
                onPress={() => {
                  setIsCameraScannerOpen(false);
                  setTimeout(() => {
                    promptCapturePackagingPhotos(barcodeInput.trim() || 'PACK-' + Date.now().toString().slice(-6));
                  }, 300);
                }}
                activeOpacity={0.8}
              >
                <Text style={styles.scannerFallbackSnapText}>📸 Can't scan barcode? Snap Packaging Photos</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ========================================================================= */}
      {/* 🌟 MODAL: RICH VISUAL PRODUCT SHOWCASE (Replaces text notification dialog) */}
      {/* ========================================================================= */}
      <Modal
        visible={showProductShowcase && !!selectedProduct}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowProductShowcase(false)}
      >
        <SafeAreaView style={styles.showcaseModalContainer}>
          {/* Header */}
          <View style={[styles.showcaseHeader, { paddingTop: modalTopPad }]}>
            <View style={{ flex: 1 }}>
              <View style={styles.showcaseHeaderBadgeRow}>
                <View style={styles.showcaseHeaderAiPill}>
                  <Text style={styles.showcaseHeaderAiPillText}>✨ AI VERIFIED PACKAGING</Text>
                </View>
                {selectedProduct?.barcode ? (
                  <View style={styles.showcaseHeaderBarcodePill}>
                    <Text style={styles.showcaseHeaderBarcodeText}>🏷️ {selectedProduct.barcode}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.showcaseHeaderTitle}>Product Showcase Preview</Text>
            </View>
            <TouchableOpacity
              style={styles.showcaseCloseBtn}
              onPress={() => setShowProductShowcase(false)}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            >
              <Text style={styles.showcaseCloseBtnText}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.showcaseScrollContent}>
            {/* 📸 HERO BRANDING & PACKAGING VIEWER */}
            <View style={styles.showcaseHeroCard}>
              {(() => {
                const rawUploadedUri = selectedProduct?.rawUploadedFrontImage || frontPhotoUri;
                const hasSeparateUploaded = Boolean(
                  rawUploadedUri &&
                  selectedProduct?.imageUrl &&
                  rawUploadedUri !== selectedProduct.imageUrl
                );
                const isShowingUploaded = showcasePhotoTab === 'back' && Boolean(rawUploadedUri);
                const currentDisplayUri = isShowingUploaded
                  ? rawUploadedUri
                  : (selectedProduct?.imageUrl || rawUploadedUri);
                const hasStudioPackshot = Boolean(
                  selectedProduct?.imageUrl &&
                  selectedProduct.imageUrl !== rawUploadedUri &&
                  !selectedProduct.imageUrl.startsWith('file://')
                );
                const isStudioImageActive = !isShowingUploaded && hasStudioPackshot;
                const suggestedList = selectedProduct?.suggestedImages || [];

                return (
                  <>
                    {hasSeparateUploaded ? (
                      <View style={styles.showcaseImageTabRow}>
                        <TouchableOpacity
                          style={[
                            styles.showcaseImageTabBtn,
                            showcasePhotoTab === 'front' && styles.showcaseImageTabBtnActive,
                          ]}
                          onPress={() => setShowcasePhotoTab('front')}
                        >
                          <Text
                            style={[
                              styles.showcaseImageTabBtnText,
                              showcasePhotoTab === 'front' && styles.showcaseImageTabBtnTextActive,
                            ]}
                          >
                            ✨ Searched Studio Image
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={[
                            styles.showcaseImageTabBtn,
                            showcasePhotoTab === 'back' && styles.showcaseImageTabBtnActive,
                          ]}
                          onPress={() => setShowcasePhotoTab('back')}
                        >
                          <Text
                            style={[
                              styles.showcaseImageTabBtnText,
                              showcasePhotoTab === 'back' && styles.showcaseImageTabBtnTextActive,
                            ]}
                          >
                            📸 Your Uploaded Photo
                          </Text>
                        </TouchableOpacity>
                      </View>
                    ) : null}

                    <TouchableOpacity
                      style={styles.showcasePhotoViewport}
                      activeOpacity={0.9}
                      onPress={() => {
                        if (currentDisplayUri) {
                          setFullscreenUri(resolveImageUrl(currentDisplayUri));
                          setShowFullscreenPhoto(true);
                        }
                      }}
                    >
                      {currentDisplayUri ? (
                        <Image
                          source={{ uri: resolveImageUrl(currentDisplayUri) }}
                          style={styles.showcaseHeroImage}
                          resizeMode="contain"
                          onError={() => {
                            if (
                              selectedProduct &&
                              rawUploadedUri &&
                              selectedProduct.imageUrl !== rawUploadedUri
                            ) {
                              setSelectedProduct({ ...selectedProduct, imageUrl: rawUploadedUri });
                              setShowcasePhotoTab('back');
                            }
                          }}
                        />
                      ) : (
                        <View style={styles.showcasePlaceholderBox}>
                          <Text style={{ fontSize: 52 }}>🛍️</Text>
                          <Text style={{ color: '#94A3B8', marginTop: 10, fontWeight: '700' }}>No Photo Available</Text>
                        </View>
                      )}

                      {/* Floating Branding Badge */}
                      <View
                        style={[
                          styles.showcaseFloatingBrandingPill,
                          !isStudioImageActive && { backgroundColor: '#334155' },
                        ]}
                      >
                        <Text style={styles.showcaseFloatingBrandingText}>
                          {isStudioImageActive
                            ? '✨ Searched Studio Packshot'
                            : '📸 Your Uploaded Photo'}
                        </Text>
                      </View>

                      {/* Floating Overlay Pill */}
                      <View style={styles.showcaseFloatingZoomPill}>
                        <Text style={styles.showcaseFloatingZoomText}>🔍 Tap photo to inspect high-res</Text>
                      </View>
                    </TouchableOpacity>

                    {/* 🔍 AI SEARCHED PRODUCT IMAGE PICKER */}
                    {suggestedList.length > 0 ? (
                      <View style={styles.suggestedStripContainer}>
                        <Text style={styles.suggestedStripTitle}>
                          🔍 Searched Product Images ({suggestedList.length}) — Tap to pick Showcase Image
                        </Text>
                        <ScrollView
                          horizontal
                          showsHorizontalScrollIndicator={false}
                          contentContainerStyle={styles.suggestedThumbRow}
                        >
                          {suggestedList.map((imgUrl, idx) => {
                            const isSelected = selectedProduct?.imageUrl === imgUrl && showcasePhotoTab === 'front';
                            return (
                              <TouchableOpacity
                                key={`${imgUrl}-${idx}`}
                                style={[
                                  styles.suggestedThumbCard,
                                  isSelected && styles.suggestedThumbCardActive,
                                ]}
                                onPress={() => {
                                  if (!selectedProduct) return;
                                  setSelectedProduct({ ...selectedProduct, imageUrl: imgUrl });
                                  setShowcasePhotoTab('front');
                                }}
                              >
                                <Image
                                  source={{ uri: resolveImageUrl(imgUrl) }}
                                  style={styles.suggestedThumbImg}
                                  resizeMode="contain"
                                />
                                {isSelected && (
                                  <View style={styles.suggestedThumbCheck}>
                                    <Text style={styles.suggestedThumbCheckText}>✓</Text>
                                  </View>
                                )}
                              </TouchableOpacity>
                            );
                          })}
                        </ScrollView>
                      </View>
                    ) : null}

                    {/* 🔎 INLINE SEARCH FOR ANOTHER PRODUCT IMAGE */}
                    <View style={styles.inlineImageSearchRow}>
                      <TextInput
                        style={styles.inlineImageSearchInput}
                        value={imageSearchQuery}
                        onChangeText={setImageSearchQuery}
                        placeholder="Search another image (e.g. Good Life Hing 50g)"
                        placeholderTextColor="#94A3B8"
                        returnKeyType="search"
                        onSubmitEditing={() => handleSearchOnlineImages()}
                      />
                      <TouchableOpacity
                        style={styles.inlineImageSearchBtn}
                        onPress={() => handleSearchOnlineImages()}
                        disabled={isSearchingImages}
                      >
                        {isSearchingImages ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <Text style={styles.inlineImageSearchBtnText}>🔍 Search</Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  </>
                );
              })()}
            </View>

            {/* 🛍️ BUYER STORE CARD MOCKUP */}
            <View style={styles.showcaseStoreCard}>
              <View style={styles.showcaseStoreCardHeader}>
                <Text style={styles.showcaseStoreCardSub}>CUSTOMER STORE VIEW</Text>
                <View style={styles.showcaseStoreStatusBadge}>
                  <Text style={styles.showcaseStoreStatusText}>Ready for Store</Text>
                </View>
              </View>

              {/* Editable Product Title in Showcase */}
              <TextInput
                style={[styles.showcaseProductTitle, { borderBottomWidth: 1, borderBottomColor: '#E2E8F0', paddingBottom: 4, marginBottom: 6 }]}
                value={selectedProduct?.name || ''}
                onChangeText={(t) => {
                  if (selectedProduct) setSelectedProduct({ ...selectedProduct, name: t });
                }}
                placeholder="Enter Product Name *"
                placeholderTextColor="#94A3B8"
              />

              {/* Editable Brand & Pack Size Row */}
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                <TextInput
                  style={{ flex: 1, backgroundColor: '#EEF2FF', color: '#3730A3', fontSize: 12, fontWeight: '700', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12 }}
                  value={selectedProduct?.brandName || ''}
                  onChangeText={(t) => {
                    if (selectedProduct) setSelectedProduct({ ...selectedProduct, brandName: t });
                  }}
                  placeholder="Brand"
                  placeholderTextColor="#6366F1"
                />
                <TextInput
                  style={{ flex: 1, backgroundColor: '#FEF3C7', color: '#92400E', fontSize: 12, fontWeight: '700', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12 }}
                  value={selectedProduct?.unitSize || ''}
                  onChangeText={(t) => {
                    if (selectedProduct) setSelectedProduct({ ...selectedProduct, unitSize: t });
                  }}
                  placeholder="Pack Size (e.g. 200 g)"
                  placeholderTextColor="#B45309"
                />
              </View>

              {/* Interactive Seller Pricing Card */}
              <View style={styles.showcasePricingBox}>
                <View style={styles.showcasePricingHeaderRow}>
                  <Text style={styles.showcasePricingBoxTitle}>💰 Printed MRP &amp; Selling Price</Text>
                  <Text style={styles.showcasePricingBoxSub}>Tap either field to edit</Text>
                </View>

                {(() => {
                  const mrpStr = price || (selectedProduct?.mrp ? selectedProduct.mrp.toString() : '');
                  const effectiveMrp = parseFloat(mrpStr) || 0;
                  return (
                    <>
                      <View style={styles.showcasePricingInputsRow}>
                        <View style={styles.showcaseMrpCol}>
                          <Text style={styles.showcaseInputLabel}>Printed MRP (₹) *</Text>
                          <View style={[styles.showcasePriceInputWrap, { borderColor: '#64748B', borderWidth: 1.5 }]}>
                            <Text style={[styles.showcaseRupeePrefix, { color: '#475569' }]}>₹</Text>
                            <TextInput
                              style={styles.showcasePriceInput}
                              value={mrpStr}
                              onChangeText={(val) => {
                                const cleanVal = val.replace(/[^0-9.]/g, '');
                                const prevMrpStr = price || (selectedProduct?.mrp ? selectedProduct.mrp.toString() : '');
                                setPrice(cleanVal);
                                if (!discountPrice || discountPrice === prevMrpStr) {
                                  setDiscountPrice(cleanVal);
                                }
                                if (selectedProduct) {
                                  const parsed = parseFloat(cleanVal);
                                  setSelectedProduct({
                                    ...selectedProduct,
                                    mrp: !isNaN(parsed) && parsed > 0 ? parsed : undefined,
                                  });
                                }
                              }}
                              keyboardType="numeric"
                              placeholder="Enter MRP"
                              placeholderTextColor="#94A3B8"
                            />
                          </View>
                        </View>

                        <View style={styles.showcaseSellingPriceCol}>
                          <Text style={styles.showcaseInputLabel}>Your Selling Price (₹) *</Text>
                          <View style={styles.showcasePriceInputWrap}>
                            <Text style={styles.showcaseRupeePrefix}>₹</Text>
                            <TextInput
                              style={styles.showcasePriceInput}
                              value={discountPrice || price}
                              onChangeText={(val) => {
                                const cleanVal = val.replace(/[^0-9.]/g, '');
                                setDiscountPrice(cleanVal);
                                if (!price && cleanVal) setPrice(cleanVal);
                              }}
                              keyboardType="numeric"
                              placeholder="e.g. 320"
                              placeholderTextColor="#94A3B8"
                            />
                          </View>
                        </View>
                      </View>

                      {/* Quick 1-Tap Percentage Shortcuts */}
                      {effectiveMrp > 0 && (
                        <View style={styles.priceShortcutsRow}>
                          <TouchableOpacity
                            style={[
                              styles.priceShortcutBtn,
                              (discountPrice === mrpStr || !discountPrice) && styles.priceShortcutBtnActive,
                            ]}
                            onPress={() => setDiscountPrice(mrpStr)}
                          >
                            <Text
                              style={[
                                styles.priceShortcutText,
                                (discountPrice === mrpStr || !discountPrice) && styles.priceShortcutTextActive,
                              ]}
                            >
                              Full MRP (₹{effectiveMrp})
                            </Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={[
                              styles.priceShortcutBtn,
                              discountPrice === Math.round(effectiveMrp * 0.95).toString() && styles.priceShortcutBtnActive,
                            ]}
                            onPress={() => setDiscountPrice(Math.round(effectiveMrp * 0.95).toString())}
                          >
                            <Text
                              style={[
                                styles.priceShortcutText,
                                discountPrice === Math.round(effectiveMrp * 0.95).toString() && styles.priceShortcutTextActive,
                              ]}
                            >
                              5% Off (₹{Math.round(effectiveMrp * 0.95)})
                            </Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={[
                              styles.priceShortcutBtn,
                              discountPrice === Math.round(effectiveMrp * 0.90).toString() && styles.priceShortcutBtnActive,
                            ]}
                            onPress={() => setDiscountPrice(Math.round(effectiveMrp * 0.90).toString())}
                          >
                            <Text
                              style={[
                                styles.priceShortcutText,
                                discountPrice === Math.round(effectiveMrp * 0.90).toString() && styles.priceShortcutTextActive,
                              ]}
                            >
                              10% Off (₹{Math.round(effectiveMrp * 0.90)})
                            </Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </>
                  );
                })()}
              </View>

              {/* Packaging Facts Breakdown */}
              <View style={styles.showcaseFactsList}>
                <Text style={styles.showcaseFactsHeader}>📦 Physical Packaging Facts</Text>
                {selectedProduct?.manufacturer ? (
                  <View style={styles.showcaseFactRow}>
                    <Text style={styles.showcaseFactLabel}>Manufacturer:</Text>
                    <Text style={styles.showcaseFactVal}>{selectedProduct.manufacturer}</Text>
                  </View>
                ) : null}
                {selectedProduct?.hsnCode ? (
                  <View style={styles.showcaseFactRow}>
                    <Text style={styles.showcaseFactLabel}>HSN Code:</Text>
                    <Text style={styles.showcaseFactVal}>{selectedProduct.hsnCode}</Text>
                  </View>
                ) : null}
                {selectedProduct?.expiryDate ? (
                  <View style={styles.showcaseFactRow}>
                    <Text style={styles.showcaseFactLabel}>Best Before / Expiry:</Text>
                    <Text style={styles.showcaseFactVal}>{selectedProduct.expiryDate}</Text>
                  </View>
                ) : null}
                {selectedProduct?.batchNumber ? (
                  <View style={styles.showcaseFactRow}>
                    <Text style={styles.showcaseFactLabel}>Batch / Lot No:</Text>
                    <Text style={styles.showcaseFactVal}>{selectedProduct.batchNumber}</Text>
                  </View>
                ) : null}
                {selectedProduct?.ingredients ? (
                  <View style={[styles.showcaseFactRow, { flexDirection: 'column' }]}>
                    <Text style={styles.showcaseFactLabel}>Ingredients:</Text>
                    <Text style={[styles.showcaseFactVal, { marginTop: 3, fontSize: 11, color: '#64748B' }]}>
                      {selectedProduct.ingredients}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>
          </ScrollView>

          {/* Sticky Bottom Action Buttons */}
          <View style={styles.showcaseFooterBar}>
            <TouchableOpacity
              style={styles.showcaseContinueBtn}
              onPress={() => {
                setShowProductShowcase(false);
                setTimeout(() => {
                  scrollViewRef.current?.scrollToEnd({ animated: true });
                }, 300);
              }}
              activeOpacity={0.85}
            >
              <Text style={styles.showcaseContinueBtnText}>✓ Yes, Looks Exact! Save & Continue</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.showcaseRetakeBtn}
              onPress={() => {
                setShowProductShowcase(false);
                promptCapturePackagingPhotos(selectedProduct?.barcode || barcodeInput);
              }}
              activeOpacity={0.8}
            >
              <Text style={styles.showcaseRetakeBtnText}>🔄 Looks Different / Retake Photos</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Modal>

      {/* ========================================================================= */}
      {/* 🔍 MODAL: FULLSCREEN PHOTO INSPECTION ZOOM */}
      {/* ========================================================================= */}
      <Modal
        visible={showFullscreenPhoto}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowFullscreenPhoto(false)}
      >
        <View style={styles.fullscreenModalBackdrop}>
          <SafeAreaView style={{ flex: 1 }}>
            <View style={styles.fullscreenHeader}>
              <Text style={styles.fullscreenTitle}>Packaging Inspection</Text>
              <TouchableOpacity
                style={styles.fullscreenCloseBtn}
                onPress={() => setShowFullscreenPhoto(false)}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              >
                <Text style={styles.fullscreenCloseBtnText}>✕ Close</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.fullscreenImageContainer}>
              {fullscreenUri ? (
                <Image
                  source={{ uri: fullscreenUri }}
                  style={styles.fullscreenImage}
                  resizeMode="contain"
                />
              ) : null}
            </View>
          </SafeAreaView>
        </View>
      </Modal>

      {/* ========================================================================= */}
      {/* 🏪 MODAL: ALREADY IN YOUR STORE — RESTOCK & UPDATE */}
      {/* ========================================================================= */}
      <Modal
        visible={showRestockModal && !!selectedProduct}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowRestockModal(false)}
      >
        <SafeAreaView style={styles.showcaseModalContainer}>
          <View style={[styles.showcaseHeader, { backgroundColor: '#1E3A8A', paddingTop: modalTopPad }]}>
            <View style={{ flex: 1 }}>
              <View style={styles.showcaseHeaderBadgeRow}>
                <View style={[styles.showcaseHeaderAiPill, { backgroundColor: '#FEF3C7' }]}>
                  <Text style={[styles.showcaseHeaderAiPillText, { color: '#92400E' }]}>🏪 ALREADY IN YOUR STORE</Text>
                </View>
                {selectedProduct?.barcode ? (
                  <View style={styles.showcaseHeaderBarcodePill}>
                    <Text style={styles.showcaseHeaderBarcodeText}>🏷️ {selectedProduct.barcode}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.showcaseHeaderTitle}>Restock & Update Listing</Text>
            </View>
            <TouchableOpacity
              style={styles.showcaseCloseBtn}
              onPress={() => setShowRestockModal(false)}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            >
              <Text style={styles.showcaseCloseBtnText}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.showcaseScrollContent}>
            {/* Product Summary Header */}
            <View style={styles.restockSummaryCard}>
              {selectedProduct?.imageUrl ? (
                <Image
                  source={{ uri: resolveImageUrl(selectedProduct.imageUrl) }}
                  style={styles.restockThumbImg}
                  resizeMode="contain"
                />
              ) : (
                <View style={[styles.restockThumbImg, { justifyContent: 'center', alignItems: 'center', backgroundColor: '#F1F5F9' }]}>
                  <Text style={{ fontSize: 28 }}>🛍️</Text>
                </View>
              )}
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.restockProductName}>{selectedProduct?.name}</Text>
                <Text style={styles.restockMetaLine}>
                  {selectedProduct?.brandName} • {selectedProduct?.unitSize || '1 Unit'}
                </Text>
                <View style={styles.restockCurrentStatsRow}>
                  <View style={styles.restockStatBadge}>
                    <Text style={styles.restockStatLabel}>Current Stock</Text>
                    <Text style={styles.restockStatVal}>{selectedProduct?.currentStoreStock ?? 0} units</Text>
                  </View>
                  <View style={styles.restockStatBadge}>
                    <Text style={styles.restockStatLabel}>Selling At</Text>
                    <Text style={[styles.restockStatVal, { color: '#059669' }]}>
                      ₹{selectedProduct?.currentStoreDiscountPrice ?? selectedProduct?.currentStorePrice ?? 0}
                    </Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Add New Stock Card */}
            <View style={styles.restockSectionCard}>
              <Text style={styles.restockSectionTitle}>📦 Add New Stock Units</Text>
              <Text style={styles.restockSectionSub}>
                New units are added on top of your existing shelf stock
              </Text>

              <View style={styles.restockQtyRow}>
                <TextInput
                  style={styles.restockQtyInput}
                  value={restockAddQty}
                  onChangeText={(t) => setRestockAddQty(t.replace(/[^0-9]/g, ''))}
                  keyboardType="numeric"
                  placeholder="10"
                />
                <View style={styles.restockTotalPreview}>
                  <Text style={styles.restockTotalLabel}>New Total Stock</Text>
                  <Text style={styles.restockTotalValue}>
                    {(selectedProduct?.currentStoreStock ?? 0) + (parseInt(restockAddQty, 10) || 0)} units
                  </Text>
                </View>
              </View>

              <View style={styles.priceShortcutsRow}>
                {[5, 10, 20, 50].map((amt) => (
                  <TouchableOpacity
                    key={amt}
                    style={[
                      styles.priceShortcutBtn,
                      restockAddQty === amt.toString() && styles.priceShortcutBtnActive,
                    ]}
                    onPress={() => setRestockAddQty(amt.toString())}
                  >
                    <Text
                      style={[
                        styles.priceShortcutText,
                        restockAddQty === amt.toString() && styles.priceShortcutTextActive,
                      ]}
                    >
                      +{amt} units
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Update Pricing & Batch / Expiry */}
            <View style={styles.restockSectionCard}>
              <Text style={styles.restockSectionTitle}>💰 Update Price, Batch & Expiry (Optional)</Text>
              <View style={[styles.row, { marginTop: 10 }]}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.showcaseInputLabel}>Printed MRP (₹)</Text>
                  <TextInput
                    style={styles.restockFieldInput}
                    value={restockMrp}
                    onChangeText={(t) => setRestockMrp(t.replace(/[^0-9.]/g, ''))}
                    keyboardType="numeric"
                    placeholder="MRP"
                  />
                </View>
                <View style={{ flex: 1, marginLeft: 8 }}>
                  <Text style={styles.showcaseInputLabel}>Selling Price (₹)</Text>
                  <TextInput
                    style={[styles.restockFieldInput, { borderColor: '#059669', borderWidth: 1.5 }]}
                    value={restockSellingPrice}
                    onChangeText={(t) => setRestockSellingPrice(t.replace(/[^0-9.]/g, ''))}
                    keyboardType="numeric"
                    placeholder="Selling"
                  />
                </View>
              </View>

              <View style={[styles.row, { marginTop: 10 }]}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.showcaseInputLabel}>Batch No.</Text>
                  <TextInput
                    style={styles.restockFieldInput}
                    value={restockBatch}
                    onChangeText={setRestockBatch}
                    placeholder="e.g. IF 261005"
                  />
                </View>
                <View style={{ flex: 1, marginLeft: 8 }}>
                  <Text style={styles.showcaseInputLabel}>Expiry Date</Text>
                  <TextInput
                    style={styles.restockFieldInput}
                    value={restockExpiryDate}
                    onChangeText={setRestockExpiryDate}
                    placeholder="e.g. 12/2027"
                  />
                </View>
              </View>
            </View>
          </ScrollView>

          <View style={styles.showcaseFooterBar}>
            <TouchableOpacity
              style={[styles.showcaseContinueBtn, { backgroundColor: '#1E3A8A' }]}
              onPress={handleConfirmRestock}
              disabled={isRestocking}
              activeOpacity={0.85}
            >
              {isRestocking ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.showcaseContinueBtnText}>✓ Update Store Stock & Price</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.showcaseRetakeBtn}
              onPress={() => {
                if (!selectedProduct) return;
                setShowRestockModal(false);
                setIsNewPackSize(true);
                setSelectedProduct({
                  ...selectedProduct,
                  inSellerStore: false,
                  sellerProductId: undefined,
                });
                setShowcasePhotoTab('front');
                setShowProductShowcase(true);
              }}
              activeOpacity={0.8}
            >
              <Text style={styles.showcaseRetakeBtnText}>📦 Different Pack Size? Add as New Size</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#034833',
  },
  backBtn: { padding: 6, marginRight: 10 },
  backBtnText: { color: '#FFFFFF', fontSize: 20, fontWeight: 'bold' },
  headerTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: 'bold' },
  content: { padding: 16 },
  searchCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 5,
  },
  sectionLabel: { fontSize: 16, fontWeight: '800', color: '#034833', marginBottom: 4 },
  sectionSubtitle: { fontSize: 12, color: '#64748B', marginBottom: 14 },
  heroScanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    borderWidth: 2,
    borderColor: '#059669',
    borderRadius: 14,
    padding: 14,
    shadowColor: '#059669',
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  heroScanIconWrapper: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#D1FAE5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  heroScanTitle: { fontSize: 15, fontWeight: '800', color: '#065F46' },
  heroScanSubtitle: { fontSize: 11, color: '#047857', marginTop: 2 },
  heroScanActionBadge: {
    backgroundColor: '#059669',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    marginLeft: 6,
  },
  heroScanActionText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  quickActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  quickActionBtn: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  quickActionText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 16,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E2E8F0',
  },
  dividerText: {
    marginHorizontal: 10,
    fontSize: 10,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.5,
  },
  subFieldLabel: { fontSize: 12, fontWeight: '700', color: '#475569', marginBottom: 6 },
  searchRow: { flexDirection: 'row', alignItems: 'center' },
  barcodeIconPrefix: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderTopLeftRadius: 10,
    borderBottomLeftRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  inputField: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    borderTopRightRadius: 0,
    borderBottomRightRadius: 0,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
    fontWeight: '600',
  },
  searchBtn: {
    backgroundColor: '#034833',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderTopRightRadius: 10,
    borderBottomRightRadius: 10,
  },
  searchBtnText: { color: '#FACC15', fontWeight: 'bold', fontSize: 14 },
  aiScanBtn: {
    marginTop: 14,
    backgroundColor: '#DCFCE7',
    borderWidth: 1.5,
    borderColor: '#10B981',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiScanBtnText: { color: '#034833', fontWeight: '700', fontSize: 13 },
  progressCard: {
    marginTop: 12,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 10,
    padding: 12,
  },
  progressHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  progressStepText: { fontSize: 12, fontWeight: '700', color: '#166534', flex: 1 },
  progressPercentText: { fontSize: 12, fontWeight: '800', color: '#15803D', marginLeft: 8 },
  progressBarTrack: {
    height: 6,
    backgroundColor: '#DCFCE7',
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#16A34A',
    borderRadius: 4,
  },
  helpText: { color: '#64748B', fontSize: 11, marginTop: 10, lineHeight: 16 },
  formCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    elevation: 2,
  },
  reviewBanner: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#F59E0B',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  reviewBannerTitle: { color: '#92400E', fontWeight: '700', fontSize: 13, marginBottom: 4 },
  reviewBannerText: { color: '#78350F', fontSize: 12, lineHeight: 16 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 12, gap: 6 },
  sourceTag: { backgroundColor: '#E0F2FE', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
  sourceTagText: { color: '#0369A1', fontSize: 11, fontWeight: '700' },
  barcodeTag: { backgroundColor: '#F1F5F9', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
  barcodeTagText: { color: '#334155', fontSize: 11, fontWeight: '700' },
  // Rich Product Showcase Banner Button
  openShowcaseCardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    borderWidth: 1.5,
    borderColor: '#10B981',
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
    shadowColor: '#059669',
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  openShowcaseIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#D1FAE5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  openShowcaseCardTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#065F46',
  },
  openShowcaseCardSub: {
    fontSize: 11,
    color: '#047857',
    marginTop: 2,
  },
  openShowcaseBadge: {
    backgroundColor: '#059669',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
    marginLeft: 6,
  },
  openShowcaseBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },

  photosRow: { flexDirection: 'row', marginBottom: 14 },
  photoContainer: { alignItems: 'center' },
  photoHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: 96,
    marginBottom: 4,
  },
  photoLabel: { fontSize: 11, fontWeight: '700', color: '#475569' },
  photoZoomIcon: { fontSize: 9, fontWeight: '800', color: '#059669' },
  productImg: {
    width: 96,
    height: 96,
    borderRadius: 12,
    resizeMode: 'contain',
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
  },
  imgPlaceholder: {
    width: 96,
    height: 96,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  fieldLabel: { fontSize: 12, fontWeight: '600', color: '#64748B', marginBottom: 4 },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    color: '#0F172A',
  },
  row: { flexDirection: 'row', marginTop: 10 },
  metaDetailsCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 12,
    marginTop: 12,
  },
  metaDetailsHeader: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 6 },
  metaRow: { fontSize: 12, color: '#475569', marginBottom: 3 },
  metaBold: { fontWeight: '700', color: '#1E293B' },
  pricingSection: { marginTop: 18, paddingTop: 14, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  pricingHeader: { fontSize: 15, fontWeight: '700', color: '#034833', marginBottom: 10 },
  saveBtn: {
    backgroundColor: '#059669',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 20,
  },
  saveBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: 'bold' },

  // Live Camera Scanner Modal Styles
  scannerModalContainer: { flex: 1, backgroundColor: '#000000' },
  scannerModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#034833',
  },
  scannerModalTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: 'bold' },
  scannerCloseBtn: {
    backgroundColor: '#EF4444',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  scannerCloseBtnText: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 13 },
  cameraContainer: { flex: 1, position: 'relative' },
  reticleOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  reticleBox: {
    width: 280,
    height: 180,
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  corner: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderColor: '#10B981',
  },
  cornerTL: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4 },
  cornerTR: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4 },
  cornerBL: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4 },
  cornerBR: { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4 },
  laserLine: {
    width: '90%',
    height: 2,
    backgroundColor: '#EF4444',
    shadowColor: '#EF4444',
    shadowOpacity: 0.8,
    shadowRadius: 4,
  },
  reticleInstruction: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 24,
    textAlign: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 16,
  },
  scannerFallbackSnapBtn: {
    marginTop: 18,
    backgroundColor: '#059669',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 20,
    alignSelf: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 3,
  },
  scannerFallbackSnapText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },

  // Rich Visual Product Showcase Modal Styles
  showcaseModalContainer: {
    flex: 1,
    backgroundColor: '#0F172A',
  },
  showcaseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#034833',
    borderBottomWidth: 1,
    borderBottomColor: '#065F46',
  },
  showcaseHeaderBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  showcaseHeaderAiPill: {
    backgroundColor: '#059669',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  showcaseHeaderAiPillText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  showcaseHeaderBarcodePill: {
    backgroundColor: 'rgba(255,255,255,0.15)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  showcaseHeaderBarcodeText: {
    color: '#FACC15',
    fontSize: 10,
    fontWeight: '700',
  },
  showcaseHeaderTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
  },
  showcaseCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  showcaseCloseBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  showcaseScrollContent: {
    padding: 16,
    paddingBottom: 24,
    backgroundColor: '#F8FAFC',
  },
  showcaseHeroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  showcasePhotoViewport: {
    width: '100%',
    height: 260,
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    position: 'relative',
  },
  showcaseHeroImage: {
    width: '100%',
    height: '100%',
  },
  showcasePlaceholderBox: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  showcaseFloatingBrandingPill: {
    position: 'absolute',
    top: 12,
    left: 12,
    backgroundColor: '#059669',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  showcaseFloatingBrandingText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  showcaseFloatingZoomPill: {
    position: 'absolute',
    bottom: 12,
    alignSelf: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  showcaseFloatingZoomText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  showcaseTabRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  showcaseTabBtn: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  showcaseTabBtnActive: {
    backgroundColor: '#ECFDF5',
    borderColor: '#059669',
  },
  showcaseTabBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  showcaseTabBtnTextActive: {
    color: '#065F46',
    fontWeight: '800',
  },

  // Customer Store Card Mockup
  showcaseStoreCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  showcaseStoreCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  showcaseStoreCardSub: {
    fontSize: 10,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 1,
  },
  showcaseStoreStatusBadge: {
    backgroundColor: '#DEF7EC',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  showcaseStoreStatusText: {
    color: '#03543F',
    fontSize: 10,
    fontWeight: '800',
  },
  showcaseProductTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 10,
    lineHeight: 24,
  },
  showcasePillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 14,
  },
  showcaseBrandPill: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  showcaseBrandPillText: {
    color: '#1E40AF',
    fontSize: 11,
    fontWeight: '700',
  },
  showcaseCategoryPill: {
    backgroundColor: '#F3E8FF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E9D5FF',
  },
  showcaseCategoryPillText: {
    color: '#6B21A8',
    fontSize: 11,
    fontWeight: '700',
  },
  showcasePackPill: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  showcasePackPillText: {
    color: '#92400E',
    fontSize: 11,
    fontWeight: '700',
  },
  showcaseImageTabRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  showcaseImageTabBtn: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  showcaseImageTabBtnActive: {
    backgroundColor: '#ECFDF5',
    borderColor: '#059669',
  },
  showcaseImageTabBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  showcaseImageTabBtnTextActive: {
    color: '#065F46',
    fontWeight: '800',
  },
  suggestedStripContainer: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  suggestedStripTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 8,
  },
  suggestedThumbRow: {
    gap: 8,
    paddingVertical: 2,
  },
  suggestedThumbCard: {
    width: 66,
    height: 66,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    padding: 4,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  suggestedThumbCardActive: {
    borderColor: '#059669',
    borderWidth: 2.5,
    backgroundColor: '#ECFDF5',
  },
  suggestedThumbImg: {
    width: '100%',
    height: '100%',
  },
  suggestedThumbCheck: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#059669',
    justifyContent: 'center',
    alignItems: 'center',
  },
  suggestedThumbCheckText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
  },
  inlineImageSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  inlineImageSearchInput: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12,
    color: '#0F172A',
  },
  inlineImageSearchBtn: {
    backgroundColor: '#0F766E',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  inlineImageSearchBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  showcasePricingBox: {
    backgroundColor: '#F0FDF4',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1.5,
    borderColor: '#86EFAC',
    marginBottom: 16,
  },
  showcasePricingHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  showcasePricingBoxTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#065F46',
  },
  showcasePricingBoxSub: {
    fontSize: 11,
    fontWeight: '600',
    color: '#059669',
  },
  showcasePricingInputsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  showcaseMrpCol: {
    flex: 1,
  },
  showcaseMrpDisplay: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 4,
  },
  showcaseMrpValue: {
    fontSize: 16,
    fontWeight: '700',
    color: '#64748B',
  },
  showcaseSellingPriceCol: {
    flex: 1.2,
  },
  showcaseInputLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
  },
  showcasePriceInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#059669',
    paddingHorizontal: 10,
    marginTop: 4,
  },
  showcaseRupeePrefix: {
    fontSize: 16,
    fontWeight: '800',
    color: '#059669',
    marginRight: 4,
  },
  showcasePriceInput: {
    flex: 1,
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    paddingVertical: 8,
  },
  priceShortcutsRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 10,
  },
  priceShortcutBtn: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    paddingVertical: 6,
    paddingHorizontal: 4,
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  priceShortcutBtnActive: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  priceShortcutText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#047857',
  },
  priceShortcutTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  showcasePriceBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
  },
  showcasePriceLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  showcasePriceVal: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 2,
  },
  showcaseStorePriceWrap: {
    alignItems: 'flex-end',
  },
  showcaseStorePriceLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
  },
  showcaseStorePriceVal: {
    fontSize: 18,
    fontWeight: '900',
    color: '#059669',
  },
  showcaseFactsList: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  showcaseFactsHeader: {
    fontSize: 12,
    fontWeight: '800',
    color: '#334155',
    marginBottom: 8,
  },
  showcaseFactRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  showcaseFactLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  showcaseFactVal: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1E293B',
    maxWidth: '65%',
    textAlign: 'right',
  },
  showcaseFooterBar: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    gap: 8,
  },
  showcaseContinueBtn: {
    backgroundColor: '#059669',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    shadowColor: '#059669',
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  showcaseContinueBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  showcaseRetakeBtn: {
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  showcaseRetakeBtnText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '700',
  },

  // Fullscreen Inspection Modal Styles
  fullscreenModalBackdrop: {
    flex: 1,
    backgroundColor: '#000000',
  },
  fullscreenHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: 'rgba(0,0,0,0.85)',
  },
  fullscreenTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  fullscreenCloseBtn: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  fullscreenCloseBtnText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 13,
  },
  fullscreenImageContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullscreenImage: {
    width: '100%',
    height: '100%',
  },

  // "Already in Store" Restock Modal Styles
  restockSummaryCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
    alignItems: 'center',
  },
  restockThumbImg: {
    width: 74,
    height: 74,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  restockProductName: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  restockMetaLine: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    fontWeight: '600',
  },
  restockCurrentStatsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  restockStatBadge: {
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  restockStatLabel: {
    fontSize: 10,
    color: '#64748B',
    fontWeight: '600',
  },
  restockStatVal: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
  },
  restockSectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
  },
  restockSectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  restockSectionSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
    marginBottom: 10,
  },
  restockQtyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  restockQtyInput: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderWidth: 2,
    borderColor: '#1E3A8A',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  restockTotalPreview: {
    flex: 1.3,
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'center',
  },
  restockTotalLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#1E40AF',
  },
  restockTotalValue: {
    fontSize: 16,
    fontWeight: '900',
    color: '#1E3A8A',
    marginTop: 2,
  },
  restockFieldInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 4,
  },
});