import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  SafeAreaView,
  RefreshControl,
  Alert,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import {
  AvailablePickupOrder,
  RiderDeliveryOrder,
  acceptDeliveryOrderApi,
  confirmPickupApi,
  getAvailablePickupsApi,
  getMyDeliveriesApi,
} from '../../Utility/DeliveryPointsApi';
import { RestrictedAccessView, RoleCheckingView, useRoleAccess } from '../../components/RoleGuard';
import { subscribeOrderRealtime } from '../../Utility/orderRealtimeClient';
import { getMyWalletApi } from '../../Utility/walletApi';

export default function RiderDashboardScreen() {
  const navigation = useNavigation<any>();
  const { checking, authorized, authenticated, userRoles, primaryRole } = useRoleAccess(['Rider']);
  const [tab, setTab] = useState<'pool' | 'mine'>('pool');
  const [poolOrders, setPoolOrders] = useState<AvailablePickupOrder[]>([]);
  const [myOrders, setMyOrders] = useState<RiderDeliveryOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<number | null>(null);
  const [riderWallet, setRiderWallet] = useState<{ balance: number; codCashInHand: number; maxRiderCodLimit: number; isOverCodLimit: boolean } | null>(null);

  const loadData = useCallback(async (isRefresh = false) => {
    if (!isRefresh) setLoading(true);
    try {
      const [poolRes, mineRes, walletRes] = await Promise.all([
        getAvailablePickupsApi(),
        getMyDeliveriesApi(),
        getMyWalletApi().catch(() => null),
      ]);
      if (poolRes?.success && Array.isArray(poolRes.data)) setPoolOrders(poolRes.data);
      if (mineRes?.success && Array.isArray(mineRes.data)) setMyOrders(mineRes.data);
      if (walletRes?.success && walletRes.data) setRiderWallet(walletRes.data);
    } catch (e) {
      console.log('Rider load error:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!authorized) return;
      loadData();
      return subscribeOrderRealtime(() => {
        loadData(true);
      });
    }, [authorized, loadData])
  );

  const handleAcceptOrder = async (orderId: number) => {
    setBusyOrderId(orderId);
    try {
      const res = await acceptDeliveryOrderApi(orderId);
      if (res?.success) {
        Alert.alert('Order Appointed', res.message || 'You are now appointed to this OrderId.');
        setTab('mine');
        loadData(true);
      } else {
        Alert.alert('Unavailable', res?.message || 'Order already claimed.');
      }
    } catch (err: any) {
      Alert.alert('Unavailable', err?.response?.data?.message || 'Already claimed by another rider.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handlePickup = async (orderId: number) => {
    setBusyOrderId(orderId);
    try {
      const res = await confirmPickupApi(orderId);
      if (res?.success) {
        Alert.alert('Picked Up', 'Status is now Out for Delivery!');
        loadData(true);
      } else {
        Alert.alert('Notice', res?.message || 'Could not confirm pickup.');
      }
    } catch (err: any) {
      Alert.alert('Error', err?.response?.data?.message || 'Pickup failed.');
    } finally {
      setBusyOrderId(null);
    }
  };

  if (checking) {
    return <RoleCheckingView label="Verifying rider dispatch access..." />;
  }

  if (!authorized) {
    return <RestrictedAccessView requiredRoles={['Rider']} authenticated={authenticated} userRoles={userRoles} primaryRole={primaryRole} />;
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.navigate('Profile')} style={styles.backBtn}>
          <Text style={styles.backText}>👤</Text>
        </TouchableOpacity>
        <Text style={[styles.title, { flex: 1 }]}>🛵 Rider Dispatch Hub</Text>
        <TouchableOpacity
          onPress={() => navigation.navigate('Wallet')}
          style={{ backgroundColor: '#FACC15', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 }}
        >
          <Text style={{ color: '#034833', fontWeight: '800', fontSize: 12 }}>💰 Wallet</Text>
        </TouchableOpacity>
      </View>

      {riderWallet && (
        <TouchableOpacity
          onPress={() => navigation.navigate('Wallet')}
          style={{
            backgroundColor: riderWallet.isOverCodLimit ? '#FEF2F2' : '#ECFDF5',
            paddingHorizontal: 14,
            paddingVertical: 8,
            borderBottomWidth: 1,
            borderBottomColor: riderWallet.isOverCodLimit ? '#FECACA' : '#A7F3D0',
          }}
        >
          <Text style={{ fontSize: 12, fontWeight: '800', color: riderWallet.isOverCodLimit ? '#B91C1C' : '#065F46' }}>
            {riderWallet.isOverCodLimit
              ? `🚫 COD Limit Reached (₹${riderWallet.codCashInHand.toFixed(0)} / ₹${riderWallet.maxRiderCodLimit.toFixed(0)}) — Settle with Admin before new pickups`
              : `Earnings ₹${riderWallet.balance.toFixed(0)} • COD Cash Held ₹${riderWallet.codCashInHand.toFixed(0)}${riderWallet.maxRiderCodLimit > 0 ? ` / ₹${riderWallet.maxRiderCodLimit.toFixed(0)} limit` : ''}`}
          </Text>
        </TouchableOpacity>
      )}

      <View style={styles.tabRow}>
        <TouchableOpacity
          style={[styles.tabBtn, tab === 'pool' && styles.tabBtnActive]}
          onPress={() => setTab('pool')}
        >
          <Text style={[styles.tabText, tab === 'pool' && styles.tabTextActive]}>
            Available Pickups ({poolOrders.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, tab === 'mine' && styles.tabBtnActive]}
          onPress={() => setTab('mine')}
        >
          <Text style={[styles.tabText, tab === 'mine' && styles.tabTextActive]}>
            My Deliveries ({myOrders.length})
          </Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#034833" style={{ marginTop: 40 }} />
      ) : tab === 'pool' ? (
        <FlatList
          data={poolOrders}
          keyExtractor={(i) => i.orderId.toString()}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadData(true); }} />}
          contentContainerStyle={{ padding: 14, paddingBottom: 60 }}
          ListEmptyComponent={
            <View style={{ alignItems: 'center', marginTop: 50 }}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: '#475569' }}>No unclaimed StoreReady pickups right now</Text>
              <Text style={{ fontSize: 12, color: '#94A3B8', marginTop: 4 }}>Pull down to refresh when stores finish packing.</Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.orderNum}>{item.orderNumber} • {item.sectionName}</Text>
                <Text style={styles.payout}>Payout ₹{item.riderPayout.toFixed(0)}</Text>
              </View>
              <Text style={styles.meta}>Pickup Store: {item.storeName} ({item.storeAddress})</Text>
              <Text style={styles.meta}>Drop Point: {item.dropPoint} {item.roomNumber ? `• Room ${item.roomNumber}` : ''}</Text>
              <Text style={styles.meta}>
                Items: {item.itemCount} • {item.deliveryType === 'COD' ? `Collect COD ₹${item.amountToCollect.toFixed(2)}` : 'Prepaid'}
              </Text>

              <TouchableOpacity
                style={styles.acceptBtn}
                onPress={() => handleAcceptOrder(item.orderId)}
                disabled={busyOrderId === item.orderId}
              >
                {busyOrderId === item.orderId ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.btnText}>Accept Order (Appoint Me)</Text>
                )}
              </TouchableOpacity>
            </View>
          )}
        />
      ) : (
        <FlatList
          data={myOrders}
          keyExtractor={(i) => i.orderId.toString()}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadData(true); }} />}
          contentContainerStyle={{ padding: 14, paddingBottom: 60 }}
          ListEmptyComponent={
            <View style={{ alignItems: 'center', marginTop: 50 }}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: '#475569' }}>No appointed deliveries yet</Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.orderNum}>{item.orderNumber} • {item.sectionName}</Text>
                <Text style={{ fontSize: 12, fontWeight: '800', color: item.status === 3 ? '#059669' : '#2563EB' }}>
                  {item.statusText}
                </Text>
              </View>
              <Text style={styles.meta}>Store: {item.storeName}</Text>
              <Text style={styles.meta}>Customer: {item.customerName} ({item.customerPhone || 'N/A'})</Text>
              <Text style={styles.meta}>Drop: {item.dropPoint} {item.roomNumber ? `• Room ${item.roomNumber}` : ''}</Text>
              <Text style={styles.meta}>
                Collect: ₹{item.amountToCollect.toFixed(2)} • Rider Payout: ₹{item.riderPayout.toFixed(0)}
              </Text>

              {item.status === 1 && (
                <View style={{ marginTop: 10 }}>
                  <TouchableOpacity
                    style={[styles.acceptBtn, { marginTop: 0, backgroundColor: '#2563EB' }]}
                    onPress={() => handlePickup(item.orderId)}
                    disabled={busyOrderId === item.orderId}
                  >
                    {busyOrderId === item.orderId ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <Text style={styles.btnText}>📦 Confirm Pickup (Mark On The Way)</Text>
                    )}
                  </TouchableOpacity>
                </View>
              )}

              {item.status === 2 && (
                <View style={{ marginTop: 10 }}>
                  <TouchableOpacity
                    style={[styles.acceptBtn, { marginTop: 0 }]}
                    onPress={() => navigation.navigate('DeliveryOrderDetails', { orderId: item.orderId })}
                  >
                    <Text style={styles.btnText}>🛵 Deliver + Verify PIN</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}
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
    backgroundColor: '#034833',
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 14,
  },
  backBtn: { padding: 8, marginRight: 8 },
  backText: { color: '#FFFFFF', fontSize: 20, fontWeight: 'bold' },
  title: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  tabRow: { flexDirection: 'row', backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  tabBtn: { flex: 1, paddingVertical: 12, alignItems: 'center' },
  tabBtnActive: { borderBottomWidth: 3, borderBottomColor: '#034833' },
  tabText: { fontSize: 13, fontWeight: '600', color: '#64748B' },
  tabTextActive: { color: '#034833', fontWeight: '800' },
  card: { backgroundColor: '#FFFFFF', borderRadius: 12, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: '#E2E8F0' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  orderNum: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  payout: { fontSize: 13, fontWeight: '800', color: '#059669' },
  meta: { fontSize: 13, color: '#475569', marginTop: 2 },
  acceptBtn: { marginTop: 10, backgroundColor: '#059669', paddingVertical: 10, borderRadius: 8, alignItems: 'center' },
  btnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
});
