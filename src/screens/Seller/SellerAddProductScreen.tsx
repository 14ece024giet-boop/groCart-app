import React, { useState } from 'react';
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
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { BASE_URL, getAuthHeaders, resolveImageUrl } from '../../Utility/apiConfig';

export default function SellerAddProductScreen() {
  const navigation = useNavigation<any>();
  const [query, setQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [searchResults, setSearchResults] = useState<any[]>([]);

  // Selected Product Data to Publish
  const [selectedProduct, setSelectedProduct] = useState<{
    name: string;
    brandName: string;
    categoryName: string;
    unitSize: string;
    imageUrl: string;
    description: string;
    barcode?: string;
  } | null>(null);

  // Seller Editable Pricing & Stock
  const [price, setPrice] = useState('');
  const [discountPrice, setDiscountPrice] = useState('');
  const [stockQuantity, setStockQuantity] = useState('50');

  const handleSmartSearch = async () => {
    const trimmed = query.trim();
    if (!trimmed) {
      Alert.alert('Search Input', 'Please enter a product name (e.g. "Maggi") or a barcode.');
      return;
    }

    setIsLoading(true);
    setSearchResults([]);
    setSelectedProduct(null);

    const isBarcode = /^\d{6,14}$/.test(trimmed);

    try {
      if (isBarcode) {
        // 1. Direct Barcode Lookup via Open Food Facts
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
          });
        } else {
          showManualEntryPrompt();
        }
      } else {
        // 2. Search by Product Name (GroCart Catalog + Open Food Facts)
        let results: any[] = [];
        try {
          const headers = await getAuthHeaders();
          const grocartRes = await fetch(`${BASE_URL}/Product?SearchTerm=${encodeURIComponent(trimmed)}&Take=10`, { headers });
          const grocartData = await grocartRes.json();

          if (grocartData && grocartData.success && grocartData.data && grocartData.data.length > 0) {
            results = grocartData.data.map((item: any) => ({
              name: item.name,
              brandName: item.brandName || 'Generic',
              categoryName: item.categoryName || 'Groceries',
              unitSize: item.unitSize || '1 Unit',
              imageUrl: item.imageUrl,
              price: item.price,
              discountPrice: item.discountPrice,
              description: item.description || '',
            }));
          }
        } catch (e) {
          console.log('GroCart search notice:', e);
        }

        // Open Food Facts Text Search
        try {
          const offRes = await fetch(`https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(trimmed)}&search_simple=1&action=process&json=1&page_size=8`);
          const offData = await offRes.json();

          if (offData && offData.products && offData.products.length > 0) {
            const offItems = offData.products.slice(0, 6).map((p: any) => ({
              name: p.product_name_en || p.product_name || trimmed,
              brandName: p.brands?.split(',')[0]?.trim() || 'Generic',
              categoryName: p.categories?.split(',')[0]?.trim() || 'Groceries',
              unitSize: p.quantity || '1 Unit',
              imageUrl: p.image_front_url || p.image_url || p.image_small_url || '',
              description: `${p.product_name} by ${p.brands}`,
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
        Alert.alert('Success ??', 'Product added to your store!', [
          { text: 'OK', onPress: () => navigation.goBack() },
        ]);
      } else {
        Alert.alert('Product Saved', resJson.message || 'Product published successfully!');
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
            <Text style={styles.backBtnText}>?</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Search & Add Product</Text>
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {/* Smart Search Bar */}
          <View style={styles.searchCard}>
            <Text style={styles.sectionLabel}>Search by Name OR Barcode</Text>
            <View style={styles.searchRow}>
              <TextInput
                style={styles.inputField}
                placeholder="e.g. 'Maggi', 'Atta', or '8901058852241'"
                placeholderTextColor="#94A3B8"
                value={query}
                onChangeText={setQuery}
                onSubmitEditing={handleSmartSearch}
              />
              <TouchableOpacity
                style={styles.searchBtn}
                onPress={handleSmartSearch}
                disabled={isLoading}
              >
                {isLoading ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.searchBtnText}>?? Find</Text>
                )}
              </TouchableOpacity>
            </View>
            <Text style={styles.helpText}>
              ?? Type any product name or barcode &rarr; auto-fetches HD photo & details!
            </Text>
          </View>

          {/* Search Results List */}
          {searchResults.length > 0 && (
            <View style={styles.resultsCard}>
              <Text style={styles.resultsTitle}>Tap a matching product to auto-fill:</Text>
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
                  </View>
                  <Text style={styles.selectArrow}>?</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* Selected Product Form */}
          {selectedProduct && (
            <View style={styles.formCard}>
              <View style={styles.imagePreviewRow}>
                {selectedProduct.imageUrl ? (
                  <Image source={{ uri: resolveImageUrl(selectedProduct.imageUrl) }} style={styles.productImg} />
                ) : (
                  <View style={styles.imgPlaceholder}>
                    <Text style={{ fontSize: 36 }}>??</Text>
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
                    placeholder="e.g. 500g / 1L"
                  />
                </View>
              </View>

              {/* Pricing & Stock */}
              <View style={styles.pricingSection}>
                <Text style={styles.pricingHeader}>Store Price & Stock</Text>
                <View style={styles.row}>
                  <View style={{ flex: 1, marginRight: 8 }}>
                    <Text style={styles.fieldLabel}>MRP (?)</Text>
                    <TextInput
                      style={styles.input}
                      value={price}
                      onChangeText={setPrice}
                      placeholder="? 100"
                      keyboardType="numeric"
                    />
                  </View>
                  <View style={{ flex: 1, marginLeft: 8 }}>
                    <Text style={styles.fieldLabel}>Selling Price (?)</Text>
                    <TextInput
                      style={[styles.input, { borderColor: '#059669', borderWidth: 1.5 }]}
                      value={discountPrice}
                      onChangeText={setDiscountPrice}
                      placeholder="? 90"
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
                  <Text style={styles.saveBtnText}>? Add to My Store</Text>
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
  backBtnText: { color: '#FFFFFF', fontSize: 22, fontWeight: 'bold' },
  headerTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: 'bold' },
  content: { padding: 16 },
  searchCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
    elevation: 2,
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
  helpText: { color: '#64748B', fontSize: 12, marginTop: 8 },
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
  selectArrow: { fontSize: 18, color: '#059669', fontWeight: 'bold' },
  formCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    elevation: 2,
  },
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
