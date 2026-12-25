import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Alert,
  StatusBar,
  Platform,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BASE_URL, getAuthHeaders } from '../../Utility/apiConfig';
import { RestrictedAccessView, RoleCheckingView, useRoleAccess } from '../../components/RoleGuard';
import { subscribeOrderRealtime } from '../../Utility/orderRealtimeClient';

interface SellerOrderItem {
  productId: number;
  name: string;
  quantity: number;
  unitPrice: number;
}

interface SellerOrder {
  id: number;
  orderNumber: string;
  orderDate: string;
  status: number;
  statusText: string;
  totalAmount: number;
  deliveryType: string;
  customerName: string;
  deliveryAddress: string;
  riderId?: string;
  riderName?: string;
  riderPhone?: string;
  items: SellerOrderItem[];
}

export default function SellerOrdersScreen() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { checking, authorized, authenticated, userRoles, primaryRole } = useRoleAccess(['Seller']);
  const [orders, setOrders] = useState<SellerOrder[]>([]);
  const [storeName, setStoreName] = useState('My Store');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const loadOrders = useCallback(async (isRefresh = false) => {
    if (!isRefresh) setLoading(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`${BASE_URL}/seller/orders`, { headers });
      const json = await res.json();
      if (json?.success) {
        setOrders(Array.isArray(json.data) ? json.data : []);
        if (json.storeName) setStoreName(json.storeName);
      }
    } catch (e) {
      console.log('Failed loading seller orders:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!authorized) return;
    loadOrders();
    return subscribeOrderRealtime(() => {
      loadOrders(true);
    });
  }, [authorized, loadOrders]);

  const handleMarkReady = async (orderId: number) => {
    setUpdatingId(orderId);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`${BASE_URL}/seller/orders/${orderId}/mark-ready`, {
        method: 'PUT',
        headers,
      });
      const json = await res.json();
      if (json?.success) {
        Alert.alert('Ready for Pickup', json.message);
        loadOrders(true);
      } else {
        Alert.alert('Notice', json?.message || 'Could not update order.');
      }
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Failed to mark ready.');
    } finally {
      setUpdatingId(null);
    }
  };

  if (checking) {
    return <RoleCheckingView label="Verifying seller orders access..." />;
  }

  if (!authorized) {
    return <RestrictedAccessView requiredRoles={['Seller']} authenticated={authenticated} userRoles={userRoles} primaryRole={primaryRole} />;
  }

  const topPad = Math.max(insets.top, Platform.OS === 'android' ? (StatusBar.currentHeight ?? 24) : 16) + 12;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" {...({ backgroundColor: '#034833' } as any)} />
      <View style={[styles.header, { paddingTop: topPad }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backText}>&lt;</Text>
        </TouchableOpacity>
        <Text style={styles.title}>{storeName} • Incoming Orders</Text>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#034833" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={orders}
          keyExtractor={(item) => item.id.toString()}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadOrders(true); }} />}
          contentContainerStyle={{ padding: 14, paddingBottom: 60 }}
          ListEmptyComponent={
            <View style={{ alignItems: 'center', marginTop: 50 }}>
              <Text style={{ fontSize: 16, fontWeight: '700', color: '#475569' }}>No store orders yet</Text>
              <Text style={{ fontSize: 13, color: '#94A3B8', marginTop: 4 }}>Customer orders for your store appear here.</Text>
            </View>
          }
          renderItem={({ item }) => {
            const canMarkReady = item.status === 0 || item.status === 7 || item.status === 8;
            return (
              <View style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.orderNum}>{item.orderNumber}</Text>
                  <View style={[styles.badge, { backgroundColor: item.status === 3 ? '#ECFDF5' : '#EFF6FF' }]}>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: item.status === 3 ? '#059669' : '#1D4ED8' }}>
                      {item.statusText}
                    </Text>
                  </View>
                </View>

                <Text style={styles.meta}>Customer: {item.customerName} • ₹{item.totalAmount.toFixed(2)} ({item.deliveryType})</Text>
                <Text style={styles.meta}>Drop: {item.deliveryAddress}</Text>
                {item.riderName ? (
                  <Text style={[styles.meta, { color: '#059669', fontWeight: '700' }]}>
                    🛵 Appointed Rider: {item.riderName} {item.riderPhone ? `(${item.riderPhone})` : ''}
                  </Text>
                ) : null}

                <View style={styles.itemsBox}>
                  {item.items.map((prod, idx) => (
                    <Text key={idx} style={styles.itemLine}>• {prod.name} × {prod.quantity}</Text>
                  ))}
                </View>

                {canMarkReady && (
                  <TouchableOpacity
                    style={styles.readyBtn}
                    onPress={() => handleMarkReady(item.id)}
                    disabled={updatingId === item.id}
                  >
                    {updatingId === item.id ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <Text style={styles.readyBtnText}>📦 Mark Bag Packed &amp; Ready for Rider</Text>
                    )}
                  </TouchableOpacity>
                )}
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#034833',
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 14,
  },
  backBtn: { padding: 8, marginRight: 8 },
  backText: { color: '#FFFFFF', fontSize: 20, fontWeight: 'bold' },
  title: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  orderNum: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  meta: { fontSize: 13, color: '#475569', marginTop: 2 },
  itemsBox: { backgroundColor: '#F8FAFC', borderRadius: 8, padding: 8, marginTop: 8 },
  itemLine: { fontSize: 12, color: '#334155', marginVertical: 1 },
  readyBtn: {
    marginTop: 10,
    backgroundColor: '#059669',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  readyBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
});
