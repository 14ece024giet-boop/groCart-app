import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  Alert,
  Image,
  RefreshControl,
  ScrollView,
} from 'react-native';
import { StackNavigationProp } from '@react-navigation/stack';
import { RootStackParamList } from '../../navigation/navigation';
import apiClient from '../../Utility/apiClient';
import { resolveImageUrl } from '../../Utility/apiConfig';
import { RestrictedAccessView, RoleCheckingView, useRoleAccess } from '../../components/RoleGuard';
import AdminDeliveryConfigTab from './AdminDeliveryConfigTab';
import AdminUsersAndRolesTab from './AdminUsersAndRolesTab';
import AdminWalletTab from './AdminWalletTab';
import AdminFlashSaleTab from './AdminFlashSaleTab';

type NavigationProp = StackNavigationProp<RootStackParamList, 'AdminMasterCatalog'>;

type Props = {
  navigation: NavigationProp;
};

interface MasterProductItem {
  id: number;
  name: string;
  barcode?: string;
  imageUrl?: string;
  categoryName: string;
  categoryId: number;
  brandName: string;
  brandId: number;
  unitSize: string;
  suggestedMrp?: number;
  description?: string;
  isApprovedByAdmin: boolean;
  totalSellersSelling: number;
  createdAt: string;
}

interface PendingProductItem {
  id: number;
  name: string;
  barcode?: string;
  imageUrl?: string;
  categoryName: string;
  categoryId: number;
  brandName: string;
  brandId: number;
  unitSize?: string;
  price: number;
  discountPrice?: number;
  suggestedMrp?: number;
  description?: string;
  storeName: string;
  createdAt: string;
}

interface StagedItem {
  id: number;
  rowNumber: number;
  rawName: string;
  barcode?: string;
  resolvedTitle?: string;
  brandName?: string;
  categoryName?: string;
  unitSize?: string;
  suggestedMrp?: number;
  costPrice?: number;
  imageUrl?: string;
  description?: string;
  source?: string;
  status: string;
}

interface StagingQueueSummary {
  totalPending: number;
  totalEnriched: number;
  totalApproved: number;
  totalSkipped: number;
  totalMasterCatalog: number;
}

