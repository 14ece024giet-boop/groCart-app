import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Switch,
  Alert,
  ActivityIndicator,
} from 'react-native';
import {
  DEFAULT_DELIVERY_CONFIG,
  DeliveryFeeConfigDto,
  createDeliveryPointAdminApi,
  getAdminSellersApi,
  getDeliveryFeeConfigApi,
  updateDeliveryFeeConfigApi,
  updateDeliveryPointAdminApi,
  updateSellerLocationAdminApi,
} from '../../Utility/deliveryFeeApi';
import { DeliveryPointDto, getAllDeliveryPointsApi } from '../../Utility/userAddressApi';

interface SellerAdminItem {
  id: string;
  storeName: string;
  address?: string;
  pinCode?: string;
  city?: string;
  latitude?: number;
  longitude?: number;
  deliveryRadiusKm?: number | null;
  restrictToAllowedZones: boolean;
  allowedZoneIds: number[];
}

export default function AdminDeliveryConfigTab() {
  const [loading, setLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);

  const [config, setConfig] = useState<DeliveryFeeConfigDto>(DEFAULT_DELIVERY_CONFIG);
  const [points, setPoints] = useState<DeliveryPointDto[]>([]);
  const [sellers, setSellers] = useState<SellerAdminItem[]>([]);

  // New Locality form
  const [newName, setNewName] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newPinCode, setNewPinCode] = useState('');
  const [newCity, setNewCity] = useState('');
  const [newLat, setNewLat] = useState('');
  const [newLng, setNewLng] = useState('');

  // Existing Locality inline edit state
  const [editingPointId, setEditingPointId] = useState<number | null>(null);
  const [editPtName, setEditPtName] = useState('');
  const [editPtAddr, setEditPtAddr] = useState('');
  const [editPtPin, setEditPtPin] = useState('');
  const [editPtCity, setEditPtCity] = useState('');
  const [editPtLat, setEditPtLat] = useState('');
  const [editPtLng, setEditPtLng] = useState('');

  // Seller editing state
  const [editingSellerId, setEditingSellerId] = useState<string | null>(null);
  const [sellerRadius, setSellerRadius] = useState('');
  const [sellerPin, setSellerPin] = useState('');
  const [sellerLat, setSellerLat] = useState('');
  const [sellerLng, setSellerLng] = useState('');
  const [sellerRestrictZones, setSellerRestrictZones] = useState(false);
  const [sellerZoneIds, setSellerZoneIds] = useState<number[]>([]);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [cfgRes, ptsRes, selRes] = await Promise.all([
        getDeliveryFeeConfigApi(),
        getAllDeliveryPointsApi({ includeInactive: true }),
        getAdminSellersApi(),
      ]);
      if (cfgRes?.data) setConfig(cfgRes.data);
      if (Array.isArray(ptsRes?.data)) setPoints(ptsRes.data);
      if (Array.isArray(selRes?.data)) setSellers(selRes.data);
    } catch (e: any) {
      Alert.alert('Load Error', e?.message || 'Could not load delivery settings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSaveConfig = async () => {
    setSavingConfig(true);
    try {
      const res = await updateDeliveryFeeConfigApi(config);
      if (res?.success) {
        Alert.alert('Saved', res.message || 'Configurable distance & radius settings updated!');
      } else {
        Alert.alert('Error', res?.message || 'Update failed.');
      }
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.message || e?.message || 'Could not update config.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleAddLocality = async () => {
    if (!newName.trim()) {
      Alert.alert('Required', 'Locality / Delivery Point name is required.');
      return;
    }
    try {
      await createDeliveryPointAdminApi({
        name: newName.trim(),
        address: newAddress.trim() || newName.trim(),
        pinCode: newPinCode.trim() || undefined,
        city: newCity.trim() || undefined,
        latitude: newLat ? Number(newLat) : undefined,
        longitude: newLng ? Number(newLng) : undefined,
        isActive: true,
      });
      setNewName('');
      setNewAddress('');
      setNewPinCode('');
      setNewCity('');
      setNewLat('');
      setNewLng('');
      Alert.alert('Locality Added', 'New locality / PIN code added!');
      loadAll();
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.message || 'Failed to add locality.');
    }
  };

  const handleToggleLocalityActive = async (pt: DeliveryPointDto) => {
    try {
      await updateDeliveryPointAdminApi(pt.id, {
        name: pt.name,
        address: pt.address || pt.name,
        pinCode: pt.pinCode,
        city: pt.city,
        latitude: pt.latitude,
        longitude: pt.longitude,
        isActive: !(pt.isActive ?? true),
      });
      loadAll();
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.message || 'Failed to update locality.');
    }
  };

  const startEditLocality = (pt: DeliveryPointDto) => {
    if (editingPointId === pt.id) {
      setEditingPointId(null);
      return;
    }
    setEditingPointId(pt.id);
    setEditPtName(pt.name || '');
    setEditPtAddr(pt.address || '');
    setEditPtPin(pt.pinCode || '');
    setEditPtCity(pt.city || '');
    setEditPtLat(pt.latitude != null ? String(pt.latitude) : '');
    setEditPtLng(pt.longitude != null ? String(pt.longitude) : '');
  };

  const saveEditLocality = async (pt: DeliveryPointDto) => {
    if (!editPtName.trim()) {
      Alert.alert('Required', 'Locality name is required.');
      return;
    }
    try {
      await updateDeliveryPointAdminApi(pt.id, {
        name: editPtName.trim(),
        address: editPtAddr.trim() || editPtName.trim(),
        pinCode: editPtPin.trim() || undefined,
        city: editPtCity.trim() || undefined,
        latitude: editPtLat ? Number(editPtLat) : undefined,
        longitude: editPtLng ? Number(editPtLng) : undefined,
        isActive: pt.isActive ?? true,
      });
      setEditingPointId(null);
      Alert.alert('Locality Updated', 'Locality PIN code & coordinates saved!');
      loadAll();
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.message || 'Could not update locality.');
    }
  };

  const startEditSeller = (s: SellerAdminItem) => {
    setEditingSellerId(s.id);
    setSellerRadius(s.deliveryRadiusKm != null ? String(s.deliveryRadiusKm) : '');
    setSellerPin(s.pinCode || '');
    setSellerLat(s.latitude != null ? String(s.latitude) : '');
    setSellerLng(s.longitude != null ? String(s.longitude) : '');
    setSellerRestrictZones(Boolean(s.restrictToAllowedZones));
    setSellerZoneIds(Array.isArray(s.allowedZoneIds) ? s.allowedZoneIds : []);
  };

  const handleSaveSellerLocation = async () => {
    if (!editingSellerId) return;
    try {
      await updateSellerLocationAdminApi(editingSellerId, {
        pinCode: sellerPin.trim() || undefined,
        latitude: sellerLat ? Number(sellerLat) : undefined,
        longitude: sellerLng ? Number(sellerLng) : undefined,
        deliveryRadiusKm: sellerRadius.trim() ? Number(sellerRadius) : null,
        restrictToAllowedZones: sellerRestrictZones,
        allowedDeliveryPointIds: sellerZoneIds,
      });
      Alert.alert('Store Updated', 'Store radius, coordinates & locality whitelist saved!');
      setEditingSellerId(null);
      loadAll();
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.message || 'Could not update store location.');
    }
  };

  if (loading) {
    return <ActivityIndicator size="large" color="#059669" style={{ marginTop: 40 }} />;
  }

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.container}>
      {/* Global Configurable Distance & Radius Rules */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Distance Fee & Radius Rules</Text>
        <Text style={styles.subtitle}>All thresholds and fees below control live checkout calculations (no hardcoded values).</Text>

        <View style={styles.row}>
          <Field label="Default Base Fee (₹)" value={String(config.standardDeliveryFee)} onChange={(v) => setConfig({ ...config, standardDeliveryFee: Number(v) || 0 })} />
          <Field label="Base Distance (km)" value={String(config.baseDistanceKm)} onChange={(v) => setConfig({ ...config, baseDistanceKm: Number(v) || 0 })} />
        </View>
        <View style={styles.row}>
          <Field label="Extra Fee / km (₹)" value={String(config.perKmFeeAfterBase)} onChange={(v) => setConfig({ ...config, perKmFeeAfterBase: Number(v) || 0 })} />
          <Field label="Max Radius (km)" value={String(config.maxDeliveryRadiusKm)} onChange={(v) => setConfig({ ...config, maxDeliveryRadiusKm: Number(v) || 0 })} />
        </View>
        <View style={styles.row}>
          <Field label="Free Above (₹)" value={String(config.freeDeliveryThreshold)} onChange={(v) => setConfig({ ...config, freeDeliveryThreshold: Number(v) || 0 })} />
          <Field label="Min Rider Payout (₹)" value={String(config.minRiderPayout)} onChange={(v) => setConfig({ ...config, minRiderPayout: Number(v) || 0 })} />
        </View>
        <View style={styles.row}>
          <Field label="Road Winding Factor" value={String(config.roadWindingFactor)} onChange={(v) => setConfig({ ...config, roadWindingFactor: Number(v) || 1 })} />
          <Field label="Default Commission %" value={String(config.defaultProductCommissionPercent)} onChange={(v) => setConfig({ ...config, defaultProductCommissionPercent: Number(v) || 0 })} />
        </View>
        <View style={styles.row}>
          <Field label="Max Rider COD Limit (₹)" value={String(config.maxRiderCodLimit)} onChange={(v) => setConfig({ ...config, maxRiderCodLimit: Number(v) || 0 })} />
        </View>

        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>Free threshold waives base fee only (charge extra km)</Text>
          <Switch value={config.freeOverBaseDistanceOnly} onValueChange={(v) => setConfig({ ...config, freeOverBaseDistanceOnly: v })} />
        </View>
        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>Round up started extra km (Math.Ceiling)</Text>
          <Switch value={config.chargeRoundUpPerKm} onValueChange={(v) => setConfig({ ...config, chargeRoundUpPerKm: v })} />
        </View>

        <TouchableOpacity style={styles.primaryBtn} onPress={handleSaveConfig} disabled={savingConfig}>
          <Text style={styles.primaryBtnText}>{savingConfig ? 'Saving...' : 'Save Delivery Rules'}</Text>
        </TouchableOpacity>
      </View>

      {/* Localities & PIN Codes */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Serviceable Localities & PIN Codes</Text>
        {points.map((pt) => (
          <View key={pt.id}>
            <View style={styles.listRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.itemTitle}>{pt.name} {pt.pinCode ? `(${pt.pinCode})` : ''}</Text>
                <Text style={styles.itemSub}>
                  {pt.city ? `${pt.city} • ` : ''}{pt.latitude != null && pt.longitude != null ? `${pt.latitude.toFixed(4)}, ${pt.longitude.toFixed(4)}` : 'No GPS'}
                </Text>
              </View>
              <TouchableOpacity style={[styles.editBadge, { marginRight: 8 }]} onPress={() => startEditLocality(pt)}>
                <Text style={styles.editBadgeText}>{editingPointId === pt.id ? 'Close' : 'Edit'}</Text>
              </TouchableOpacity>
              <Switch value={pt.isActive ?? true} onValueChange={() => handleToggleLocalityActive(pt)} />
            </View>

            {editingPointId === pt.id && (
              <View style={styles.editPanel}>
                <View style={styles.row}>
                  <Field label="Name" value={editPtName} onChange={setEditPtName} keyboardType="default" />
                  <Field label="PIN Code" value={editPtPin} onChange={setEditPtPin} />
                </View>
                <View style={styles.row}>
                  <Field label="City" value={editPtCity} onChange={setEditPtCity} keyboardType="default" />
                  <Field label="Address" value={editPtAddr} onChange={setEditPtAddr} keyboardType="default" />
                </View>
                <View style={styles.row}>
                  <Field label="Latitude" value={editPtLat} onChange={setEditPtLat} />
                  <Field label="Longitude" value={editPtLng} onChange={setEditPtLng} />
                </View>
                <TouchableOpacity style={styles.primaryBtn} onPress={() => saveEditLocality(pt)}>
                  <Text style={styles.primaryBtnText}>Save Locality Changes</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        ))}

        <Text style={[styles.sectionTitle, { marginTop: 12, fontSize: 13 }]}>+ Add Locality / PIN Code</Text>
        <View style={styles.row}>
          <Field label="Locality Name" value={newName} onChange={setNewName} keyboardType="default" />
          <Field label="PIN Code" value={newPinCode} onChange={setNewPinCode} />
        </View>
        <View style={styles.row}>
          <Field label="City" value={newCity} onChange={setNewCity} keyboardType="default" />
          <Field label="Address Info" value={newAddress} onChange={setNewAddress} keyboardType="default" />
        </View>
        <View style={styles.row}>
          <Field label="Latitude" value={newLat} onChange={setNewLat} />
          <Field label="Longitude" value={newLng} onChange={setNewLng} />
        </View>
        <TouchableOpacity style={styles.secondaryBtn} onPress={handleAddLocality}>
          <Text style={styles.secondaryBtnText}>Add Serviceable Locality</Text>
        </TouchableOpacity>
      </View>

      {/* Store Radius & Allowed Zones */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Store Locations, Radius & Zones</Text>
        {sellers.map((s) => (
          <View key={s.id} style={styles.storeCard}>
            <View style={styles.listRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.itemTitle}>🏪 {s.storeName}</Text>
                <Text style={styles.itemSub}>
                  PIN {s.pinCode || 'N/A'} • Radius: {s.deliveryRadiusKm != null ? `${s.deliveryRadiusKm} km` : `Global (${config.maxDeliveryRadiusKm} km)`}
                  {s.restrictToAllowedZones ? ` • Strict Zones (${s.allowedZoneIds?.length || 0})` : ''}
                </Text>
              </View>
              <TouchableOpacity style={styles.editBadge} onPress={() => startEditSeller(s)}>
                <Text style={styles.editBadgeText}>Configure</Text>
              </TouchableOpacity>
            </View>

            {editingSellerId === s.id && (
              <View style={styles.editPanel}>
                <View style={styles.row}>
                  <Field label="Max Radius Override (km)" value={sellerRadius} onChange={setSellerRadius} />
                  <Field label="Store PIN" value={sellerPin} onChange={setSellerPin} />
                </View>
                <View style={styles.row}>
                  <Field label="Store Lat" value={sellerLat} onChange={setSellerLat} />
                  <Field label="Store Lng" value={sellerLng} onChange={setSellerLng} />
                </View>
                <View style={styles.switchRow}>
                  <Text style={styles.switchLabel}>Restrict only to checked localities below</Text>
                  <Switch value={sellerRestrictZones} onValueChange={setSellerRestrictZones} />
                </View>
                <View style={styles.chipWrap}>
                  {points.map((pt) => {
                    const checked = sellerZoneIds.includes(pt.id);
                    return (
                      <TouchableOpacity
                        key={pt.id}
                        onPress={() =>
                          setSellerZoneIds((prev) =>
                            checked ? prev.filter((x) => x !== pt.id) : [...prev, pt.id]
                          )
                        }
                        style={[styles.chip, checked && styles.chipActive]}
                      >
                        <Text style={[styles.chipText, checked && styles.chipTextActive]}>
                          {pt.name}{pt.pinCode ? ` (${pt.pinCode})` : ''}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <TouchableOpacity style={styles.primaryBtn} onPress={handleSaveSellerLocation}>
                  <Text style={styles.primaryBtnText}>Save Store Zone Settings</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

function Field({
  label,
  value,
  onChange,
  keyboardType = 'numeric',
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  keyboardType?: 'numeric' | 'default';
}) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChange}
        keyboardType={keyboardType}
        placeholderTextColor="#94A3B8"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: 12, paddingBottom: 32 },
  card: { backgroundColor: '#FFF', borderRadius: 12, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: '#E2E8F0' },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A', marginBottom: 4 },
  subtitle: { fontSize: 12, color: '#64748B', marginBottom: 12 },
  row: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  fieldLabel: { fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 4 },
  input: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13, color: '#0F172A' },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginVertical: 6 },
  switchLabel: { flex: 1, fontSize: 12, color: '#334155', fontWeight: '600', paddingRight: 8 },
  primaryBtn: { backgroundColor: '#059669', borderRadius: 8, paddingVertical: 11, alignItems: 'center', marginTop: 10 },
  primaryBtnText: { color: '#FFF', fontWeight: '800', fontSize: 13 },
  secondaryBtn: { backgroundColor: '#0F172A', borderRadius: 8, paddingVertical: 10, alignItems: 'center', marginTop: 6 },
  secondaryBtnText: { color: '#FFF', fontWeight: '700', fontSize: 13 },
  listRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  itemTitle: { fontSize: 13, fontWeight: '700', color: '#1E293B' },
  itemSub: { fontSize: 11, color: '#64748B', marginTop: 2 },
  storeCard: { marginTop: 6 },
  editBadge: { backgroundColor: '#ECFDF5', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6, borderWidth: 1, borderColor: '#A7F3D0' },
  editBadgeText: { fontSize: 11, fontWeight: '700', color: '#059669' },
  editPanel: { backgroundColor: '#F8FAFC', padding: 10, borderRadius: 8, marginTop: 6, borderWidth: 1, borderColor: '#E2E8F0' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 8 },
  chip: { paddingHorizontal: 8, paddingVertical: 5, borderRadius: 6, backgroundColor: '#FFF', borderWidth: 1, borderColor: '#CBD5E1' },
  chipActive: { backgroundColor: '#059669', borderColor: '#059669' },
  chipText: { fontSize: 11, color: '#334155', fontWeight: '600' },
  chipTextActive: { color: '#FFF' },
});
