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
} from 'react-native';
import {
  approveSellerAdminApi,
  getAdminSellersApi,
  getAdminUsersApi,
  getAllSectionsAdminApi,
  updateSellerSectionsAdminApi,
  updateUserRolesAdminApi,
} from '../../Utility/deliveryFeeApi';

const ALL_ROLES = ['Customer', 'Seller', 'Rider', 'Admin'] as const;

interface UserRoleItem {
  id: string;
  name: string;
  phoneNumber?: string;
  email?: string;
  roles: string[];
  storeName?: string | null;
  isSellerApproved?: boolean;
}

interface SectionItem {
  id: number;
  name: string;
  slug: string;
}

interface SellerItem {
  id: string;
  storeName: string;
  phoneNumber?: string;
  isApproved: boolean;
  allowedSections: SectionItem[];
}

export default function AdminUsersAndRolesTab() {
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<UserRoleItem[]>([]);
  const [sellers, setSellers] = useState<SellerItem[]>([]);
  const [sections, setSections] = useState<SectionItem[]>([]);
  const [search, setSearch] = useState('');

  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [draftRoles, setDraftRoles] = useState<string[]>([]);
  const [draftStoreName, setDraftStoreName] = useState('');
  const [savingUser, setSavingUser] = useState(false);

  const [editingSellerId, setEditingSellerId] = useState<string | null>(null);
  const [draftSectionIds, setDraftSectionIds] = useState<number[]>([]);
  const [savingSeller, setSavingSeller] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [uRes, sRes, secRes] = await Promise.all([
        getAdminUsersApi(),
        getAdminSellersApi(),
        getAllSectionsAdminApi(),
      ]);
      if (Array.isArray(uRes?.data)) setUsers(uRes.data);
      if (Array.isArray(sRes?.data)) setSellers(sRes.data);
      if (Array.isArray(secRes?.data)) setSections(secRes.data);
    } catch (e: any) {
      Alert.alert('Load Error', e?.message || 'Failed to load users and sellers.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const openUserRoleEditor = (u: UserRoleItem) => {
    if (editingUserId === u.id) {
      setEditingUserId(null);
      return;
    }
    setEditingUserId(u.id);
    setDraftRoles(u.roles?.length ? [...u.roles] : ['Customer']);
    setDraftStoreName(u.storeName || '');
  };

  const toggleRole = (role: string) => {
    setDraftRoles((prev) =>
      prev.some((r) => r.toLowerCase() === role.toLowerCase())
        ? prev.filter((r) => r.toLowerCase() !== role.toLowerCase())
        : [...prev, role]
    );
  };

  const saveUserRoles = async (userId: string) => {
    const rolesToSave = draftRoles.length > 0 ? draftRoles : ['Customer'];
    setSavingUser(true);
    try {
      const res = await updateUserRolesAdminApi(userId, {
        roles: rolesToSave,
        storeName: draftStoreName.trim() || undefined,
      });
      if (res?.success) {
        Alert.alert(
          'Roles Updated',
          `Assigned: ${rolesToSave.join(', ')}. Ask the user to sign out & sign back in to refresh their JWT claims.`
        );
        setEditingUserId(null);
        loadAll();
      } else {
        Alert.alert('Notice', res?.message || 'Could not update roles.');
      }
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.message || e?.message || 'Failed updating roles.');
    } finally {
      setSavingUser(false);
    }
  };

  const handleApproveSeller = async (seller: SellerItem) => {
    try {
      const res = await approveSellerAdminApi(
        seller.id,
        seller.allowedSections?.map((s) => s.id)
      );
      if (res?.success) {
        Alert.alert('Approved', `${seller.storeName} is now approved!`);
        loadAll();
      }
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.message || 'Approval failed.');
    }
  };

  const openSellerSections = (s: SellerItem) => {
    if (editingSellerId === s.id) {
      setEditingSellerId(null);
      return;
    }
    setEditingSellerId(s.id);
    setDraftSectionIds(s.allowedSections?.map((sec) => sec.id) || []);
  };

  const saveSellerSections = async (sellerId: string) => {
    setSavingSeller(true);
    try {
      const res = await updateSellerSectionsAdminApi(sellerId, draftSectionIds);
      if (res?.success) {
        Alert.alert('Sections Updated', 'Store allowed sections saved!');
        setEditingSellerId(null);
        loadAll();
      }
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.message || 'Failed updating sections.');
    } finally {
      setSavingSeller(false);
    }
  };

  const filteredUsers = users.filter((u) => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (
      (u.name && u.name.toLowerCase().includes(q)) ||
      (u.phoneNumber && u.phoneNumber.includes(q)) ||
      (u.storeName && u.storeName.toLowerCase().includes(q))
    );
  });

  if (loading) {
    return <ActivityIndicator size="large" color="#059669" style={{ marginTop: 40 }} />;
  }

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.container}>
      {/* Search Users */}
      <TextInput
        style={styles.searchInput}
        placeholder="Search users by name, phone, or store..."
        placeholderTextColor="#94A3B8"
        value={search}
        onChangeText={setSearch}
      />

      {/* Registered Users & Roles */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Registered Users & Role Assignment ({filteredUsers.length})</Text>
        <Text style={styles.subtitle}>
          All new signups default to Customer. Tap any user to assign Seller, Rider, or Admin access.
        </Text>

        {filteredUsers.map((u) => {
          const isEditing = editingUserId === u.id;
          return (
            <View key={u.id} style={styles.rowCard}>
              <View style={styles.rowHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.userTitle}>
                    {u.name} {u.phoneNumber ? `(${u.phoneNumber})` : ''}
                  </Text>
                  <Text style={styles.userSub}>
                    Roles: {u.roles?.length ? u.roles.join(' • ') : 'Customer'}
                    {u.storeName ? `  |  🏪 ${u.storeName}` : ''}
                  </Text>
                </View>
                <TouchableOpacity style={styles.editBtn} onPress={() => openUserRoleEditor(u)}>
                  <Text style={styles.editBtnText}>{isEditing ? 'Close' : 'Edit Roles'}</Text>
                </TouchableOpacity>
              </View>

              {isEditing && (
                <View style={styles.editorBox}>
                  <View style={styles.chipWrap}>
                    {ALL_ROLES.map((r) => {
                      const active = draftRoles.some((x) => x.toLowerCase() === r.toLowerCase());
                      return (
                        <TouchableOpacity
                          key={r}
                          style={[styles.chip, active && styles.chipActive]}
                          onPress={() => toggleRole(r)}
                        >
                          <Text style={[styles.chipText, active && styles.chipTextActive]}>{r}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  {draftRoles.some((r) => r.toLowerCase() === 'seller') && !u.storeName && (
                    <TextInput
                      style={styles.storeInput}
                      placeholder="New Store Name (auto-created on Save)"
                      placeholderTextColor="#94A3B8"
                      value={draftStoreName}
                      onChangeText={setDraftStoreName}
                    />
                  )}

                  <TouchableOpacity
                    style={[styles.saveBtn, savingUser && { opacity: 0.6 }]}
                    onPress={() => saveUserRoles(u.id)}
                    disabled={savingUser}
                  >
                    <Text style={styles.saveBtnText}>
                      {savingUser ? 'Saving...' : 'Save User Roles'}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          );
        })}
      </View>

      {/* Sellers Approval & Allowed Sections */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Seller Stores & Allowed Sections ({sellers.length})</Text>
        <Text style={styles.subtitle}>
          Approve new store partners and choose which Sections (Grocery, Stationery, Sports, etc.) each shop may sell.
        </Text>

        {sellers.map((s) => {
          const isEditing = editingSellerId === s.id;
          return (
            <View key={s.id} style={styles.rowCard}>
              <View style={styles.rowHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.userTitle}>
                    🏪 {s.storeName} {s.isApproved ? '✅' : '⏳ Pending'}
                  </Text>
                  <Text style={styles.userSub}>
                    Allowed: {s.allowedSections?.length ? s.allowedSections.map((x) => x.name).join(' • ') : 'None yet'}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {!s.isApproved && (
                    <TouchableOpacity style={styles.approveBtn} onPress={() => handleApproveSeller(s)}>
                      <Text style={styles.approveBtnText}>Approve</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity style={styles.editBtn} onPress={() => openSellerSections(s)}>
                    <Text style={styles.editBtnText}>{isEditing ? 'Close' : 'Sections'}</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {isEditing && (
                <View style={styles.editorBox}>
                  <View style={styles.chipWrap}>
                    {sections.map((sec) => {
                      const active = draftSectionIds.includes(sec.id);
                      return (
                        <TouchableOpacity
                          key={sec.id}
                          style={[styles.chip, active && styles.chipActive]}
                          onPress={() =>
                            setDraftSectionIds((prev) =>
                              active ? prev.filter((id) => id !== sec.id) : [...prev, sec.id]
                            )
                          }
                        >
                          <Text style={[styles.chipText, active && styles.chipTextActive]}>
                            {sec.name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                  <TouchableOpacity
                    style={[styles.saveBtn, savingSeller && { opacity: 0.6 }]}
                    onPress={() => saveSellerSections(s.id)}
                    disabled={savingSeller}
                  >
                    <Text style={styles.saveBtnText}>
                      {savingSeller ? 'Saving...' : 'Save Allowed Sections'}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 12, paddingBottom: 32 },
  searchInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: '#0F172A',
    marginBottom: 12,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A', marginBottom: 4 },
  subtitle: { fontSize: 12, color: '#64748B', marginBottom: 10 },
  rowCard: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  rowHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  userTitle: { fontSize: 13, fontWeight: '700', color: '#1E293B' },
  userSub: { fontSize: 11, color: '#64748B', marginTop: 2 },
  editBtn: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  editBtnText: { fontSize: 11, fontWeight: '700', color: '#059669' },
  approveBtn: {
    backgroundColor: '#059669',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  approveBtnText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
  editorBox: {
    marginTop: 8,
    backgroundColor: '#F8FAFC',
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  chipActive: { backgroundColor: '#059669', borderColor: '#059669' },
  chipText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  chipTextActive: { color: '#FFFFFF' },
  storeInput: {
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
  saveBtn: {
    backgroundColor: '#034833',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  saveBtnText: { color: '#FACC15', fontWeight: '800', fontSize: 12 },
});
