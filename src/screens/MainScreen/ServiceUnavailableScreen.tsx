import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  SafeAreaView,
  ActivityIndicator,
  Alert,
  ScrollView,
} from 'react-native';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { RootStackParamList } from '../../navigation/navigation';
import { checkServiceabilityApi } from '../../Utility/deliveryFeeApi';
import { getHomeRouteForRole, resolveCurrentPrimaryRole } from '../../Utility/userProfileApi';
import { clearAuthTokens } from '../../Utility/tokenStorage';

type ServiceUnavailableRoute = RouteProp<RootStackParamList, 'ServiceUnavailable'>;

export default function ServiceUnavailableScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<ServiceUnavailableRoute>();
  const params = route.params || {};

  const [pinInput, setPinInput] = useState(params.pinCode || '');
  const [statusMessage, setStatusMessage] = useState(
    params.message || 'We are not servicing your area yet. We will be starting soon!'
  );
  const [localityLabel, setLocalityLabel] = useState(
    params.localityName || (params.pinCode ? `PIN ${params.pinCode}` : 'Current Location')
  );
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const role = await resolveCurrentPrimaryRole();
        if (role !== 'Customer') {
          navigation.reset({ index: 0, routes: [{ name: getHomeRouteForRole(role) }] });
        }
      } catch {
        // ignore
      }
    })();
  }, [navigation]);

  const handleCheckPin = async () => {
    const cleanPin = pinInput.trim();
    if (!cleanPin) {
      Alert.alert('PIN Code Required', 'Enter a 6-digit PIN code to check availability.');
      return;
    }

    setChecking(true);
    try {
      const res = await checkServiceabilityApi({ pinCode: cleanPin });
      if (res?.serviceable) {
        Alert.alert(
          'Good News — Area Serviceable! 🎉',
          `Delivery is available in PIN ${cleanPin}. Please select your delivery point in this PIN to start shopping.`,
          [
            {
              text: 'Set Locality',
              onPress: () => navigation.navigate('ManageAddress'),
            },
          ]
        );
      } else {
        setLocalityLabel(`PIN ${cleanPin}`);
        setStatusMessage(res?.message || `We are not servicing PIN ${cleanPin} yet — starting soon!`);
      }
    } catch (e: any) {
      Alert.alert('Check Failed', e?.message || 'Unable to check PIN code availability right now.');
    } finally {
      setChecking(false);
    }
  };

  const handleSignOut = async () => {
    await clearAuthTokens();
    navigation.reset({ index: 0, routes: [{ name: 'SignIn' }] });
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.badge}>
          <Text style={styles.badgeEmoji}>🛵⏳</Text>
        </View>

        <Text style={styles.title}>We Are Not Servicing Your Area Yet</Text>
        <Text style={styles.subtitle}>Starting Soon in {localityLabel}!</Text>

        <View style={styles.reasonBox}>
          <Text style={styles.reasonText}>{statusMessage}</Text>
        </View>

        <Text style={styles.helperText}>
          Try another PIN code below or change your saved delivery locality to check if our partner stores deliver there.
        </Text>

        <View style={styles.pinRow}>
          <TextInput
            style={styles.pinInput}
            placeholder="Enter PIN Code (e.g. 583275)"
            placeholderTextColor="#94A3B8"
            value={pinInput}
            onChangeText={setPinInput}
            keyboardType="numeric"
            maxLength={10}
          />
          <TouchableOpacity
            style={styles.checkBtn}
            onPress={handleCheckPin}
            disabled={checking}
            activeOpacity={0.85}
          >
            {checking ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Text style={styles.checkBtnText}>Check PIN</Text>
            )}
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={() => navigation.navigate('ManageAddress')}
          activeOpacity={0.9}
        >
          <Text style={styles.primaryBtnText}>📍 Change Delivery Location</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.logoutBtn} onPress={handleSignOut}>
          <Text style={styles.logoutText}>Sign Out / Switch Account</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  badge: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: '#FEF3C7',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
    borderWidth: 2,
    borderColor: '#FDE68A',
  },
  badgeEmoji: { fontSize: 38 },
  title: {
    fontSize: 22,
    fontWeight: '900',
    color: '#0F172A',
    textAlign: 'center',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#059669',
    textAlign: 'center',
    marginBottom: 16,
  },
  reasonBox: {
    width: '100%',
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
  },
  reasonText: {
    fontSize: 13,
    color: '#991B1B',
    textAlign: 'center',
    lineHeight: 20,
    fontWeight: '600',
  },
  helperText: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 16,
  },
  pinRow: {
    width: '100%',
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  pinInput: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: '#0F172A',
    fontWeight: '600',
  },
  checkBtn: {
    backgroundColor: '#0F172A',
    borderRadius: 10,
    paddingHorizontal: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  primaryBtn: {
    width: '100%',
    backgroundColor: '#034833',
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
    marginBottom: 12,
  },
  primaryBtnText: { color: '#FACC15', fontWeight: '800', fontSize: 15 },
  staffBtn: {
    width: '100%',
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    marginBottom: 12,
  },
  staffBtnText: { color: '#065F46', fontWeight: '700', fontSize: 13 },
  logoutBtn: { paddingVertical: 10 },
  logoutText: { color: '#64748B', fontWeight: '700', fontSize: 13 },
});
