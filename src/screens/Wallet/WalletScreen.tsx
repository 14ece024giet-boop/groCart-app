import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  SafeAreaView,
  RefreshControl,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { MyWalletDto, WalletTransactionDto, getMyWalletApi } from '../../Utility/walletApi';
import { RestrictedAccessView, RoleCheckingView, useRoleAccess } from '../../components/RoleGuard';

export default function WalletScreen() {
  const navigation = useNavigation<any>();
  const { checking, authorized, authenticated, userRoles, primaryRole } = useRoleAccess(['Customer', 'Seller', 'Rider']);
  const [wallet, setWallet] = useState<MyWalletDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadWallet = useCallback(async (isRefresh = false) => {
    if (!isRefresh) setLoading(true);
    try {
      const res = await getMyWalletApi();
      if (res?.success && res.data) {
        setWallet(res.data);
      }
    } catch (e) {
      console.log('Wallet load error:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (authorized) loadWallet();
    }, [authorized, loadWallet])
  );

  useEffect(() => {
    if (authorized) loadWallet();
  }, [authorized, loadWallet]);

  if (checking) {
    return <RoleCheckingView label="Loading your wallet..." />;
  }

  if (!authorized) {
    return <RestrictedAccessView requiredRoles={['Customer', 'Seller', 'Rider']} authenticated={authenticated} userRoles={userRoles} primaryRole={primaryRole} />;
  }

  const headerTitle =
    primaryRole === 'Seller'
      ? '🏪 Store Payout Wallet'
      : primaryRole === 'Rider'
        ? '🛵 Rider Earnings & COD Ledger'
        : '💰 My GroCart Wallet';

  const balanceLabel =
    primaryRole === 'Seller'
      ? 'Available Payout Balance (After Product Commission)'
      : primaryRole === 'Rider'
        ? 'Total Rider Payout Earnings'
        : 'Available Wallet Balance';

  const renderTxn = ({ item }: { item: WalletTransactionDto }) => {
    const isCredit = item.direction === 'Credit';
    const isInfo = item.direction === 'Info';
    const amtColor = isInfo ? '#D97706' : isCredit ? '#059669' : '#DC2626';
    const prefix = isInfo ? '' : isCredit ? '+' : '-';

    return (
      <View style={styles.txnCard}>
        <View style={{ flex: 1 }}>
          <Text style={styles.txnCategory}>{item.category}</Text>
          {item.note ? <Text style={styles.txnNote}>{item.note}</Text> : null}
          <Text style={styles.txnDate}>{new Date(item.createdAt).toLocaleString()}</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={[styles.txnAmount, { color: amtColor }]}>
            {prefix}₹{item.amount.toFixed(2)}
          </Text>
          <Text style={styles.txnAfter}>Bal ₹{item.balanceAfter.toFixed(2)}</Text>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{headerTitle}</Text>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#034833" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={wallet?.transactions || []}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderTxn}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadWallet(true);
              }}
            />
          }
          contentContainerStyle={{ padding: 14, paddingBottom: 40 }}
          ListHeaderComponent={
            <View>
              <View style={styles.balanceCard}>
                <Text style={styles.balanceLabel}>{balanceLabel}</Text>
                <Text style={styles.balanceValue}>₹{(wallet?.balance ?? 0).toFixed(2)}</Text>
                {primaryRole === 'Customer' && (
                  <Text style={styles.balanceHint}>
                    Use full wallet balance at Checkout (or pay full Cash/UPI on Delivery).
                  </Text>
                )}
                {primaryRole === 'Seller' && (
                  <Text style={styles.balanceHint}>
                    Default product commission: {wallet?.defaultProductCommissionPercent ?? 5}% (subject to per-product override).
                  </Text>
                )}
              </View>

              {primaryRole === 'Rider' && (
                <View
                  style={[
                    styles.codCard,
                    wallet?.isOverCodLimit && { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
                  ]}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={styles.codTitle}>💵 COD Cash-in-Hand (To Deposit)</Text>
                    <Text
                      style={[
                        styles.codVal,
                        { color: wallet?.isOverCodLimit ? '#DC2626' : '#0F172A' },
                      ]}
                    >
                      ₹{(wallet?.codCashInHand ?? 0).toFixed(2)}
                    </Text>
                  </View>
                  <Text style={styles.codSub}>
                    Max Configurable COD Limit:{' '}
                    {wallet && wallet.maxRiderCodLimit > 0
                      ? `₹${wallet.maxRiderCodLimit.toFixed(0)}`
                      : 'Unlimited'}
                  </Text>
                  {wallet?.isOverCodLimit && (
                    <Text style={styles.codWarning}>
                      🚫 Limit reached! Settle collected COD cash with Admin before claiming new pickups.
                    </Text>
                  )}
                </View>
              )}

              <Text style={styles.sectionTitle}>Passbook Transactions</Text>
            </View>
          }
          ListEmptyComponent={
            <View style={{ alignItems: 'center', marginTop: 32 }}>
              <Text style={{ color: '#64748B', fontSize: 13 }}>No wallet transactions yet.</Text>
            </View>
          }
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
    paddingVertical: 14,
  },
  backBtn: { padding: 6, marginRight: 10 },
  backText: { color: '#FFFFFF', fontSize: 22, fontWeight: '800' },
  headerTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  balanceCard: {
    backgroundColor: '#034833',
    borderRadius: 16,
    padding: 18,
    marginBottom: 12,
  },
  balanceLabel: { color: '#A7F3D0', fontSize: 12, fontWeight: '700' },
  balanceValue: { color: '#FACC15', fontSize: 32, fontWeight: '900', marginTop: 4 },
  balanceHint: { color: '#E2E8F0', fontSize: 11, marginTop: 8, lineHeight: 16 },
  codCard: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginBottom: 14,
  },
  codTitle: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
  codVal: { fontSize: 18, fontWeight: '900' },
  codSub: { fontSize: 12, color: '#64748B', marginTop: 4 },
  codWarning: { fontSize: 12, color: '#B91C1C', fontWeight: '800', marginTop: 6 },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A', marginBottom: 8 },
  txnCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  txnCategory: { fontSize: 13, fontWeight: '800', color: '#1E293B' },
  txnNote: { fontSize: 11, color: '#475569', marginTop: 2 },
  txnDate: { fontSize: 10, color: '#94A3B8', marginTop: 3 },
  txnAmount: { fontSize: 15, fontWeight: '900' },
  txnAfter: { fontSize: 10, color: '#64748B', marginTop: 2 },
});