export default function AdminMasterCatalogScreen({ navigation }: Props) {
  const { checking, authorized, authenticated, userRoles, primaryRole } = useRoleAccess(['Admin']);
  const [activeTab, setActiveTab] = useState<'curation' | 'catalog' | 'import' | 'pending' | 'margin' | 'delivery' | 'roles' | 'finance' | 'offers'>('curation');
  const [searchQuery, setSearchQuery] = useState('');
  const [products, setProducts] = useState<MasterProductItem[]>([]);
  const [totalMasterCount, setTotalMasterCount] = useState<number>(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Staging & 1-by-1 AI Curation State
  const [currentStagedItem, setCurrentStagedItem] = useState<StagedItem | null>(null);
  const [curationSummary, setCurationSummary] = useState<StagingQueueSummary | null>(null);
  const [loadingCurrentItem, setLoadingCurrentItem] = useState(false);
  const [enriching, setEnriching] = useState(false);
  const [approving, setApproving] = useState(false);
  const [preEnriching, setPreEnriching] = useState(false);

  // Editable Form for Current Staged Item
  const [editTitle, setEditTitle] = useState('');
  const [editBarcode, setEditBarcode] = useState('');
  const [editBrand, setEditBrand] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editUnitSize, setEditUnitSize] = useState('');
  const [editMrp, setEditMrp] = useState('');
  const [editImageUrl, setEditImageUrl] = useState('');

  // Import / Export State
  const [localFilePath, setLocalFilePath] = useState('C:\\Users\\ajitc\\Downloads\\stock_81.xlsx');
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<string | null>(null);

  // Pending Submissions
  const [pendingItems, setPendingItems] = useState<PendingProductItem[]>([]);
  const [loadingPending, setLoadingPending] = useState(false);

  // Margin Audit
  const [marginAuditData, setMarginAuditData] = useState<any>(null);
  const [loadingMargin, setLoadingMargin] = useState(false);

  // Sync current staged item into editable fields
  const syncEditFields = (item: StagedItem | null) => {
    setCurrentStagedItem(item);
    if (item) {
      setEditTitle(item.resolvedTitle || item.rawName || '');
      setEditBarcode(item.barcode || '');
      setEditBrand(item.brandName || 'Generic');
      setEditCategory(item.categoryName || 'Groceries');
      setEditUnitSize(item.unitSize || '1 Unit');
      setEditMrp(item.suggestedMrp ? item.suggestedMrp.toString() : '');
      setEditImageUrl(item.imageUrl || '');
    } else {
      setEditTitle('');
      setEditBarcode('');
      setEditBrand('');
      setEditCategory('');
      setEditUnitSize('');
      setEditMrp('');
      setEditImageUrl('');
    }
  };

  // Fetch Curation Summary & Next Item
  const fetchCurationData = async () => {
    try {
      setLoadingCurrentItem(true);
      const [sumRes, nextRes] = await Promise.all([
        apiClient.get<any>('/ProductMaster/staging-queue'),
        apiClient.get<any>('/ProductMaster/staging-next'),
      ]);

      if (sumRes.data?.success) {
        setCurationSummary(sumRes.data.data);
      }
      if (nextRes.data?.success) {
        syncEditFields(nextRes.data.data);
      }
    } catch (err: any) {
      console.warn('Error fetching curation queue:', err.message);
    } finally {
      setLoadingCurrentItem(false);
    }
  };

  // Stage Excel File
  const handleStageExcel = async () => {
    if (!localFilePath.trim()) {
      Alert.alert('File Path Required', 'Please enter a valid .xlsx file path on the machine.');
      return;
    }
    try {
      setImporting(true);
      const res = await apiClient.post<any>(
        `/ProductMaster/stage-excel?filePath=${encodeURIComponent(localFilePath.trim())}`
      );
      if (res.data?.success) {
        Alert.alert(
          '🎯 Queue Staged Successfully!',
          `Scanned ${res.data.data.totalRowsScanned.toLocaleString()} rows. ${res.data.data.totalStaged.toLocaleString()} new items staged for interactive AI review.`
        );
        fetchCurationData();
      } else {
        Alert.alert('Staging Failed', res.data?.message || 'Unknown error');
      }
    } catch (err: any) {
      Alert.alert('Staging Error', err.message);
    } finally {
      setImporting(false);
    }
  };

  // Re-Enrich Current Item
  const handleReEnrichItem = async () => {
    if (!currentStagedItem) return;
    try {
      setEnriching(true);
      const res = await apiClient.post<any>(`/ProductMaster/enrich-staged/${currentStagedItem.id}`);
      if (res.data?.success && res.data.data) {
        syncEditFields(res.data.data);
        Alert.alert('✨ Auto-Enrich Completed', `Source: ${res.data.data.source || 'AI / Web'}`);
      }
    } catch (err: any) {
      Alert.alert('Enrichment Error', err.message);
    } finally {
      setEnriching(false);
    }
  };

  // Pre-Enrich Next 10 Batch
  const handlePreEnrichBatch = async () => {
    try {
      setPreEnriching(true);
      const res = await apiClient.post<any>('/ProductMaster/pre-enrich-batch?batchSize=10');
      if (res.data?.success) {
        Alert.alert('⚡ Batch Pre-Enrichment', res.data.message);
        fetchCurationData();
      }
    } catch (err: any) {
      Alert.alert('Pre-enrich Error', err.message);
    } finally {
      setPreEnriching(false);
    }
  };

  // Approve Staged Item
  const handleApproveStaged = async () => {
    if (!currentStagedItem) return;
    if (!editTitle.trim()) {
      Alert.alert('Validation Error', 'Product title cannot be empty.');
      return;
    }

    try {
      setApproving(true);
      const payload = {
        title: editTitle.trim(),
        barcode: editBarcode.trim() || undefined,
        brandName: editBrand.trim() || 'Generic',
        categoryName: editCategory.trim() || 'Groceries',
        unitSize: editUnitSize.trim() || '1 Unit',
        suggestedMrp: editMrp ? parseFloat(editMrp) : undefined,
        imageUrl: editImageUrl.trim() || undefined,
      };

      const res = await apiClient.post<any>(
        `/ProductMaster/approve-staged/${currentStagedItem.id}`,
        payload
      );

      if (res.data?.success) {
        syncEditFields(res.data.data?.nextItem || null);
        fetchCurationData();
      } else {
        Alert.alert('Approval Failed', res.data?.message || 'Could not approve item.');
      }
    } catch (err: any) {
      Alert.alert('Error', err.message);
    } finally {
      setApproving(false);
    }
  };

  // Skip Staged Item
  const handleSkipStaged = async () => {
    if (!currentStagedItem) return;
    try {
      setLoadingCurrentItem(true);
      const res = await apiClient.post<any>(`/ProductMaster/skip-staged/${currentStagedItem.id}`);
      if (res.data?.success) {
        syncEditFields(res.data.nextItem || null);
        fetchCurationData();
      }
    } catch (err: any) {
      Alert.alert('Error skipping', err.message);
    } finally {
      setLoadingCurrentItem(false);
    }
  };

  // 1. Fetch Master Catalog
  const fetchMasterProducts = useCallback(async (pageNum: number = 1, query: string = '') => {
    try {
      setLoading(true);
      let endpoint = `/ProductMaster/all?page=${pageNum}&pageSize=30`;
      if (query.trim()) {
        endpoint = `/ProductMaster/search?query=${encodeURIComponent(query.trim())}&limit=50`;
      }

      const res = await apiClient.get<any>(endpoint);
      const data = res.data;

      if (data.success) {
        if (query.trim()) {
          setProducts(data.data || []);
          setTotalMasterCount(data.count || (data.data ? data.data.length : 0));
        } else {
          setProducts(pageNum === 1 ? (data.data || []) : prev => [...prev, ...(data.data || [])]);
          setTotalMasterCount(data.totalCount || 0);
        }
      }
    } catch (err: any) {
      console.warn('Error fetching master products:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // 2. Fetch Pending Submissions
  const fetchPendingSubmissions = async () => {
    try {
      setLoadingPending(true);
      const res = await apiClient.get<any>('/ProductMaster/pending-submissions');
      if (res.data?.success) {
        setPendingItems(res.data.data || []);
      }
    } catch (err: any) {
      console.warn('Error fetching pending submissions:', err.message);
    } finally {
      setLoadingPending(false);
    }
  };

  // 3. Fetch Margin Audit Data
  const fetchMarginAudit = async () => {
    try {
      setLoadingMargin(true);
      const res = await apiClient.get<any>('/ProductMaster/margin-audit');
      if (res.data?.success && res.data.data) {
        setMarginAuditData(res.data.data);
      }
    } catch (err: any) {
      console.warn('Error fetching margin audit:', err.message);
    } finally {
      setLoadingMargin(false);
    }
  };

  useEffect(() => {
    if (!authorized) return;
    if (activeTab === 'curation') {
      fetchCurationData();
    } else if (activeTab === 'catalog') {
      fetchMasterProducts(1, searchQuery);
    } else if (activeTab === 'pending') {
      fetchPendingSubmissions();
    } else if (activeTab === 'margin') {
      fetchMarginAudit();
    }
  }, [authorized, activeTab, fetchMasterProducts, searchQuery]);

  // Handle Search Submission
  const handleSearch = () => {
    setPage(1);
    fetchMasterProducts(1, searchQuery);
  };

  // Trigger Bulk Import
  const handleTriggerImport = async () => {
    if (!localFilePath.trim()) {
      Alert.alert('File Path Required', 'Please enter a valid .xlsx file path on the server/machine.');
      return;
    }

    try {
      setImporting(true);
      setImportResult(null);

      const res = await apiClient.post<any>(
        `/ProductMaster/import-local-file?filePath=${encodeURIComponent(localFilePath.trim())}`
      );
      const data = res.data;

      if (data?.success && data.data) {
        setImportResult(
          `✅ Successfully scanned ${data.data.totalRowsScanned.toLocaleString()} rows and imported ${data.data.totalMasterProductsImported.toLocaleString()} verified products into Master Catalog in ${(data.data.durationMs / 1000).toFixed(1)}s!`
        );
        fetchMasterProducts(1, '');
      } else {
        setImportResult(`❌ Import failed: ${data?.message || 'Unknown error'}`);
      }
    } catch (err: any) {
      setImportResult(`❌ Request Error: ${err.message}`);
    } finally {
      setImporting(false);
    }
  };

  // Approve Custom Product to Master DB
  const handleApproveProduct = async (item: PendingProductItem) => {
    try {
      const res = await apiClient.post<any>(`/ProductMaster/approve-to-master/${item.id}`, {
        standardTitle: item.name,
        barcode: item.barcode,
        suggestedMrp: item.suggestedMrp || item.price,
        unitSize: item.unitSize || '1 Unit',
        categoryId: item.categoryId,
        brandId: item.brandId,
      });

      if (res.data?.success) {
        Alert.alert('Promoted to Master Catalog', `Product "${item.name}" is now globally available!`);
        fetchPendingSubmissions();
      } else {
        Alert.alert('Approval Failed', res.data?.message || 'Error promoting product.');
      }
    } catch (err: any) {
      Alert.alert('Error', err.message);
    }
  };

  // Render Product Card
  const renderProductCard = ({ item }: { item: MasterProductItem }) => (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        {item.imageUrl ? (
          <Image source={{ uri: item.imageUrl }} style={styles.productThumb} resizeMode="contain" />
        ) : (
          <View style={styles.placeholderThumb}>
            <Text style={{ fontSize: 24 }}>📦</Text>
          </View>
        )}
        <View style={styles.cardInfo}>
          <Text style={styles.productTitle} numberOfLines={2}>
            {item.name}
          </Text>
          <View style={styles.badgeRow}>
            <View style={styles.brandBadge}>
              <Text style={styles.brandBadgeText}>{item.brandName || 'Generic'}</Text>
            </View>
            <View style={styles.unitBadge}>
              <Text style={styles.unitBadgeText}>{item.unitSize || '1 Unit'}</Text>
            </View>
          </View>
          <Text style={styles.categoryText}>{item.categoryName}</Text>
        </View>
      </View>

      <View style={styles.cardFooter}>
        <View style={styles.barcodeContainer}>
          <Text style={{ fontSize: 13 }}>🏷️</Text>
          <Text style={styles.barcodeText}>{item.barcode ? item.barcode : 'No Barcode'}</Text>
        </View>

        {item.suggestedMrp ? (
          <Text style={styles.mrpText}>
            MRP: <Text style={styles.mrpVal}>₹{item.suggestedMrp.toFixed(2)}</Text>
          </Text>
        ) : (
          <Text style={styles.mrpValMuted}>MRP: Dynamic</Text>
        )}
      </View>
    </View>
  );

  if (checking) {
    return <RoleCheckingView label="Verifying admin access..." />;
  }

  if (!authorized) {
    return <RestrictedAccessView requiredRoles={['Admin']} authenticated={authenticated} userRoles={userRoles} primaryRole={primaryRole} />;
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.navigate('Profile')}>
          <Text style={styles.backArrow}>👤</Text>
        </TouchableOpacity>
        <View>
          <Text style={styles.headerTitle}>👑 Admin Control Tower</Text>
          <Text style={styles.headerSubtitle}>
            Global Master Catalog ({totalMasterCount.toLocaleString()} items)
          </Text>
        </View>
      </View>

      {/* Tabs */}
      <View style={styles.tabContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
        <TouchableOpacity
          style={[styles.tabBtn, { minWidth: 96, paddingHorizontal: 10 }, activeTab === 'curation' && styles.tabBtnActive]}
          onPress={() => setActiveTab('curation')}
        >
          <Text style={[styles.tabText, activeTab === 'curation' && styles.tabTextActive]}>
            🎯 Curation
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, { minWidth: 82, paddingHorizontal: 10 }, activeTab === 'catalog' && styles.tabBtnActive]}
          onPress={() => setActiveTab('catalog')}
        >
          <Text style={[styles.tabText, activeTab === 'catalog' && styles.tabTextActive]}>
            📚 Catalog
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, { minWidth: 96, paddingHorizontal: 10 }, activeTab === 'import' && styles.tabBtnActive]}
          onPress={() => setActiveTab('import')}
        >
          <Text style={[styles.tabText, activeTab === 'import' && styles.tabTextActive]}>
            📊 Ingest
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, { minWidth: 90, paddingHorizontal: 10 }, activeTab === 'pending' && styles.tabBtnActive]}
          onPress={() => setActiveTab('pending')}
        >
          <Text style={[styles.tabText, activeTab === 'pending' && styles.tabTextActive]}>
            ⏳ Approvals
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, { minWidth: 82, paddingHorizontal: 10 }, activeTab === 'margin' && styles.tabBtnActive]}
          onPress={() => setActiveTab('margin')}
        >
          <Text style={[styles.tabText, activeTab === 'margin' && styles.tabTextActive]}>
            📈 Margins
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, { minWidth: 98, paddingHorizontal: 10 }, activeTab === 'delivery' && styles.tabBtnActive]}
          onPress={() => setActiveTab('delivery')}
        >
          <Text style={[styles.tabText, activeTab === 'delivery' && styles.tabTextActive]}>
            📍 Zones/Fees
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, { minWidth: 96, paddingHorizontal: 10 }, activeTab === 'roles' && styles.tabBtnActive]}
          onPress={() => setActiveTab('roles')}
        >
          <Text style={[styles.tabText, activeTab === 'roles' && styles.tabTextActive]}>
            👥 Roles/Stores
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, { minWidth: 92, paddingHorizontal: 10 }, activeTab === 'finance' && styles.tabBtnActive]}
          onPress={() => setActiveTab('finance')}
        >
          <Text style={[styles.tabText, activeTab === 'finance' && styles.tabTextActive]}>
            💰 Finance
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, { minWidth: 92, paddingHorizontal: 10 }, activeTab === 'offers' && styles.tabBtnActive]}
          onPress={() => setActiveTab('offers')}
        >
          <Text style={[styles.tabText, activeTab === 'offers' && styles.tabTextActive]}>
            ⚡ Offers
          </Text>
        </TouchableOpacity>
        </ScrollView>
      </View>

      {activeTab === 'delivery' && <AdminDeliveryConfigTab />}
      {activeTab === 'roles' && <AdminUsersAndRolesTab />}
      {activeTab === 'finance' && <AdminWalletTab />}
      {activeTab === 'offers' && <AdminFlashSaleTab />}

      {/* Tab Content */}
      {activeTab === 'curation' && (
        <ScrollView style={styles.content} contentContainerStyle={styles.curationContainer}>
          {/* Summary Metric Strip */}
          <View style={styles.curationHeaderCard}>
            <View style={styles.curationMetricCol}>
              <Text style={styles.curationMetricVal}>
                {curationSummary ? curationSummary.totalPending.toLocaleString() : '0'}
              </Text>
              <Text style={styles.curationMetricLbl}>Pending Queue</Text>
            </View>
            <View style={styles.curationMetricCol}>
              <Text style={[styles.curationMetricVal, { color: '#059669' }]}>
                {curationSummary ? curationSummary.totalApproved.toLocaleString() : '0'}
              </Text>
              <Text style={styles.curationMetricLbl}>Approved</Text>
            </View>
            <View style={styles.curationMetricCol}>
              <Text style={[styles.curationMetricVal, { color: '#D97706' }]}>
                {curationSummary ? curationSummary.totalSkipped.toLocaleString() : '0'}
              </Text>
              <Text style={styles.curationMetricLbl}>Skipped</Text>
            </View>
            <View style={styles.curationMetricCol}>
              <Text style={[styles.curationMetricVal, { color: '#2563EB' }]}>
                {curationSummary ? curationSummary.totalMasterCatalog.toLocaleString() : '0'}
              </Text>
              <Text style={styles.curationMetricLbl}>Master DB</Text>
            </View>
          </View>

          {/* Quick Stage / Batch Pre-enrich Bar */}
          <View style={styles.queueActionsRow}>
            <TouchableOpacity
              style={styles.stageBtnSmall}
              onPress={handleStageExcel}
              disabled={importing}
            >
              {importing ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.stageBtnText}>📥 Stage stock_81.xlsx</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.preEnrichBtnSmall}
              onPress={handlePreEnrichBatch}
              disabled={preEnriching}
            >
              {preEnriching ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.preEnrichBtnText}>⚡ Pre-enrich Next 10</Text>
              )}
            </TouchableOpacity>
          </View>

          {/* Main 1-by-1 Item Curation Deck */}
          {loadingCurrentItem ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator size="large" color="#059669" />
              <Text style={styles.loadingText}>Fetching next product from Excel queue...</Text>
            </View>
          ) : currentStagedItem ? (
            <View style={styles.curationDeckCard}>
              {/* Top Banner with Row Number and Source Badge */}
              <View style={styles.deckBannerRow}>
                <View style={styles.rowBadge}>
                  <Text style={styles.rowBadgeText}>Row #{currentStagedItem.rowNumber}</Text>
                </View>
                <View style={styles.sourceBadge}>
                  <Text style={styles.sourceBadgeText}>
                    {currentStagedItem.source || '⚡ Auto-Cascade (Catalog + AI)'}
                  </Text>
                </View>
              </View>

              {/* Excel Raw Original Reference */}
              <View style={styles.rawReferenceBox}>
                <Text style={styles.rawReferenceLabel}>Excel Raw Name:</Text>
                <Text style={styles.rawReferenceVal}>{currentStagedItem.rawName}</Text>
                {currentStagedItem.costPrice ? (
                  <Text style={styles.costBadge}>Cost Price: ₹{currentStagedItem.costPrice.toFixed(2)}</Text>
                ) : null}
              </View>

              {/* Image Preview & AI Re-fetch Action */}
              <View style={styles.imagePreviewSection}>
                {editImageUrl ? (
                  <Image
                    source={{ uri: resolveImageUrl(editImageUrl) }}
                    style={styles.heroProductImage}
                    resizeMode="contain"
                  />
                ) : (
                  <View style={styles.placeholderHeroImage}>
                    <Text style={{ fontSize: 48 }}>📷</Text>
                    <Text style={styles.placeholderText}>No Image Found</Text>
                  </View>
                )}

                <TouchableOpacity
                  style={styles.reEnrichBtn}
                  onPress={handleReEnrichItem}
                  disabled={enriching}
                >
                  {enriching ? (
                    <ActivityIndicator size="small" color="#059669" />
                  ) : (
                    <Text style={styles.reEnrichBtnText}>🔄 AI Real-time Photo Search</Text>
                  )}
                </TouchableOpacity>
              </View>

              {/* Editable Fields */}
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Standard Product Title:</Text>
                <TextInput
                  style={styles.fieldInput}
                  value={editTitle}
                  onChangeText={setEditTitle}
                  placeholder="e.g. MAGGI 2-Minute Masala Instant Noodles"
                />
              </View>

              <View style={styles.fieldRow}>
                <View style={[styles.fieldGroup, { flex: 1, marginRight: 8 }]}>
                  <Text style={styles.fieldLabel}>Barcode (EAN-13):</Text>
                  <TextInput
                    style={[styles.fieldInput, { fontFamily: 'monospace' }]}
                    value={editBarcode}
                    onChangeText={setEditBarcode}
                    placeholder="e.g. 8901058013665"
                    keyboardType="numeric"
                  />
                </View>
                <View style={[styles.fieldGroup, { flex: 1 }]}>
                  <Text style={styles.fieldLabel}>Suggested MRP (₹):</Text>
                  <TextInput
                    style={styles.fieldInput}
                    value={editMrp}
                    onChangeText={setEditMrp}
                    placeholder="e.g. 190.00"
                    keyboardType="decimal-pad"
                  />
                </View>
              </View>

              <View style={styles.fieldRow}>
                <View style={[styles.fieldGroup, { flex: 1, marginRight: 8 }]}>
                  <Text style={styles.fieldLabel}>Brand Name:</Text>
                  <TextInput
                    style={styles.fieldInput}
                    value={editBrand}
                    onChangeText={setEditBrand}
                    placeholder="e.g. Nestlé / Maggi"
                  />
                </View>
                <View style={[styles.fieldGroup, { flex: 1 }]}>
                  <Text style={styles.fieldLabel}>Pack / Unit Size:</Text>
                  <TextInput
                    style={styles.fieldInput}
                    value={editUnitSize}
                    onChangeText={setEditUnitSize}
                    placeholder="e.g. 70 g / 1 Unit"
                  />
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Category:</Text>
                <TextInput
                  style={styles.fieldInput}
                  value={editCategory}
                  onChangeText={setEditCategory}
                  placeholder="e.g. Instant Noodles & Pasta"
                />
              </View>

              {/* Action Buttons */}
              <View style={styles.deckActionBar}>
                <TouchableOpacity
                  style={styles.skipBtn}
                  onPress={handleSkipStaged}
                  disabled={approving}
                >
                  <Text style={styles.skipBtnText}>⏭️ Skip</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.approveHeroBtn}
                  onPress={handleApproveStaged}
                  disabled={approving}
                >
                  {approving ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.approveHeroBtnText}>✅ Approve & Next</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={styles.emptyQueueCard}>
              <Text style={{ fontSize: 50 }}>🎉</Text>
              <Text style={styles.emptyQueueTitle}>Curation Queue Empty!</Text>
              <Text style={styles.emptyQueueDesc}>
                All staged items from Excel have been curated and approved into Master DB, or no Excel file is staged yet.
              </Text>
              <TouchableOpacity
                style={[styles.actionBtn, { marginTop: 16 }]}
                onPress={handleStageExcel}
              >
                <Text style={styles.actionBtnText}>🚀 Stage Excel File Now</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      )}

      {/* Tab Content */}
      {activeTab === 'catalog' && (
        <View style={styles.content}>
          {/* Search Bar */}
          <View style={styles.searchBar}>
            <Text style={{ marginRight: 8, fontSize: 16 }}>🔍</Text>
            <TextInput
              style={styles.searchInput}
              placeholder="Search 26,000+ items by name or barcode..."
              value={searchQuery}
              onChangeText={setSearchQuery}
              onSubmitEditing={handleSearch}
              returnKeyType="search"
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity
                onPress={() => {
                  setSearchQuery('');
                  fetchMasterProducts(1, '');
                }}
              >
                <Text style={{ color: '#94A3B8', fontSize: 16, fontWeight: '700' }}>✕</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* List */}
          <FlatList
            data={products}
            keyExtractor={item => item.id.toString()}
            renderItem={renderProductCard}
            contentContainerStyle={styles.listContent}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  setRefreshing(true);
                  fetchMasterProducts(1, searchQuery);
                }}
              />
            }
            onEndReached={() => {
              if (!loading && !searchQuery.trim() && products.length < totalMasterCount) {
                const nextPage = page + 1;
                setPage(nextPage);
                fetchMasterProducts(nextPage, '');
              }
            }}
            onEndReachedThreshold={0.5}
            ListFooterComponent={
              loading ? <ActivityIndicator size="small" color="#059669" style={{ marginVertical: 20 }} /> : undefined
            }
            ListEmptyComponent={
              !loading ? (
                <View style={styles.emptyContainer}>
                  <Text style={{ fontSize: 40 }}>📭</Text>
                  <Text style={styles.emptyText}>No master products found matching your query.</Text>
                </View>
              ) : undefined
            }
          />
        </View>
      )}

      {activeTab === 'import' && (
        <ScrollView style={styles.content} contentContainerStyle={styles.importContainer}>
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <Text style={{ fontSize: 20 }}>📥</Text>
              <Text style={styles.sectionTitle}>Bulk Excel Stock Ingestion</Text>
            </View>
            <Text style={styles.sectionDesc}>
              Ingest 26,000+ FMCG catalog items in one go with automatic Brand resolution, Pack Size detection, and Barcode mapping.
            </Text>

            <Text style={styles.inputLabel}>Server/Machine File Path (.xlsx):</Text>
            <TextInput
              style={styles.pathInput}
              value={localFilePath}
              onChangeText={setLocalFilePath}
              placeholder="e.g. C:\Users\ajitc\Downloads\stock_81.xlsx"
            />

            <TouchableOpacity
              style={[styles.actionBtn, importing && styles.actionBtnDisabled]}
              onPress={handleTriggerImport}
              disabled={importing}
            >
              {importing ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.actionBtnText}>⚡ Start Ingestion</Text>
              )}
            </TouchableOpacity>

            {importResult && (
              <View style={styles.resultBox}>
                <Text style={styles.resultText}>{importResult}</Text>
              </View>
            )}
          </View>

          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <Text style={{ fontSize: 20 }}>📤</Text>
              <Text style={styles.sectionTitle}>Export Master Catalog (CSV)</Text>
            </View>
            <Text style={styles.sectionDesc}>
              Export all 26,232+ verified FMCG items with standard barcodes, brands, unit sizes, and MRPs as a clean CSV file.
            </Text>

            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: '#0284C7' }]}
              onPress={() => {
                Alert.alert(
                  'CSV Export Ready',
                  'Download complete Master Catalog CSV directly at:\n/api/ProductMaster/export-csv'
                );
              }}
            >
              <Text style={styles.actionBtnText}>💾 Download Master Catalog (CSV)</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      )}

      {activeTab === 'pending' && (
        <View style={styles.content}>
          <FlatList
            data={pendingItems}
            keyExtractor={item => item.id.toString()}
            contentContainerStyle={styles.listContent}
            refreshing={loadingPending}
            onRefresh={fetchPendingSubmissions}
            renderItem={({ item }) => (
              <View style={styles.pendingCard}>
                <View style={styles.cardHeader}>
                  {item.imageUrl ? (
                    <Image source={{ uri: item.imageUrl }} style={styles.productThumb} resizeMode="contain" />
                  ) : (
                    <View style={styles.placeholderThumb}>
                      <Text style={{ fontSize: 20 }}>🏪</Text>
                    </View>
                  )}
                  <View style={styles.cardInfo}>
                    <Text style={styles.productTitle}>{item.name}</Text>
                    <Text style={styles.storeNameText}>Submitted by: {item.storeName}</Text>
                    <Text style={styles.categoryText}>Price: ₹{item.price.toFixed(2)} | MRP: ₹{(item.suggestedMrp || item.price).toFixed(2)}</Text>
                  </View>
                </View>

                <View style={styles.pendingActions}>
                  <TouchableOpacity
                    style={styles.approveBtn}
                    onPress={() => handleApproveProduct(item)}
                  >
                    <Text style={styles.approveBtnText}>✓ Approve to Master DB</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
            ListEmptyComponent={
              !loadingPending ? (
                <View style={styles.emptyContainer}>
                  <Text style={{ fontSize: 40 }}>✅</Text>
                  <Text style={styles.emptyText}>All seller submissions have been reviewed!</Text>
                </View>
              ) : undefined
            }
          />
        </View>
      )}

      {activeTab === 'margin' && (
        <ScrollView style={styles.content} contentContainerStyle={styles.importContainer}>
          {loadingMargin ? (
            <ActivityIndicator size="large" color="#059669" style={{ marginTop: 40 }} />
          ) : marginAuditData ? (
            <>
              <View style={styles.metricRow}>
                <View style={[styles.metricCard, { borderLeftColor: '#10B981' }]}>
                  <Text style={styles.metricVal}>{marginAuditData.healthyCount || 0}</Text>
                  <Text style={styles.metricLabel}>Healthy Margin</Text>
                </View>
                <View style={[styles.metricCard, { borderLeftColor: '#F59E0B' }]}>
                  <Text style={styles.metricVal}>{marginAuditData.lowMarginCount || 0}</Text>
                  <Text style={styles.metricLabel}>Low Margin</Text>
                </View>
                <View style={[styles.metricCard, { borderLeftColor: '#EF4444' }]}>
                  <Text style={styles.metricVal}>{marginAuditData.belowCostCount || 0}</Text>
                  <Text style={styles.metricLabel}>Below Cost</Text>
                </View>
              </View>

              <Text style={[styles.sectionTitle, { marginVertical: 12 }]}>
                Audited Store Products ({marginAuditData.totalItemsAudited || 0})
              </Text>

              {marginAuditData.items?.slice(0, 15).map((item: any, idx: number) => (
                <View key={idx} style={styles.auditRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.auditName}>{item.name}</Text>
                    <Text style={styles.auditSub}>
                      Cost: ₹{item.costPrice} | Selling: ₹{item.effectiveSellingPrice}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ fontSize: 14, fontWeight: '700', color: item.profitMarginPercent >= item.minMarginPercentFloor ? '#059669' : '#EF4444' }}>
                      {item.profitMarginPercent}% {item.healthBadgeIcon}
                    </Text>
                    <Text style={{ fontSize: 11, color: '#94A3B8' }}>Floor: {item.minMarginPercentFloor}%</Text>
                  </View>
                </View>
              ))}
            </>
          ) : (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>No margin data available.</Text>
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    backgroundColor: '#034833',
    paddingTop: 45,
    paddingBottom: 16,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },
  backBtn: { marginRight: 14, padding: 4 },
  backArrow: { fontSize: 24, color: '#FFFFFF', fontWeight: '800' },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#FFFFFF' },
  headerSubtitle: { fontSize: 12, color: '#FACC15', fontWeight: '600' },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabBtnActive: { borderBottomColor: '#059669' },
  tabText: { fontSize: 12, fontWeight: '600', color: '#64748B' },
  tabTextActive: { color: '#059669', fontWeight: '800' },
  content: { flex: 1 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    margin: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  searchInput: { flex: 1, fontSize: 14, color: '#1E293B' },
  listContent: { paddingHorizontal: 12, paddingBottom: 30 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    elevation: 1,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center' },
  productThumb: { width: 50, height: 50, borderRadius: 8, backgroundColor: '#F1F5F9' },
  placeholderThumb: {
    width: 50,
    height: 50,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardInfo: { flex: 1, marginLeft: 12 },
  productTitle: { fontSize: 14, fontWeight: '700', color: '#1E293B' },
  badgeRow: { flexDirection: 'row', marginTop: 4, gap: 6 },
  brandBadge: { backgroundColor: '#ECFDF5', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  brandBadgeText: { fontSize: 11, fontWeight: '700', color: '#059669' },
  unitBadge: { backgroundColor: '#EFF6FF', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  unitBadgeText: { fontSize: 11, fontWeight: '700', color: '#2563EB' },
  categoryText: { fontSize: 12, color: '#64748B', marginTop: 2 },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  barcodeContainer: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  barcodeText: { fontSize: 12, color: '#64748B', fontFamily: 'monospace' },
  mrpText: { fontSize: 12, color: '#64748B' },
  mrpVal: { fontSize: 14, fontWeight: '800', color: '#059669' },
  mrpValMuted: { fontSize: 12, color: '#94A3B8' },
  emptyContainer: { alignItems: 'center', marginTop: 60 },
  emptyText: { marginTop: 12, fontSize: 14, color: '#94A3B8' },
  importContainer: { padding: 14 },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 8, gap: 8 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#1E293B' },
  sectionDesc: { fontSize: 13, color: '#64748B', lineHeight: 18, marginBottom: 12 },
  inputLabel: { fontSize: 12, fontWeight: '600', color: '#334155', marginBottom: 6 },
  pathInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: '#1E293B',
    marginBottom: 14,
  },
  actionBtn: {
    backgroundColor: '#059669',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 8,
  },
  actionBtnDisabled: { opacity: 0.6 },
  actionBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  resultBox: {
    marginTop: 14,
    padding: 12,
    borderRadius: 8,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  resultText: { fontSize: 13, color: '#15803D', lineHeight: 18 },
  pendingCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  storeNameText: { fontSize: 12, color: '#D97706', fontWeight: '600', marginTop: 2 },
  pendingActions: { marginTop: 10, flexDirection: 'row', justifyContent: 'flex-end' },
  approveBtn: {
    backgroundColor: '#059669',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 6,
  },
  approveBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  metricRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  metricCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 12,
    borderLeftWidth: 4,
    elevation: 1,
  },
  metricVal: { fontSize: 20, fontWeight: '800', color: '#1E293B' },
  metricLabel: { fontSize: 12, color: '#64748B', marginTop: 2 },
  auditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  auditName: { fontSize: 13, fontWeight: '700', color: '#1E293B' },
  auditSub: { fontSize: 11, color: '#64748B', marginTop: 2 },
  curationContainer: { padding: 14, paddingBottom: 40 },
  curationHeaderCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 12,
    elevation: 2,
  },
  curationMetricCol: { flex: 1, alignItems: 'center' },
  curationMetricVal: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  curationMetricLbl: { fontSize: 11, fontWeight: '600', color: '#64748B', marginTop: 2 },
  queueActionsRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  stageBtnSmall: {
    flex: 1,
    backgroundColor: '#0F766E',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
  preEnrichBtnSmall: {
    flex: 1,
    backgroundColor: '#3B82F6',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  preEnrichBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
  loadingBox: { padding: 40, alignItems: 'center' },
  loadingText: { marginTop: 12, fontSize: 13, color: '#64748B', fontWeight: '600' },
  curationDeckCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#059669',
    elevation: 3,
  },
  deckBannerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  rowBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  rowBadgeText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  sourceBadge: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  sourceBadgeText: { fontSize: 11, fontWeight: '700', color: '#059669' },
  rawReferenceBox: {
    backgroundColor: '#FFFBEB',
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FDE68A',
    marginBottom: 14,
  },
  rawReferenceLabel: { fontSize: 11, fontWeight: '700', color: '#B45309' },
  rawReferenceVal: { fontSize: 13, color: '#78350F', fontWeight: '600', marginTop: 2 },
  costBadge: { fontSize: 12, fontWeight: '700', color: '#B45309', marginTop: 4 },
  imagePreviewSection: { alignItems: 'center', marginBottom: 14 },
  heroProductImage: {
    width: 180,
    height: 180,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  placeholderHeroImage: {
    width: 180,
    height: 180,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  placeholderText: { fontSize: 12, color: '#94A3B8', marginTop: 4, fontWeight: '600' },
  reEnrichBtn: {
    marginTop: 10,
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#059669',
  },
  reEnrichBtnText: { fontSize: 12, fontWeight: '700', color: '#059669' },
  fieldGroup: { marginBottom: 12 },
  fieldRow: { flexDirection: 'row', marginBottom: 12 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 4 },
  fieldInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: '#1E293B',
  },
  deckActionBar: { flexDirection: 'row', gap: 12, marginTop: 8 },
  skipBtn: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipBtnText: { fontSize: 14, fontWeight: '700', color: '#64748B' },
  approveHeroBtn: {
    flex: 2,
    backgroundColor: '#059669',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
  },
  approveHeroBtnText: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
  emptyQueueCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginTop: 20,
  },
  emptyQueueTitle: { fontSize: 18, fontWeight: '800', color: '#1E293B', marginTop: 12 },
  emptyQueueDesc: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
});


