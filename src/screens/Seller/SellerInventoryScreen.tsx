import React, { useState, useCallback, useRef } from 'react';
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
  StatusBar,
  Platform,
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BASE_URL, getAuthHeaders, resolveImageUrl } from '../../Utility/apiConfig';
import { RestrictedAccessView, RoleCheckingView, useRoleAccess } from '../../components/RoleGuard';

interface ProductItem {
  id: number;
  name: string;
  price: number;
  discountPrice: number;
  stockQuantity: number;
  imageUrl: string;
  unitSize: string;
  brandName?: string;
  categoryName?: string;
  sectionName?: string;
}

export default function SellerInventoryScreen() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { checking, authorized, authenticated, userRoles, primaryRole } = useRoleAccess(['Seller']);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [allowedSectionNames, setAllowedSectionNames] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const hasLoadedOnceRef = useRef(false);

  const fetchSellerProducts = useCallback(async (opts?: { silent?: boolean }) => {
    const showFullLoader = !opts?.silent && !hasLoadedOnceRef.current;
    if (showFullLoader) setIsLoading(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`${BASE_URL}/seller/inventory/my-products`, { headers });
      const data = await res.json();
      if (data && data.success && Array.isArray(data.data)) {
        setProducts(data.data);
        hasLoadedOnceRef.current = true;
        if (Array.isArray(data.allowedSections)) {
          setAllowedSectionNames(data.allowedSections.map((s: any) => s.name));
        }
      }
    } catch (e) {
      console.log('Error fetching products:', e);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (authorized) {
        fetchSellerProducts({ silent: hasLoadedOnceRef.current });
      }
    }, [authorized, fetchSellerProducts])
  );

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

  if (checking) {
    return <RoleCheckingView label="Verifying seller store access..." />;
  }

  if (!authorized) {
    return <RestrictedAccessView requiredRoles={['Seller']} authenticated={authenticated} userRoles={userRoles} primaryRole={primaryRole} />;
  }

  const topPad = Math.max(insets.top, Platform.OS === 'android' ? (StatusBar.currentHeight ?? 24) : 16) + 12;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" {...({ backgroundColor: '#034833' } as any)} />

      {/* Header */}
      <View style={[styles.header, { paddingTop: topPad }]}>
        <TouchableOpacity
          onPress={() => navigation.navigate('Profile')}
          style={styles.backBtn}
          hitSlop={{ top: 20, bottom: 20, left: 20, right: 20 }}
          activeOpacity={0.7}
        >
          <Text style={styles.backBtnText}>👤</Text>
        </TouchableOpacity>

        <Text style={styles.headerTitle}>Seller Hub ({products.length})</Text>

        <TouchableOpacity
          onPress={() => navigation.navigate('Wallet')}
          style={{ backgroundColor: '#FACC15', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 }}
          activeOpacity={0.8}
        >
          <Text style={{ color: '#034833', fontWeight: '800', fontSize: 12 }}>💰 Wallet</Text>
        </TouchableOpacity>
      </View>

      {/* Quick Action Banner */}
      <View style={styles.bannerContainer}>
        <TouchableOpacity
          style={styles.bigAddCard}
          onPress={() => navigation.navigate('SellerAddProduct')}
          activeOpacity={0.85}
        >
          <Text style={styles.bigAddIcon}>📷</Text>
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={styles.bigAddTitle}>Scan &amp; Add New Product</Text>
            <Text style={styles.bigAddSubtitle}>
              {allowedSectionNames.length > 0
                ? `Allowed Sections: ${allowedSectionNames.join(' • ')}`
                : 'Auto-fetch official HD photo for your allowed section'}
            </Text>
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
          placeholder="🔍 Filter store items by name or brand..."
          placeholderTextColor="#94A3B8"
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')} style={styles.clearBtn}>
            <Text style={{ color: '#94A3B8', fontWeight: 'bold' }}>✕</Text>
          </TouchableOpacity>
        )}
      </View>

      {isLoading ? (
        <ActivityIndicator size="large" color="#034833" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id.toString()}
          contentContainerStyle={[styles.list, { paddingBottom: 100 }]}
          refreshing={isRefreshing}
          onRefresh={() => {
            setIsRefreshing(true);
            fetchSellerProducts({ silent: true });
          }}
          ListEmptyComponent={
            <View style={{ alignItems: 'center', marginTop: 40 }}>
              <Text style={{ fontSize: 32 }}>📦</Text>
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
                    ₹{item.discountPrice || item.price} • {item.unitSize || '1 Unit'}
                  </Text>
                  <Text style={[styles.stockLabel, { color: inStock ? '#059669' : '#EF4444' }]}>
                    {inStock ? `✓ In Stock (${item.stockQuantity} pcs)` : 'Out of Stock'}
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

      {/* Bottom Floating Seller Action Bar */}
      <View
        style={[
          styles.bottomActionBar,
          { marginBottom: Math.max(insets.bottom, Platform.OS === 'ios' ? 24 : 22) + 10 },
        ]}
      >
        <TouchableOpacity
          onPress={() => navigation.navigate('SellerOrders')}
          style={styles.bottomOrdersBtn}
          activeOpacity={0.85}
        >
          <Text style={styles.bottomOrdersText}>📦 Orders</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => navigation.navigate('SellerAddProduct')}
          style={styles.bottomAddBtn}
          activeOpacity={0.85}
        >
          <Text style={styles.bottomAddText}>+ Add Product</Text>
        </TouchableOpacity>
      </View>
    </View>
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
  bottomActionBar: {
    flexDirection: 'row',
    gap: 12,
    marginHorizontal: 14,
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 6,
  },
  bottomOrdersBtn: {
    flex: 1,
    backgroundColor: '#059669',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomOrdersText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  bottomAddBtn: {
    flex: 1,
    backgroundColor: '#FACC15',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomAddText: { color: '#034833', fontWeight: '800', fontSize: 14 },
});
