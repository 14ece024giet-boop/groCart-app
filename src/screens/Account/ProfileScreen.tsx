import React, { useState, useEffect } from 'react';
import { View, ScrollView, StyleSheet, ActivityIndicator, Text, Alert, TouchableOpacity } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { RootStackParamList } from '../../navigation/navigation';
import ProfileHeader from './ProfileHeader';
import ProfileOptionItem from './ProfileOptionItem';
import LogoutButton from './LogoutButton';
import BottomTabBar from '../MainScreen/BottomTabNavigatorScreen/BottomTabBar';
import { getUserProfileApi, UserProfileDto, deriveRoleFlags, getRolesFromStoredToken } from '../../Utility/userProfileApi';
import { clearAuthTokens } from '../../Utility/tokenStorage';
import { stopOrderRealtime } from '../../Utility/orderRealtimeClient';

import { useDispatch } from 'react-redux';
import { resetCartOnLogout } from '../../store/slices/cartSlice';
import { resetFavoritesOnLogout } from '../../store/slices/favoritesSlice';

type ProfileScreenNavigationProp = StackNavigationProp<RootStackParamList, 'Profile'>;

type Props = {
  navigation: ProfileScreenNavigationProp;
};

export default function ProfileScreen({ navigation }: Props) {
  const dispatch = useDispatch();
  const [profile, setProfile] = useState<UserProfileDto | null>(null);
  const [tokenRoles, setTokenRoles] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [isUnauthenticated, setIsUnauthenticated] = useState(false);
  const isFocused = useIsFocused();

  useEffect(() => {
    const fetchProfile = async () => {
      if (isFocused) {
        setLoading(true);
        setIsUnauthenticated(false);
        try {
          const jwtRoles = await getRolesFromStoredToken();
          setTokenRoles(jwtRoles);
          const response = await getUserProfileApi();
          if (response.success && response.data) {
            setProfile(response.data);
          }
        } catch (error: any) {
          if (error?.response?.status === 401) {
            setIsUnauthenticated(true);
          } else {
            console.warn('Profile load notice:', error?.message);
          }
        } finally {
          setLoading(false);
        }
      }
    };
    fetchProfile();
  }, [isFocused]);

  const roleFlags = deriveRoleFlags(profile?.roles?.length ? profile.roles : tokenRoles, profile);

  const handleLogout = async () => {
    try {
      stopOrderRealtime();
      await clearAuthTokens();
      dispatch(resetCartOnLogout());
      dispatch(resetFavoritesOnLogout());
      navigation.replace('SignIn');
    } catch (error) {
      console.error("Failed to logout:", error);
      Alert.alert("Logout Failed", "An error occurred while logging out.");
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {loading ? (
          <ActivityIndicator size="large" color="#059669" style={{ marginVertical: 100 }} />
        ) : profile ? (
          <ProfileHeader name={profile.name} email={profile.email} phone={profile.phoneNumber} />
        ) : isUnauthenticated ? (
          <View style={{ alignItems: 'center', marginVertical: 40, padding: 20, backgroundColor: '#ECFDF5', borderRadius: 16, borderWidth: 1, borderColor: '#A7F3D0' }}>
            <Text style={{ fontSize: 18, fontWeight: '700', color: '#065F46', marginBottom: 6 }}>Welcome to GroCart!</Text>
            <Text style={{ fontSize: 14, color: '#047857', textAlign: 'center', marginBottom: 16 }}>Sign in to view your profile, manage orders, and access the Seller Hub.</Text>
            <TouchableOpacity
              onPress={() => navigation.navigate('SignIn')}
              style={{ backgroundColor: '#059669', paddingHorizontal: 28, paddingVertical: 12, borderRadius: 10 }}
            >
              <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 15 }}>Sign In / Register</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={{ alignItems: 'center', marginVertical: 60 }}>
            <Text style={{ color: '#64748B' }}>Could not load profile.</Text>
          </View>
        )}

        {!isUnauthenticated && (
          <>
            <View style={{ backgroundColor: '#ECFDF5', borderColor: '#A7F3D0', borderWidth: 1, borderRadius: 10, padding: 10, marginBottom: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: '#065F46' }}>Active Account Role</Text>
              <Text style={{ fontSize: 12, fontWeight: '900', color: '#034833' }}>{roleFlags.primaryRole.toUpperCase()}</Text>
            </View>

            <ProfileOptionItem title="Profile Edit" icon="account-edit" onPress={() => navigation.navigate('EditProfile')} />

            {roleFlags.canAccessCustomer && (
              <>
                <ProfileOptionItem title="💰 My Wallet" icon="wallet-outline" onPress={() => navigation.navigate('Wallet')} />
                <ProfileOptionItem title="Manage Addresses" icon="map-marker-radius" onPress={() => navigation.navigate('ManageAddress')} />
                <ProfileOptionItem title="My Orders" icon="clipboard-list" onPress={() => navigation.navigate('Orders')} />
              </>
            )}

            {roleFlags.canAccessSeller && (
              <>
                <ProfileOptionItem title="🏪 Seller Hub (Inventory & Add Product)" icon="storefront-outline" onPress={() => navigation.navigate('SellerInventory')} />
                <ProfileOptionItem title="📦 Seller Orders (Pack & Ready)" icon="package-variant" onPress={() => navigation.navigate('SellerOrders')} />
                <ProfileOptionItem title="💰 Store Payout Wallet" icon="wallet-outline" onPress={() => navigation.navigate('Wallet')} />
              </>
            )}

            {roleFlags.canAccessRider && (
              <>
                <ProfileOptionItem title="🛵 Rider Delivery Hub (Pickups & Deliver)" icon="motorbike" onPress={() => navigation.navigate('RiderDashboard')} />
                <ProfileOptionItem title="💰 Rider Earnings & COD Wallet" icon="wallet-outline" onPress={() => navigation.navigate('Wallet')} />
              </>
            )}

            {roleFlags.canAccessAdmin && (
              <ProfileOptionItem title="👑 Admin Control Tower" icon="shield-crown-outline" onPress={() => navigation.navigate('AdminMasterCatalog')} />
            )}
          </>
        )}

        <LogoutButton onLogout={handleLogout} />
      </ScrollView>

      {/* Customer Bottom Tab Bar (Shown strictly for Customer role only) */}
      {(isUnauthenticated || roleFlags.canAccessCustomer) && <BottomTabBar />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FAFAFA' },
  scroll: {
    paddingHorizontal: 16,
    paddingTop: 45,
    paddingBottom: 110,
  },
});
