import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  Switch,
  Image,
  StyleSheet,
  ActivityIndicator,
  TextInput,
  SafeAreaView,
  StatusBar,
  Platform,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { BASE_URL, getAuthHeaders, resolveImageUrl } from '../../Utility/apiConfig';

interface ProductItem {
  id: number;
  name: string;
  price: number;
  discountPrice: number;
  stockQuantity: number;
  imageUrl: string;
  unitSize: string;
  brandName?: string;
}

export default function SellerInventoryScreen() {
  const navigation = useNavigation<any>();
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetchSellerProducts();
  }, []);

  const fetchSellerProducts = async () => {
    setIsLoading(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`${BASE_URL}/Product?Take=200`, { headers });
      const data = await res.json();
      if (data && data.success && data.data) {
        setProducts(data.data);
      }
    } catch (e) {
      console.log('Error fetching products:', e);
    } finally {
      setIsLoading(false);
    }
  };

  const toggleStock = async (productId: number, currentStock: number) => {
    const newStock = currentStock > 0 ? 0 : 50;

    // Optimistic UI update
    setProducts((prev) =>
      prev.map((p) => (p.id === productId ? { ...p, stockQuantity: newStock } : p))
    );

    try {
      const headers = await getAuthHeaders();
      await fetch(`${BASE_URL}/seller/inventory/${productId}/toggle-stock?inStock=${newStock > 0}`, {
        method: 'PUT',
        headers,
      });
    } catch (err) {
      console.log('Failed to toggle stock on server:', err);
    }
  };

  // Filter by Name, Brand, or ID
  const filtered = products.filter((p) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      (p.name && p.name.toLowerCase().includes(q)) ||
      (p.brandName && p.brandName.toLowerCase().includes(q)) ||
      p.id.toString() === q
    );
  });

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#034833" />
      
      {/* Header with High Hit Area */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
          hitSlop={{ top: 20, bottom: 20, left: 20, right: 20 }}
          activeOpacity={0.7}
        >
          <Text style={styles.backBtnText}>?</Text>
        </TouchableOpacity>

        <Text style={styles.headerTitle}>Store Inventory ({products.length})</Text>

        <TouchableOpacity
          onPress={() => navigation.navigate('SellerAddProduct')}
          style={styles.addBtn}
          hitSlop={{ top: 20, bottom: 20, left: 20, right: 20 }}
          activeOpacity={0.7}
        >
          <Text style={styles.addBtnText}>+ Add Product</Text>
        </TouchableOpacity>
      </View>

      {/* Quick Action Banner */}
      <View style={styles.bannerContainer}>
        <TouchableOpacity
          style={styles.bigAddCard}
          onPress={() => navigation.navigate('SellerAddProduct')}
          activeOpacity={0.85}
        >
          <Text style={styles.bigAddIcon}>?</Text>
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={styles.bigAddTitle}>Scan & Add New Product</Text>
            <Text style={styles.bigAddSubtitle}>Auto-fetch official HD photo from 3M+ items</Text>
          </View>
          <View style={styles.bigAddArrow}>
            <Text style={{ color: '#034833', fontWeight: 'bold', fontSize: 16 }}>+</Text>
          </View>
        </TouchableOpacity>
      </View>

      {/* Search Bar */}
      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="?? Filter store items by name or brand..."
          placeholderTextColor="#94A3B8"
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')} style={styles.clearBtn}>
            <Text style={{ color: '#94A3B8', fontWeight: 'bold' }}>?</Text>
          </TouchableOpacity>
        )}
      </View>

      {isLoading ? (
        <ActivityIndicator size="large" color="#034833" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id.toString()}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={{ alignItems: 'center', marginTop: 40 }}>
              <Text style={{ fontSize: 32 }}>??</Text>
              <Text style={{ color: '#64748B', marginTop: 8 }}>No matching products found</Text>
            </View>
          }
          renderItem={({ item }) => {
            const inStock = item.stockQuantity > 0;
            return (
              <View style={[styles.itemCard, !inStock && styles.outOfStockCard]}>
                <Image
                  source={{ uri: resolveImageUrl(item.imageUrl) }}
                  style={[styles.itemImg, !inStock && { opacity: 0.5 }]}
                />
                <View style={styles.itemInfo}>
                  <Text style={[styles.itemName, !inStock && { color: '#94A3B8' }]} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={styles.itemPrice}>
                    ?{item.discountPrice || item.price} • {item.unitSize || '1 Unit'}
                  </Text>
                  <Text style={[styles.stockLabel, { color: inStock ? '#059669' : '#EF4444' }]}>
                    {inStock ? `? In Stock (${item.stockQuantity} pcs)` : '? Out of Stock'}
                  </Text>
                </View>

                {/* 1-Tap Toggle Switch */}
                <Switch
                  value={inStock}
                  onValueChange={() => toggleStock(item.id, item.stockQuantity)}
                  trackColor={{ false: '#CBD5E1', true: '#86EFAC' }}
                  thumbColor={inStock ? '#059669' : '#94A3B8'}
                />
              </View>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'android' ? 14 : 10,
    paddingBottom: 14,
    backgroundColor: '#034833',
    zIndex: 10,
  },
  backBtn: { padding: 8 },
  backBtnText: { color: '#FFFFFF', fontSize: 24, fontWeight: 'bold' },
  headerTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: 'bold' },
  addBtn: {
    backgroundColor: '#FACC15',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  addBtnText: { color: '#034833', fontWeight: 'bold', fontSize: 12 },
  bannerContainer: { paddingHorizontal: 14, paddingTop: 12, backgroundColor: '#FFFFFF' },
  bigAddCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    borderWidth: 1.5,
    borderColor: '#A7F3D0',
    borderRadius: 12,
    padding: 12,
  },
  bigAddIcon: { fontSize: 22 },
  bigAddTitle: { fontSize: 14, fontWeight: '700', color: '#065F46' },
  bigAddSubtitle: { fontSize: 11, color: '#047857', marginTop: 2 },
  bigAddArrow: {
    backgroundColor: '#FACC15',
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderColor: '#E2E8F0',
  },
  searchInput: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontSize: 14,
    color: '#0F172A',
  },
  clearBtn: { padding: 8 },
  list: { padding: 14 },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  outOfStockCard: { backgroundColor: '#F8FAFC', borderColor: '#F1F5F9', borderWidth: 1 },
  itemImg: { width: 50, height: 50, borderRadius: 8, resizeMode: 'contain', backgroundColor: '#F8FAFC' },
  itemInfo: { flex: 1, marginLeft: 12 },
  itemName: { fontSize: 14, fontWeight: '600', color: '#1E293B' },
  itemPrice: { fontSize: 12, color: '#64748B', marginTop: 2 },
  stockLabel: { fontSize: 11, fontWeight: '700', marginTop: 3 },
});
