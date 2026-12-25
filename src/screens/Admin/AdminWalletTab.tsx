import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import {
  AdminFinanceSummaryDto,
  AdminWalletRow,
  adminAdjustWalletApi,
  adminSettleRiderCodApi,
  getAdminFinanceSummaryApi,
  updateMasterProductCommissionAdminApi,
  updateProductCommissionAdminApi,
} from '../../Utility/walletApi';
import { BASE_URL, getAuthHeaders } from '../../Utility/apiConfig';
import axios from 'axios';

export default function AdminWalletTab() {
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<AdminFinanceSummaryDto | null>(null);
  const [search, setSearch] = useState('');

  // Adjust / Payout Modal-like inline box
  const [selectedUser, setSelectedUser] = useState<AdminWalletRow | null>(null);
  const [adjAmount, setAdjAmount] = useState('');
  const [adjDirection, setAdjDirection] = useState<'Credit' | 'Debit'>('Credit');
  const [adjNote, setAdjNote] = useState('');
  const [busy, setBusy] = useState(false);

  // Per-Product & Master-Catalog Commission editor
  const [commScope, setCommScope] = useState<'store' | 'master'>('store');
  const [prodQuery, setProdQuery] = useState('');
  const [products, setProducts] = useState<any[]>([]);
  const [loadingProds, setLoadingProds] = useState(false);
  const [commValues, setCommValues] = useState<Record<string, string>>({});
  const mountedRef = useRef(false);

  const loadCommissionItems = useCallback(async (scope: 'store' | 'master', queryText: string) => {
    setLoadingProds(true);
    try {
      const q = queryText.trim();
      if (scope === 'master') {
        const headers = await getAuthHeaders();
        const url = q
          ? `${BASE_URL}/ProductMaster/search?query=${encodeURIComponent(q)}&limit=30`
          : `${BASE_URL}/ProductMaster/all?page=1&pageSize=30`;
        const res = await axios.get(url, { headers });
        setProducts(Array.isArray(res.data?.data) ? res.data.data : []);
      } else {
        const url = q
          ? `${BASE_URL}/Product?SearchTerm=${encodeURIComponent(q)}&Take=30`
          : `${BASE_URL}/Product?Take=30`;
        const res = await axios.get(url);
        setProducts(Array.isArray(res.data?.data) ? res.data.data : []);
      }
    } catch (e: any) {
      Alert.alert('Search Error', e?.response?.data?.message || e?.message || 'Could not load products.');
    } finally {
      setLoadingProds(false);
    }
  }, []);

  const loadFinance = async () => {
    setLoading(true);
    try {
      const finRes = await getAdminFinanceSummaryApi();
      if (finRes?.success && finRes.data) setSummary(finRes.data);
      await loadCommissionItems(commScope, prodQuery);
    } catch (e: any) {
      Alert.alert('Load Error', e?.message || 'Could not load finance data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFinance();
  }, []);

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    setProducts([]);
    const delay = prodQuery.trim() ? 250 : 0;
    const timer = setTimeout(() => {
      loadCommissionItems(commScope, prodQuery);
    }, delay);
    return () => clearTimeout(timer);
  }, [commScope, prodQuery, loadCommissionItems]);

  const handleAdjust = async () => {
    if (!selectedUser) return;
    const amt = Number(adjAmount);
    if (!amt || amt <= 0) {
      Alert.alert('Invalid Amount', 'Enter an amount greater than 0.');
      return;
    }
    setBusy(true);
    try {
      const res = await adminAdjustWalletApi({
        userId: selectedUser.userId,
        amount: amt,
        direction: adjDirection,
        note: adjNote.trim() || `${adjDirection} by Admin`,
      });
      if (res?.success) {
        Alert.alert('Updated', res.message);
        setSelectedUser(null);
        setAdjAmount('');
        setAdjNote('');
        loadFinance();
      }
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.message || 'Failed updating wallet.');
    } finally {
      setBusy(false);
    }
  };

  const handleSettleCod = async (row: AdminWalletRow) => {
    setBusy(true);
    try {
      const res = await adminSettleRiderCodApi({
        riderUserId: row.userId,
        amount: 0, // 0 = settle full COD Cash-in-Hand
        note: `Full COD settlement cleared by Admin`,
      });
      if (res?.success) {
        Alert.alert('COD Settled', res.message);
        loadFinance();
      }
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.message || 'Could not clear COD cash.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCommission = async (itemId: number, overrideVal?: number | null) => {
    const key = `${commScope}:${itemId}`;
    const raw = (commValues[key] ?? '').trim();
    const val = overrideVal !== undefined ? overrideVal : raw === '' ? null : Number(raw);
    if (val !== null && (isNaN(val) || val < 0 || val > 100)) {
      Alert.alert('Invalid Commission', 'Enter 0–100% or leave blank for fallback default.');
      return;
    }
    try {
      const res =
        commScope === 'master'
          ? await updateMasterProductCommissionAdminApi(itemId, val)
          : await updateProductCommissionAdminApi(itemId, val);
      if (res?.success) {
        setProducts((prev) =>
          prev.map((p) => (p.id === itemId ? { ...p, commissionPercent: val } : p))
        );
        setCommValues((prev) => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
        Alert.alert('Commission Saved', res.message);
      }
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.message || 'Failed saving commission.');
    }
  };

  if (loading) {
    return <ActivityIndicator size="large" color="#059669" style={{ marginTop: 40 }} />;
  }

  const wallets = (summary?.wallets || []).filter((w) => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (
      (w.name && w.name.toLowerCase().includes(q)) ||
      (w.phoneNumber && w.phoneNumber.includes(q)) ||
      (w.storeName && w.storeName.toLowerCase().includes(q))
    );
  });

  const globalDefaultPct = summary?.defaultProductCommissionPercent ?? 5;

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.container}>
      {/* Summary Metrics */}
      <View style={styles.metricsRow}>
        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>Wallet Balances</Text>
          <Text style={styles.metricVal}>₹{(summary?.totalWalletLiability ?? 0).toFixed(0)}</Text>
        </View>
        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>Rider COD Held</Text>
          <Text style={[styles.metricVal, { color: '#D97706' }]}>
            ₹{(summary?.totalRiderCodHeld ?? 0).toFixed(0)}
          </Text>
        </View>
        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>Commission</Text>
          <Text style={[styles.metricVal, { color: '#059669' }]}>
            ₹{(summary?.totalPlatformCommission ?? 0).toFixed(0)}
          </Text>
        </View>
      </View>

      {/* Wallets & Settlements */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>User, Seller &amp; Rider Wallets</Text>
        <Text style={styles.subTitle}>
          Default Commission: {summary?.defaultProductCommissionPercent ?? 5}% • Max Rider COD Limit:{' '}
          {(summary?.maxRiderCodLimit ?? 0) > 0 ? `₹${summary?.maxRiderCodLimit}` : 'Unlimited'} (edit in Zones/Fees tab)
        </Text>

        <TextInput
          style={styles.searchInput}
          placeholder="Search user/store/phone..."
          placeholderTextColor="#94A3B8"
          value={search}
          onChangeText={setSearch}
        />

        {wallets.map((w) => (
          <View key={w.userId} style={styles.rowCard}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>
                  {w.name} {w.phoneNumber ? `(${w.phoneNumber})` : ''}
                </Text>
                <Text style={styles.rowSub}>
                  {w.roles?.join(', ') || 'Customer'} {w.storeName ? `• 🏪 ${w.storeName}` : ''}
                </Text>
                <Text style={styles.rowBal}>
                  Wallet: ₹{w.balance.toFixed(2)}
                  {w.codCashInHand > 0 ? `  |  COD Held: ₹${w.codCashInHand.toFixed(2)}` : ''}
                  {w.isOverCodLimit ? ' 🚫 LIMIT REACHED' : ''}
                </Text>
              </View>

              <View style={{ gap: 6 }}>
                <TouchableOpacity
                  style={styles.actionPill}
                  onPress={() => setSelectedUser(selectedUser?.userId === w.userId ? null : w)}
                >
                  <Text style={styles.actionPillText}>Credit / Payout</Text>
                </TouchableOpacity>
                {w.codCashInHand > 0 && (
                  <TouchableOpacity
                    style={[styles.actionPill, { backgroundColor: '#FEF3C7', borderColor: '#FDE68A' }]}
                    onPress={() => handleSettleCod(w)}
                    disabled={busy}
                  >
                    <Text style={[styles.actionPillText, { color: '#B45309' }]}>Clear COD Cash</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {selectedUser?.userId === w.userId && (
              <View style={styles.editBox}>
                <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
                  {(['Credit', 'Debit'] as const).map((dir) => (
                    <TouchableOpacity
                      key={dir}
                      onPress={() => setAdjDirection(dir)}
                      style={[styles.dirChip, adjDirection === dir && styles.dirChipActive]}
                    >
                      <Text style={[styles.dirText, adjDirection === dir && styles.dirTextActive]}>
                        {dir === 'Credit' ? '+ Credit Wallet' : '- Debit / Mark Payout'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <TextInput
                  style={styles.input}
                  placeholder="Amount (₹)"
                  keyboardType="numeric"
                  value={adjAmount}
                  onChangeText={setAdjAmount}
                  placeholderTextColor="#94A3B8"
                />
                <TextInput
                  style={styles.input}
                  placeholder="Reason / Reference Note"
                  value={adjNote}
                  onChangeText={setAdjNote}
                  placeholderTextColor="#94A3B8"
                />
                <TouchableOpacity style={styles.saveBtn} onPress={handleAdjust} disabled={busy}>
                  <Text style={styles.saveBtnText}>Confirm {adjDirection}</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        ))}
      </View>

      {/* Per-Product & Master-Catalog Commission Configuration */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Product &amp; Master Commission Override (%)</Text>
        <Text style={styles.subTitle}>
          Order of priority: Store Product % → Master Catalog % → Global Default ({globalDefaultPct}%). Leave blank or Reset to inherit fallback.
        </Text>

        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
          <TouchableOpacity
            style={[styles.dirChip, commScope === 'store' && styles.dirChipActive]}
            onPress={() => setCommScope('store')}
          >
            <Text style={[styles.dirText, commScope === 'store' && styles.dirTextActive]}>
              🏪 Store Products
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.dirChip, commScope === 'master' && styles.dirChipActive]}
            onPress={() => setCommScope('master')}
          >
            <Text style={[styles.dirText, commScope === 'master' && styles.dirTextActive]}>
              📦 Master Catalog
            </Text>
          </TouchableOpacity>
        </View>

        <TextInput
          style={styles.searchInput}
          placeholder={
            commScope === 'master'
              ? 'Search master catalog by name or barcode...'
              : 'Search store products by name, category, or brand...'
          }
          placeholderTextColor="#94A3B8"
          value={prodQuery}
          onChangeText={setProdQuery}
        />

        {loadingProds ? (
          <ActivityIndicator size="small" color="#059669" style={{ marginVertical: 14 }} />
        ) : products.length === 0 ? (
          <Text style={styles.subTitle}>No matching products found.</Text>
        ) : (
          products.map((p) => {
            const key = `${commScope}:${p.id}`;
            const fallbackLabel =
              commScope === 'store' && p.masterProductCommissionPercent != null
                ? `M:${p.masterProductCommissionPercent}%`
                : `${globalDefaultPct}%`;
            const subLine =
              commScope === 'master'
                ? `MRP ₹${p.suggestedMrp ?? '-'} • ${p.categoryName || 'General'} • ${p.totalSellersSelling ?? 0} seller(s)`
                : `₹${p.discountPrice || p.price} • ${p.categoryName || 'General'}${p.sellerName ? ` • 🏪 ${p.sellerName}` : ''}`;

            return (
              <View key={key} style={styles.prodRow}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={styles.rowTitle} numberOfLines={1}>{p.name}</Text>
                  <Text style={styles.rowSub} numberOfLines={1}>{subLine}</Text>
                </View>
                <TextInput
                  style={styles.commInput}
                  placeholder={fallbackLabel}
                  keyboardType="numeric"
                  value={commValues[key] ?? (p.commissionPercent != null ? String(p.commissionPercent) : '')}
                  onChangeText={(txt) => setCommValues((prev) => ({ ...prev, [key]: txt }))}
                  placeholderTextColor="#94A3B8"
                />
                <TouchableOpacity style={styles.saveSmallBtn} onPress={() => handleSaveCommission(p.id)}>
                  <Text style={styles.saveSmallText}>Set</Text>
                </TouchableOpacity>
                {p.commissionPercent != null && (
                  <TouchableOpacity
                    style={[styles.saveSmallBtn, { backgroundColor: '#E2E8F0', marginLeft: 4 }]}
                    onPress={() => handleSaveCommission(p.id, null)}
                  >
                    <Text style={[styles.saveSmallText, { color: '#334155' }]}>Reset</Text>
                  </TouchableOpacity>
                )}
              </View>
            );
          })
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 12, paddingBottom: 32 },
  metricsRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  metricCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  metricLabel: { fontSize: 10, fontWeight: '700', color: '#64748B' },
  metricVal: { fontSize: 16, fontWeight: '900', color: '#0F172A', marginTop: 2 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A', marginBottom: 4 },
  subTitle: { fontSize: 11, color: '#64748B', marginBottom: 10 },
  searchInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12,
    color: '#0F172A',
    marginBottom: 8,
  },
  rowCard: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  rowTitle: { fontSize: 13, fontWeight: '700', color: '#1E293B' },
  rowSub: { fontSize: 11, color: '#64748B', marginTop: 2 },
  rowBal: { fontSize: 12, fontWeight: '800', color: '#059669', marginTop: 4 },
  actionPill: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    alignItems: 'center',
  },
  actionPillText: { fontSize: 11, fontWeight: '700', color: '#059669' },
  editBox: {
    marginTop: 8,
    backgroundColor: '#F8FAFC',
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  dirChip: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
  },
  dirChipActive: { backgroundColor: '#059669', borderColor: '#059669' },
  dirText: { fontSize: 11, fontWeight: '700', color: '#334155' },
  dirTextActive: { color: '#FFFFFF' },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12,
    color: '#0F172A',
    marginBottom: 8,
  },
  saveBtn: { backgroundColor: '#034833', borderRadius: 8, paddingVertical: 10, alignItems: 'center' },
  saveBtnText: { color: '#FACC15', fontWeight: '800', fontSize: 12 },
  prodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  commInput: {
    width: 64,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 12,
    textAlign: 'center',
    color: '#0F172A',
    marginRight: 6,
  },
  saveSmallBtn: { backgroundColor: '#059669', borderRadius: 6, paddingHorizontal: 12, paddingVertical: 7 },
  saveSmallText: { color: '#FFFFFF', fontWeight: '800', fontSize: 11 },
});
