import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  Switch,
} from 'react-native';
import axios from 'axios';
import { BASE_URL } from '../../Utility/apiConfig';
import {
  FlashSaleAdminCampaignDto,
  addFlashSaleProductAdminApi,
  createFlashSaleAdminApi,
  deleteFlashSaleAdminApi,
  getAllFlashSalesAdminApi,
  removeFlashSaleProductAdminApi,
  toggleFlashSaleAdminApi,
  updateFlashSaleAdminApi,
} from '../../Utility/bannerApi';

const FESTIVAL_PRESETS = [
  { label: '🪔 Diwali Offer', title: 'Diwali Offer', badgeText: '🪔 DIWALI OFFER' },
  { label: '🎉 New Year Offer', title: 'New Year Offer', badgeText: '🎉 NEW YEAR SALE' },
  { label: '🌈 Holi Dhamaka', title: 'Holi Dhamaka', badgeText: '🌈 HOLI SPECIAL' },
  { label: '🔥 Weekend Deals', title: 'Weekend Mega Deals', badgeText: '🔥 WEEKEND DEAL' },
  { label: '⚡ Flash Sale', title: 'Super Saver Deals', badgeText: '⚡ FLASH SALE' },
];

const DURATION_PRESETS = [
  { label: '4h', hours: 4 },
  { label: '12h', hours: 12 },
  { label: '24h', hours: 24 },
  { label: '3 Days', hours: 72 },
  { label: '7 Days', hours: 168 },
];

