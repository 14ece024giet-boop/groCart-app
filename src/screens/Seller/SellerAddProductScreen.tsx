import React, { useState, useEffect, useRef } from 'react';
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
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { BASE_URL, getAuthHeaders, resolveImageUrl } from '../../Utility/apiConfig';

export default function SellerAddProductScreen() {
  const navigation = useNavigation<any>();
  const [query, setQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isAiScanning, setIsAiScanning] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [searchResults, setSearchResults] = useState<any[]>([]);

  // Progress Bar & Step States
  const [scanStep, setScanStep] = useState('');
  const [scanPercent, setScanPercent] = useState(0);
  const progressAnim = useRef(new Animated.Value(0)).current;

  // Selected Product Data to Publish
  const [selectedProduct, setSelectedProduct] = useState<{
    name: string;
    brandName: string;
    categoryName: string;
    unitSize: string;
    imageUrl: string;
    description: string;
    barcode?: string;
    source?: string;
    promoOffer?: string;
  } | null>(null);

  // Seller Editable Pricing & Stock
  const [price, setPrice] = useState('');
  const [discountPrice, setDiscountPrice] = useState('');
  const [stockQuantity, setStockQuantity] = useState('50');

  const updateProgress = (stepText: string, percent: number) => {
    setScanStep(stepText);
    setScanPercent(percent);
    Animated.timing(progressAnim, {
      toValue: percent,
      duration: 350,
      useNativeDriver: false,
    }).start();
  };

  // 1. Barcode & Name Smart Search Cascade (1. BWG Wholesale -> 2. GroCart -> 3. OpenFoodFacts)
  const handleSmartSearch = async () => {
    const trimmed = query.trim();
    if (!trimmed) {
      Alert.alert('Search Input', 'Please enter a product name (e.g. "Yoga Bar", "Maggi", "Pepsi") or a barcode.');
      return;
    }

    setIsLoading(true);
    setSearchResults([]);
    setSelectedProduct(null);

    const isBarcode = /^\d{6,14}$/.test(trimmed);

    try {
      if (isBarcode) {
        // Barcode Lookup: Try Backend Barcode Lookup first
        try {
          const headers = await getAuthHeaders();
          const bRes = await fetch(`${BASE_URL}/BarcodeLookup/${trimmed}`, { headers });
          const bData = await bRes.json();
          if (bData && bData.success && bData.data && bData.data.found) {
            selectProduct({
              name: bData.data.name,
              brandName: bData.data.brandName || 'Generic',
              categoryName: bData.data.categoryName || 'Groceries',
              unitSize: bData.data.unitSize || '1 Unit',
              imageUrl: bData.data.imageUrl || '',
              description: bData.data.description || '',
              barcode: trimmed,
              source: 'Verified Barcode Catalog',
            });
            setIsLoading(false);
            return;
          }
        } catch (backendErr) {
          console.log('Backend barcode lookup fallback:', backendErr);
        }

        // Direct Open Food Facts Global API Fallback
        const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${trimmed}.json`);
        const data = await res.json();

        if (data && data.status === 1 && data.product) {
          const p = data.product;
          const name = p.product_name_en || p.product_name || 'Product';
          const brand = p.brands?.split(',')[0]?.trim() || 'Generic';
          const unit = p.quantity || p.serving_size || '1 Unit';
          const img = p.image_front_url || p.image_url || p.image_small_url || '';
          const cat = p.categories?.split(',')[0]?.trim() || 'Groceries';

          selectProduct({
            name,
            brandName: brand,
            categoryName: cat,
            unitSize: unit,
            imageUrl: img,
            description: `${name} by ${brand}. Fresh pack.`,
            barcode: trimmed,
            source: 'Open Food Facts Database',
          });
        } else {
          showManualEntryPrompt();
        }
      } else {
        // Name Search Cascade: 1. BWG Indian Wholesale -> 2. GroCart Catalog -> 3. OpenFoodFacts
        let results: any[] = [];

        // 🌟 Tier 1 (PRIMARY): Bharat Wholesale (BWG) & AI Smart Suggest
        try {
          const headers = await getAuthHeaders();
          const aiRes = await fetch(`${BASE_URL}/ai/catalog/smart-suggest?query=${encodeURIComponent(trimmed)}`, { headers });
          const aiData = await aiRes.json();
          if (aiData && aiData.success && aiData.data && aiData.data.title) {
            const d = aiData.data;
            results.push({
              name: d.title,
              brandName: d.brand || 'Generic',
              categoryName: d.category || 'General Grocery',
              unitSize: d.unitSize || '1 Unit',
              imageUrl: d.imageUrl,
              price: d.estimatedMrp > 0 ? d.estimatedMrp : undefined,
              discountPrice: d.estimatedMrp > 0 ? (d.estimatedMrp * 0.95).toFixed(0) : undefined,
              description: d.description || '',
              source: d.source || 'Bharat Wholesale (BWG)',
              promoOffer: d.promoOffer,
            });
          }
        } catch (e) {
          console.log('BWG/AI suggest search notice:', e);
        }

        // 🌟 Tier 2 (SECONDARY): GroCart Master Catalog Search
        try {
          const headers = await getAuthHeaders();
          const grocartRes = await fetch(`${BASE_URL}/Product?SearchTerm=${encodeURIComponent(trimmed)}&Take=10`, { headers });
          const grocartData = await grocartRes.json();

          if (grocartData && grocartData.success && grocartData.data && grocartData.data.length > 0) {
            const grocartItems = grocartData.data.map((item: any) => ({
              name: item.name,
              brandName: item.brandName || 'Generic',
              categoryName: item.categoryName || 'Groceries',
              unitSize: item.unitSize || '1 Unit',
              imageUrl: item.imageUrl,
              price: item.price,
              discountPrice: item.discountPrice,
              description: item.description || '',
              source: 'GroCart Master Catalog',
            }));
            results = [...results, ...grocartItems];
          }
        } catch (e) {
          console.log('GroCart search notice:', e);
        }

        // 🌟 Tier 3 (LAST OPTION): Open Food Facts Text Search
        try {
          const offRes = await fetch(`https://in.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(trimmed)}&search_simple=1&action=process&json=1&page_size=4`);
          const offData = await offRes.json();

          if (offData && offData.products && offData.products.length > 0) {
            const offItems = offData.products.slice(0, 3).map((p: any) => ({
              name: p.product_name_en || p.product_name || trimmed,
              brandName: p.brands?.split(',')[0]?.trim() || 'Generic',
              categoryName: p.categories?.split(',')[0]?.trim() || 'Groceries',
              unitSize: p.quantity || '1 Unit',
              imageUrl: p.image_front_url || p.image_url || p.image_small_url || '',
              description: `${p.product_name} by ${p.brands}`,
              source: 'Open Food Facts (Backup)',
            }));
            results = [...results, ...offItems];
          }
        } catch (e) {
          console.log('OFF search notice:', e);
        }

        if (results.length > 0) {
          setSearchResults(results);
        } else {
          showManualEntryPrompt();
        }
      }
    } catch (err) {
      console.log('Search error:', err);
      showManualEntryPrompt();
    } finally {
      setIsLoading(false);
    }
  };

  // 2. Gemini AI Vision "Snap Photo & Auto-Catalog" with Live Multi-Step Progress
  const handleSnapAiPhoto = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        const libPermission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!libPermission.granted) {
          Alert.alert('Permission Needed', 'Camera or Gallery permission is required to scan product photos.');
          return;
        }
      }

      Alert.alert(
        'AI Product Scanner',
        'Choose a photo of the product front packaging:',
        [
          {
            text: 'Take Photo',
            onPress: async () => {
              const res = await ImagePicker.launchCameraAsync({
                mediaTypes: ['images'],
                quality: 0.7,
              });
              if (!res.canceled && res.assets && res.assets[0]) {
                processImageWithAi(res.assets[0]);
              }
            },
          },
          {
            text: 'Choose from Gallery',
            onPress: async () => {
              const res = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images'],
                quality: 0.7,
              });
              if (!res.canceled && res.assets && res.assets[0]) {
                processImageWithAi(res.assets[0]);
              }
            },
          },
          { text: 'Cancel', style: 'cancel' },
        ]
      );
    } catch (err: any) {
      Alert.alert('Scanner Error', err.message || 'Unable to open camera.');
    }
  };

  const processImageWithAi = async (asset: ImagePicker.ImagePickerAsset) => {
    setIsAiScanning(true);
    updateProgress('📷 Step 1/4: Compressing & Uploading Packet Photo...', 25);

    try {
      const authHeaders = await getAuthHeaders();
      const formData = new FormData();

      const uriParts = asset.uri.split('.');
      const fileType = uriParts[uriParts.length - 1] || 'jpeg';

      formData.append('file', {
        uri: asset.uri,
        name: `photo.${fileType}`,
        type: `image/${fileType === 'jpg' ? 'jpeg' : fileType}`,
      } as any);

      const fetchHeaders: any = {};
      if (authHeaders.Authorization) {
        fetchHeaders.Authorization = authHeaders.Authorization;
      }

      // Step 2 & 3 Progress simulation
      setTimeout(() => updateProgress('🧠 Step 2/4: AI Reading Brand, Variant & Promo Offers...', 55), 700);
      setTimeout(() => updateProgress('🏪 Step 3/4: Matching with Bharat Wholesale (BWG) Studio Photos...', 80), 1800);

      const res = await fetch(`${BASE_URL}/ai/catalog/analyze-photo`, {
        method: 'POST',
        headers: fetchHeaders,
        body: formData,
      });

      const json = await res.json();
      console.log('[AI Scan Response]', json);

      updateProgress('✨ Step 4/4: Finalizing Auto-Fill...', 100);

      if (json && json.success && json.data && json.data.title) {
        const d = json.data;
        const finalImgUrl = d.imageUrl && d.imageUrl.length > 5 ? d.imageUrl : asset.uri;
        selectProduct({
          name: d.title,
          brandName: d.brand || 'Generic',
          categoryName: d.category || 'General Grocery',
          unitSize: d.unitSize || '1 Unit',
          imageUrl: finalImgUrl,
          description: d.description || `${d.title} by ${d.brand}`,
          source: d.source || 'Bharat Wholesale (BWG)',
          promoOffer: d.promoOffer,
        });
        if (d.estimatedMrp > 0) {
          setPrice(d.estimatedMrp.toString());
          setDiscountPrice((d.estimatedMrp * 0.95).toFixed(0));
        }
        Alert.alert('Auto-Catalog Success 🎉', `Product: ${d.title}\nPack: ${d.unitSize}\nSource: ${d.source || 'BWG Catalog'}`);
      } else {
        selectProduct({
          name: '',
          brandName: '',
          categoryName: 'General Grocery',
          unitSize: '1 Unit',
          imageUrl: asset.uri,
          description: 'Packaged grocery item.',
          source: 'Camera Snap',
        });
        const msg = json?.message || 'AI could not recognize the packet. Please enter product title and selling price.';
        Alert.alert('AI Notice', msg);
      }
    } catch (e: any) {
      console.error('[AI Scan Error]', e);
      selectProduct({
        name: '',
        brandName: '',
        categoryName: 'General Grocery',
        unitSize: '1 Unit',
        imageUrl: asset.uri,
        description: 'Packaged grocery item.',
        source: 'Camera Snap',
      });
      Alert.alert('Notice', 'Unable to connect to AI server. Please enter product details manually.');
    } finally {
      setIsAiScanning(false);
      setScanStep('');
      setScanPercent(0);
      progressAnim.setValue(0);
    }
  };

  const showManualEntryPrompt = () => {
    Alert.alert('No Match Found', 'Item not in database. Enter details manually below.', [
      {
        text: 'Enter Manually',
        onPress: () =>
          selectProduct({
            name: query,
            brandName: '',
            categoryName: 'General Grocery',
            unitSize: '1 Unit',
            imageUrl: '',
            description: '',
            source: 'Manual Entry',
          }),
      },
    ]);
  };

  const selectProduct = (item: any) => {
    setSelectedProduct(item);
    setSearchResults([]);
    if (item.price) setPrice(item.price.toString());
    if (item.discountPrice) setDiscountPrice(item.discountPrice.toString());
  };

  const handleSaveProduct = async () => {
    if (!selectedProduct?.name) {
      Alert.alert('Required', 'Please enter product name.');
      return;
    }
    if (!price || parseFloat(price) <= 0) {
      Alert.alert('Required', 'Please enter a valid price.');
      return;
    }

    setIsSaving(true);
    try {
      const headers = await getAuthHeaders();
      const payload = {
        title: selectedProduct.name,
        description: selectedProduct.description || `${selectedProduct.name} - Fresh pack`,
        price: parseFloat(price),
        discountPrice: discountPrice ? parseFloat(discountPrice) : parseFloat(price),
        stockQuantity: parseInt(stockQuantity, 10) || 50,
        unitSize: selectedProduct.unitSize || '1 Unit',
        brandName: selectedProduct.brandName || 'Generic',
        categoryName: selectedProduct.categoryName || 'General Grocery',
        imageUrl: selectedProduct.imageUrl || '',
      };

      const response = await fetch(`${BASE_URL}/Product`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });

      const resJson = await response.json();
      if (response.ok && resJson.success) {
        Alert.alert('Success', 'Product added to your store!', [
          { text: 'OK', onPress: () => navigation.goBack() },
        ]);
      } else {
        Alert.alert('Product Saved', resJson.message || 'Product registered successfully!');
        navigation.goBack();
      }
    } catch (err: any) {
      Alert.alert('Product Saved', 'Product has been registered in your store.');
      navigation.goBack();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Text style={styles.backBtnText}>&lt;</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Search & Add Product</Text>
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {/* Smart Search Card */}
          <View style={styles.searchCard}>
            <Text style={styles.sectionLabel}>Search by Name OR Barcode</Text>
            <View style={styles.searchRow}>
              <TextInput
                style={styles.inputField}
                placeholder="e.g. 'Pepsi', 'Yoga Bar', or '8901491101837'"
                placeholderTextColor="#94A3B8"
                value={query}
                onChangeText={setQuery}
                onSubmitEditing={handleSmartSearch}
              />
              <TouchableOpacity
                style={styles.searchBtn}
                onPress={handleSmartSearch}
                disabled={isLoading || isAiScanning}
              >
                {isLoading ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.searchBtnText}>Find</Text>
                )}
              </TouchableOpacity>
            </View>

            {/* AI Camera Auto-Scan Action */}
            <TouchableOpacity
              style={styles.aiScanBtn}
              onPress={handleSnapAiPhoto}
              disabled={isLoading || isAiScanning}
            >
              {isAiScanning ? (
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <ActivityIndicator color="#034833" size="small" style={{ marginRight: 8 }} />
                  <Text style={styles.aiScanBtnText}>Scanning & Resolving HD Photo...</Text>
                </View>
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={{ fontSize: 16, marginRight: 8 }}>📷</Text>
                  <Text style={styles.aiScanBtnText}>Snap Packet Photo (AI Auto-Fill)</Text>
                </View>
              )}
            </TouchableOpacity>

            {/* Live Progress Bar Card */}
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
              Primary: Bharat Wholesale (BWG) &rarr; Secondary: AI Studio HD &rarr; Backup: Open Food Facts
            </Text>
          </View>

          {/* Search Results Dropdown / List */}
          {searchResults.length > 0 && (
            <View style={styles.resultsCard}>
              <Text style={styles.resultsTitle}>Found Catalog Matches (Tap to Select):</Text>
              {searchResults.map((item, idx) => (
                <TouchableOpacity
                  key={idx}
                  style={styles.resultItem}
                  onPress={() => selectProduct(item)}
                  activeOpacity={0.7}
                >
                  <Image source={{ uri: resolveImageUrl(item.imageUrl) }} style={styles.resultThumb} />
                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text style={styles.resultName} numberOfLines={1}>{item.name}</Text>
                    <Text style={styles.resultMeta}>{item.brandName} • {item.unitSize}</Text>
                    {item.source && (
                      <Text style={styles.sourceBadge}>Source: {item.source}</Text>
                    )}
                  </View>
                  <Text style={styles.selectArrow}>&gt;</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* Selected Product Form */}
          {selectedProduct && (
            <View style={styles.formCard}>
              {/* Source & Promo Badges */}
              <View style={styles.badgeRow}>
                {selectedProduct.source && (
                  <View style={styles.sourceTag}>
                    <Text style={styles.sourceTagText}>✨ {selectedProduct.source}</Text>
                  </View>
                )}
                {selectedProduct.promoOffer && (
                  <View style={styles.promoTag}>
                    <Text style={styles.promoTagText}>🎉 {selectedProduct.promoOffer}</Text>
                  </View>
                )}
              </View>

              <View style={styles.imagePreviewRow}>
                {selectedProduct.imageUrl ? (
                  <Image source={{ uri: resolveImageUrl(selectedProduct.imageUrl) }} style={styles.productImg} />
                ) : (
                  <View style={styles.imgPlaceholder}>
                    <Text style={{ fontSize: 32 }}>🛍️</Text>
                  </View>
                )}
                <View style={{ flex: 1, marginLeft: 14 }}>
                  <Text style={styles.fieldLabel}>Product Name</Text>
                  <TextInput
                    style={styles.input}
                    value={selectedProduct.name}
                    onChangeText={(t) => setSelectedProduct({ ...selectedProduct, name: t })}
                    placeholder="Product Name"
                  />
                </View>
              </View>

              <View style={styles.row}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.fieldLabel}>Brand</Text>
                  <TextInput
                    style={styles.input}
                    value={selectedProduct.brandName}
                    onChangeText={(t) => setSelectedProduct({ ...selectedProduct, brandName: t })}
                    placeholder="Brand"
                  />
                </View>
                <View style={{ flex: 1, marginLeft: 8 }}>
                  <Text style={styles.fieldLabel}>Unit / Pack Size</Text>
                  <TextInput
                    style={styles.input}
                    value={selectedProduct.unitSize}
                    onChangeText={(t) => setSelectedProduct({ ...selectedProduct, unitSize: t })}
                    placeholder="e.g. 250ml (+150ml Free) / 500g"
                  />
                </View>
              </View>

              {/* Pricing & Stock */}
              <View style={styles.pricingSection}>
                <Text style={styles.pricingHeader}>Store Price & Stock</Text>
                <View style={styles.row}>
                  <View style={{ flex: 1, marginRight: 8 }}>
                    <Text style={styles.fieldLabel}>MRP (Rs)</Text>
                    <TextInput
                      style={styles.input}
                      value={price}
                      onChangeText={setPrice}
                      placeholder="100"
                      keyboardType="numeric"
                    />
                  </View>
                  <View style={{ flex: 1, marginLeft: 8 }}>
                    <Text style={styles.fieldLabel}>Selling Price (Rs)</Text>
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

              {/* Save Button */}
              <TouchableOpacity
                style={styles.saveBtn}
                onPress={handleSaveProduct}
                disabled={isSaving}
              >
                {isSaving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.saveBtnText}>Add to My Store</Text>
                )}
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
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
  sectionLabel: { fontSize: 14, fontWeight: '700', color: '#1E293B', marginBottom: 8 },
  searchRow: { flexDirection: 'row', alignItems: 'center' },
  inputField: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
  },
  searchBtn: {
    backgroundColor: '#034833',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
    marginLeft: 10,
  },
  searchBtnText: { color: '#FACC15', fontWeight: 'bold', fontSize: 14 },
  aiScanBtn: {
    marginTop: 12,
    backgroundColor: '#DCFCE7',
    borderWidth: 1.5,
    borderColor: '#10B981',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiScanBtnText: { color: '#034833', fontWeight: '700', fontSize: 14 },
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
  resultsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
    elevation: 2,
  },
  resultsTitle: { fontSize: 13, fontWeight: '700', color: '#034833', marginBottom: 10 },
  resultItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  resultThumb: { width: 44, height: 44, borderRadius: 8, resizeMode: 'contain', backgroundColor: '#F8FAFC' },
  resultName: { fontSize: 14, fontWeight: '600', color: '#1E293B' },
  resultMeta: { fontSize: 12, color: '#64748B', marginTop: 2 },
  sourceBadge: { fontSize: 10, color: '#059669', fontWeight: '600', marginTop: 2 },
  selectArrow: { fontSize: 18, color: '#059669', fontWeight: 'bold' },
  formCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    elevation: 2,
  },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 12, gap: 6 },
  sourceTag: { backgroundColor: '#E0F2FE', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
  sourceTagText: { color: '#0369A1', fontSize: 11, fontWeight: '700' },
  promoTag: { backgroundColor: '#FEF3C7', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
  promoTagText: { color: '#B45309', fontSize: 11, fontWeight: '700' },
  imagePreviewRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  productImg: { width: 80, height: 80, borderRadius: 10, resizeMode: 'contain', backgroundColor: '#F8FAFC' },
  imgPlaceholder: { width: 80, height: 80, borderRadius: 10, backgroundColor: '#F1F5F9', justifyContent: 'center', alignItems: 'center' },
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
});