export default function AdminFlashSaleTab() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [campaigns, setCampaigns] = useState<FlashSaleAdminCampaignDto[]>([]);

  // Create / Edit Form State
  const [editingId, setEditingId] = useState<number | null>(null);
  const [title, setTitle] = useState('Diwali Offer');
  const [badgeText, setBadgeText] = useState('🪔 DIWALI OFFER');
  const [durationHours, setDurationHours] = useState('24');
  const [minDiscountPercent, setMinDiscountPercent] = useState('15');
  const [maxItems, setMaxItems] = useState('10');
  const [claimedPercentage, setClaimedPercentage] = useState('75');
  const [isActive, setIsActive] = useState(true);

  // Pin Products Drawer State
  const [expandedCampaignId, setExpandedCampaignId] = useState<number | null>(null);
  const [prodQuery, setProdQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searchingProds, setSearchingProds] = useState(false);
  const [pinDrafts, setPinDrafts] = useState<Record<number, { dealPrice: string; qty: string; maxUser: string }>>({});

  const loadCampaigns = async () => {
    setLoading(true);
    try {
      const res = await getAllFlashSalesAdminApi();
      if (res?.success && Array.isArray(res.data)) {
        setCampaigns(res.data);
      }
    } catch (e: any) {
      Alert.alert('Load Error', e?.response?.data?.message || 'Could not load offers.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCampaigns();
  }, []);

  useEffect(() => {
    if (expandedCampaignId == null) return;
    const timer = setTimeout(async () => {
      setSearchingProds(true);
      try {
        const q = prodQuery.trim();
        const url = q
          ? `${BASE_URL}/Product?SearchTerm=${encodeURIComponent(q)}&Take=20`
          : `${BASE_URL}/Product?Take=15`;
        const res = await axios.get(url);
        setSearchResults(Array.isArray(res.data?.data) ? res.data.data : []);
      } catch {
        setSearchResults([]);
      } finally {
        setSearchingProds(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [expandedCampaignId, prodQuery]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('Diwali Offer');
    setBadgeText('🪔 DIWALI OFFER');
    setDurationHours('24');
    setMinDiscountPercent('15');
    setMaxItems('10');
    setClaimedPercentage('75');
    setIsActive(true);
  };

  const handleSaveOffer = async () => {
    if (!title.trim()) {
      Alert.alert('Validation', 'Please enter an offer name (e.g., Diwali Offer, New Year Offer).');
      return;
    }
    const hrs = Math.max(1, Number(durationHours) || 24);
    const now = new Date();
    const end = new Date(now.getTime() + hrs * 3600 * 1000);

    const payload = {
      title: title.trim(),
      badgeText: badgeText.trim() || '⚡ FLASH SALE',
      startTime: now.toISOString(),
      endTime: end.toISOString(),
      claimedPercentage: Math.min(100, Math.max(1, Number(claimedPercentage) || 75)),
      minDiscountPercent: Math.max(0, Number(minDiscountPercent) || 15),
      maxItems: Math.max(1, Number(maxItems) || 10),
      isActive,
    };

    setSaving(true);
    try {
      const res = editingId
        ? await updateFlashSaleAdminApi(editingId, payload)
        : await createFlashSaleAdminApi(payload);

      if (res?.success) {
        Alert.alert('Saved 🎉', editingId ? 'Offer updated!' : `'${payload.title}' created!`);
        resetForm();
        await loadCampaigns();
      }
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.message || 'Failed saving flash offer.');
    } finally {
      setSaving(false);
    }
  };

  const handleEditStart = (c: FlashSaleAdminCampaignDto) => {
    setEditingId(c.id);
    setTitle(c.title);
    setBadgeText(c.badgeText);
    const remHours = Math.max(1, Math.round((new Date(c.endTime).getTime() - Date.now()) / 3600000));
    setDurationHours(String(remHours));
    setMinDiscountPercent(String(c.minDiscountPercent ?? 15));
    setMaxItems(String(c.maxItems ?? 10));
    setClaimedPercentage(String(c.claimedPercentage ?? 80));
    setIsActive(c.isActive);
  };

  const handleToggle = async (id: number) => {
    try {
      const res = await toggleFlashSaleAdminApi(id);
      if (res?.success) await loadCampaigns();
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.message || 'Could not toggle offer.');
    }
  };

  const handleDelete = (c: FlashSaleAdminCampaignDto) => {
    Alert.alert('Delete Offer', `Remove "${c.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteFlashSaleAdminApi(c.id);
            if (editingId === c.id) resetForm();
            await loadCampaigns();
          } catch {
            Alert.alert('Error', 'Could not delete offer.');
          }
        },
      },
    ]);
  };

  const handlePinProduct = async (campaignId: number, product: any) => {
    const draft = pinDrafts[product.id] || { dealPrice: '', qty: '50', maxUser: '1' };
    const dealVal = draft.dealPrice.trim() ? Number(draft.dealPrice.trim()) : null;
    if (dealVal !== null && (isNaN(dealVal) || dealVal <= 0)) {
      Alert.alert('Invalid Deal Price', 'Enter a positive deal price or leave blank.');
      return;
    }
    try {
      const res = await addFlashSaleProductAdminApi(campaignId, {
        productId: product.id,
        dealPrice: dealVal,
        allocatedQuantity: Math.max(1, Number(draft.qty) || 50),
        maxPerUser: Math.max(1, Number(draft.maxUser) || 1),
      });
      if (res?.success) {
        Alert.alert('Pinned ⚡', res.message || 'Product added to offer!');
        await loadCampaigns();
      }
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.message || 'Could not pin product.');
    }
  };

  const handleUnpinProduct = async (campaignId: number, productId: number) => {
    try {
      await removeFlashSaleProductAdminApi(campaignId, productId);
      await loadCampaigns();
    } catch {
      Alert.alert('Error', 'Could not remove pinned product.');
    }
  };

  const getCampaignStatus = (c: FlashSaleAdminCampaignDto) => {
    const now = Date.now();
    const end = new Date(c.endTime).getTime();
    if (!c.isActive) return { text: 'PAUSED', bg: '#F1F5F9', fg: '#64748B' };
    if (end <= now) return { text: 'EXPIRED', bg: '#FEE2E2', fg: '#DC2626' };
    return { text: 'LIVE NOW', bg: '#DCFCE7', fg: '#059669' };
  };

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.container}>
      {/* Create / Edit Campaign Form */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>
            {editingId ? 'Edit Offer Campaign' : 'Create Festival / Flash Offer'}
          </Text>
          {editingId && (
            <TouchableOpacity onPress={resetForm}>
              <Text style={{ color: '#DC2626', fontWeight: '700', fontSize: 12 }}>Cancel Edit</Text>
            </TouchableOpacity>
          )}
        </View>
        <Text style={styles.subTitle}>
          Set custom names like "Diwali Offer" or "New Year Offer" shown directly on the Customer Home Flash Sale banner.
        </Text>

        {/* Quick Festival Offer Presets */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {FESTIVAL_PRESETS.map((p) => (
              <TouchableOpacity
                key={p.title}
                style={[styles.presetChip, title === p.title && styles.presetChipActive]}
                onPress={() => {
                  setTitle(p.title);
                  setBadgeText(p.badgeText);
                }}
              >
                <Text style={[styles.presetText, title === p.title && styles.presetTextActive]}>{p.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>

        <Text style={styles.fieldLabel}>Offer Name (shown to customers)</Text>
        <TextInput
          style={styles.input}
          value={title}
          onChangeText={setTitle}
          placeholder="e.g. Diwali Offer, New Year Offer"
          placeholderTextColor="#94A3B8"
        />

        <Text style={styles.fieldLabel}>Top Badge Text</Text>
        <TextInput
          style={styles.input}
          value={badgeText}
          onChangeText={setBadgeText}
          placeholder="e.g. 🪔 DIWALI OFFER"
          placeholderTextColor="#94A3B8"
        />

        <Text style={styles.fieldLabel}>Duration (Hours from now)</Text>
        <View style={{ flexDirection: 'row', gap: 6, marginBottom: 8, flexWrap: 'wrap' }}>
          {DURATION_PRESETS.map((d) => (
            <TouchableOpacity
              key={d.hours}
              style={[styles.presetChip, durationHours === String(d.hours) && styles.presetChipActive]}
              onPress={() => setDurationHours(String(d.hours))}
            >
              <Text style={[styles.presetText, durationHours === String(d.hours) && styles.presetTextActive]}>
                {d.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Text style={styles.fieldLabel}>Hours</Text>
            <TextInput style={styles.input} keyboardType="numeric" value={durationHours} onChangeText={setDurationHours} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.fieldLabel}>Auto-Min % Off</Text>
            <TextInput style={styles.input} keyboardType="numeric" value={minDiscountPercent} onChangeText={setMinDiscountPercent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.fieldLabel}>Max Items</Text>
            <TextInput style={styles.input} keyboardType="numeric" value={maxItems} onChangeText={setMaxItems} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.fieldLabel}>Claimed %</Text>
            <TextInput style={styles.input} keyboardType="numeric" value={claimedPercentage} onChangeText={setClaimedPercentage} />
          </View>
        </View>

        <View style={[styles.rowBetween, { marginBottom: 10 }]}>
          <Text style={styles.fieldLabel}>Activate immediately</Text>
          <Switch value={isActive} onValueChange={setIsActive} trackColor={{ true: '#86EFAC', false: '#CBD5E1' }} thumbColor={isActive ? '#059669' : '#94A3B8'} />
        </View>

        <TouchableOpacity style={styles.saveBtn} onPress={handleSaveOffer} disabled={saving}>
          {saving ? (
            <ActivityIndicator color="#FACC15" />
          ) : (
            <Text style={styles.saveBtnText}>
              {editingId ? 'Save Offer Changes' : 'Launch Offer Campaign ⚡'}
            </Text>
          )}
        </TouchableOpacity>
      </View>

      {/* Existing Campaigns List */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>All Offer Campaigns ({campaigns.length})</Text>
        {loading ? (
          <ActivityIndicator size="small" color="#059669" style={{ marginVertical: 20 }} />
        ) : campaigns.length === 0 ? (
          <Text style={styles.subTitle}>
            No custom offers yet. Create "Diwali Offer" or "New Year Offer" above — otherwise Home shows automatic discounted deals.
          </Text>
        ) : (
          campaigns.map((c) => {
            const st = getCampaignStatus(c);
            const isExpanded = expandedCampaignId === c.id;
            const pinned = c.products || [];

            return (
              <View key={c.id} style={styles.campaignCard}>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={styles.campaignTitle}>{c.badgeText} — {c.title}</Text>
                    <Text style={styles.subTitle}>
                      Ends: {new Date(c.endTime).toLocaleString()} • {c.productCount} pinned • Auto ≥ {c.minDiscountPercent}% off
                    </Text>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: st.bg }]}>
                    <Text style={[styles.statusText, { color: st.fg }]}>{st.text}</Text>
                  </View>
                </View>

                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                  <TouchableOpacity style={styles.smallBtn} onPress={() => handleToggle(c.id)}>
                    <Text style={styles.smallBtnText}>{c.isActive ? 'Pause' : 'Activate'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.smallBtn} onPress={() => handleEditStart(c)}>
                    <Text style={styles.smallBtnText}>Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.smallBtn, { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' }]}
                    onPress={() => setExpandedCampaignId(isExpanded ? null : c.id)}
                  >
                    <Text style={[styles.smallBtnText, { color: '#059669' }]}>
                      {isExpanded ? 'Hide Products ▲' : `Pin Products (${c.productCount}) ▼`}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.smallBtn, { backgroundColor: '#FEF2F2', borderColor: '#FECACA' }]}
                    onPress={() => handleDelete(c)}
                  >
                    <Text style={[styles.smallBtnText, { color: '#DC2626' }]}>Delete</Text>
                  </TouchableOpacity>
                </View>

                {/* Pin Products Drawer */}
                {isExpanded && (
                  <View style={styles.drawer}>
                    <Text style={styles.drawerTitle}>Pinned Products in "{c.title}"</Text>
                    {pinned.length === 0 ? (
                      <Text style={styles.subTitle}>No pinned products yet — will auto-fill products with ≥ {c.minDiscountPercent}% off.</Text>
                    ) : (
                      pinned.map((fp) => (
                        <View key={fp.id} style={styles.pinnedRow}>
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontSize: 12, fontWeight: '700', color: '#0F172A' }}>{fp.productName}</Text>
                            <Text style={{ fontSize: 11, color: '#64748B' }}>
                              Deal: {fp.dealPrice ? `₹${fp.dealPrice}` : `Auto (₹${fp.normalPrice})`} • Sold {fp.soldQuantity}/{fp.allocatedQuantity} • Max {fp.maxPerUser}/user
                            </Text>
                          </View>
                          <TouchableOpacity onPress={() => handleUnpinProduct(c.id, fp.productId)}>
                            <Text style={{ color: '#DC2626', fontWeight: '800', fontSize: 11 }}>Remove</Text>
                          </TouchableOpacity>
                        </View>
                      ))
                    )}

                    <Text style={[styles.drawerTitle, { marginTop: 10 }]}>Add / Update Product Deal</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="Search store product to pin..."
                      placeholderTextColor="#94A3B8"
                      value={prodQuery}
                      onChangeText={setProdQuery}
                    />
                    {searchingProds ? (
                      <ActivityIndicator size="small" color="#059669" />
                    ) : (
                      searchResults.slice(0, 8).map((p) => {
                        const d = pinDrafts[p.id] || { dealPrice: '', qty: '50', maxUser: '1' };
                        return (
                          <View key={p.id} style={styles.searchProdRow}>
                            <View style={{ flex: 1, marginBottom: 4 }}>
                              <Text style={{ fontSize: 12, fontWeight: '700', color: '#1E293B' }} numberOfLines={1}>
                                {p.name}
                              </Text>
                              <Text style={{ fontSize: 10, color: '#64748B' }}>
                                MRP ₹{p.price} • Store ₹{p.discountPrice || p.price} • Stock {p.stockQuantity ?? '-'}
                              </Text>
                            </View>
                            <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
                              <TextInput
                                style={styles.miniInput}
                                placeholder="Deal ₹"
                                keyboardType="numeric"
                                value={d.dealPrice}
                                onChangeText={(v) => setPinDrafts((prev) => ({ ...prev, [p.id]: { ...d, dealPrice: v } }))}
                                placeholderTextColor="#94A3B8"
                              />
                              <TextInput
                                style={styles.miniInput}
                                placeholder="Qty"
                                keyboardType="numeric"
                                value={d.qty}
                                onChangeText={(v) => setPinDrafts((prev) => ({ ...prev, [p.id]: { ...d, qty: v } }))}
                                placeholderTextColor="#94A3B8"
                              />
                              <TextInput
                                style={styles.miniInput}
                                placeholder="Max"
                                keyboardType="numeric"
                                value={d.maxUser}
                                onChangeText={(v) => setPinDrafts((prev) => ({ ...prev, [p.id]: { ...d, maxUser: v } }))}
                                placeholderTextColor="#94A3B8"
                              />
                              <TouchableOpacity style={styles.pinBtn} onPress={() => handlePinProduct(c.id, p)}>
                                <Text style={styles.pinBtnText}>+ Pin</Text>
                              </TouchableOpacity>
                            </View>
                          </View>
                        );
                      })
                    )}
                  </View>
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
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A', marginBottom: 4 },
  subTitle: { fontSize: 11, color: '#64748B', marginBottom: 8 },
  fieldLabel: { fontSize: 11, fontWeight: '700', color: '#334155', marginBottom: 4 },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 12,
    color: '#0F172A',
    marginBottom: 8,
  },
  presetChip: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
  },
  presetChipActive: { backgroundColor: '#034833', borderColor: '#034833' },
  presetText: { fontSize: 11, fontWeight: '700', color: '#334155' },
  presetTextActive: { color: '#FACC15' },
  saveBtn: { backgroundColor: '#034833', borderRadius: 8, paddingVertical: 11, alignItems: 'center' },
  saveBtnText: { color: '#FACC15', fontWeight: '800', fontSize: 13 },
  campaignCard: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  campaignTitle: { fontSize: 13, fontWeight: '800', color: '#0F172A', marginBottom: 2 },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  statusText: { fontSize: 10, fontWeight: '800' },
  smallBtn: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  smallBtnText: { fontSize: 11, fontWeight: '700', color: '#334155' },
  drawer: {
    marginTop: 10,
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  drawerTitle: { fontSize: 12, fontWeight: '800', color: '#0F172A', marginBottom: 6 },
  pinnedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  searchProdRow: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  miniInput: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 5,
    fontSize: 11,
    textAlign: 'center',
    color: '#0F172A',
  },
  pinBtn: {
    backgroundColor: '#059669',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  pinBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 11 },
});
