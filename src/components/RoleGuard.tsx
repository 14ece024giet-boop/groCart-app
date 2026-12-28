import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, SafeAreaView } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import {
  StrictAppRole,
  deriveRoleFlags,
  getHomeRouteForRole,
  getRolesFromStoredToken,
  getUserProfileApi,
} from '../Utility/userProfileApi';
import { getAuthTokens } from '../Utility/tokenStorage';

export type AppRole = StrictAppRole;

/**
 * Enforces strict single-role isolation: each user only accesses screens
 * belonging to their active `primaryRole` (Admin, Seller, Rider, or Customer).
 */
export function useRoleAccess(
  allowedRoles: AppRole[],
  options?: { allowGuest?: boolean }
) {
  const allowGuest = Boolean(options?.allowGuest);
  const [checking, setChecking] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [userRoles, setUserRoles] = useState<string[]>([]);
  const [primaryRole, setPrimaryRole] = useState<AppRole>('Customer');

  useEffect(() => {
    let active = true;

    async function verify() {
      setChecking(true);
      try {
        const tokens = await getAuthTokens();
        if (!tokens?.accessToken) {
          if (active) {
            setAuthenticated(false);
            setPrimaryRole('Customer');
            setAuthorized(allowGuest);
            setChecking(false);
          }
          return;
        }

        const tokenRoles = await getRolesFromStoredToken();
        let resolvedRoles = tokenRoles;
        let flags = deriveRoleFlags(tokenRoles, null);

        // Unblock navigation immediately when JWT already contains role claims (< 5ms local check),
        // then sync latest role state with /user/profile in the background.
        if (tokenRoles.length > 0 && active) {
          setAuthenticated(true);
          setUserRoles(tokenRoles);
          setPrimaryRole(flags.primaryRole);
          setAuthorized(allowedRoles.includes(flags.primaryRole));
          setChecking(false);
        }

        try {
          const profileRes = await getUserProfileApi();
          if (profileRes?.success && profileRes.data) {
            resolvedRoles = profileRes.data.roles?.length ? profileRes.data.roles : tokenRoles;
            flags = deriveRoleFlags(resolvedRoles, profileRes.data);
          }
        } catch {
          // Keep JWT role claims if profile fetch is transiently unavailable
        }

        const isAllowed = allowedRoles.includes(flags.primaryRole);

        if (active) {
          setAuthenticated(true);
          setUserRoles(resolvedRoles);
          setPrimaryRole(flags.primaryRole);
          setAuthorized(isAllowed);
        }
      } finally {
        if (active) setChecking(false);
      }
    }

    verify();
    return () => {
      active = false;
    };
  }, [allowedRoles.join(','), allowGuest]);

  return { checking, authorized, authenticated, userRoles, primaryRole };
}

export function RoleCheckingView({ label = 'Verifying access...' }: { label?: string }) {
  return (
    <SafeAreaView style={styles.container}>
      <ActivityIndicator size="large" color="#034833" />
      <Text style={styles.checkingText}>{label}</Text>
    </SafeAreaView>
  );
}

export function RestrictedAccessView({
  requiredRoles,
  authenticated,
  userRoles,
  primaryRole = 'Customer',
}: {
  requiredRoles: AppRole[];
  authenticated: boolean;
  userRoles?: string[];
  primaryRole?: AppRole;
}) {
  const navigation = useNavigation<any>();
  const targetHome = getHomeRouteForRole(primaryRole);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.icon}>🔒</Text>
        <Text style={styles.title}>
          {authenticated ? 'Access Restricted (403)' : 'Sign In Required (401)'}
        </Text>
        <Text style={styles.subtitle}>
          {authenticated
            ? `This screen is dedicated to ${requiredRoles.join(' / ')} accounts only. Your active role is ${primaryRole}${
                userRoles && userRoles.length > 0 ? ` (${userRoles.join(', ')})` : ''
              }.`
            : `Please sign in with an authorized ${requiredRoles.join(' or ')} account to continue.`}
        </Text>

        {!authenticated ? (
          <TouchableOpacity style={styles.primaryBtn} onPress={() => navigation.navigate('SignIn')}>
            <Text style={styles.primaryBtnText}>Sign In</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => navigation.reset({ index: 0, routes: [{ name: targetHome }] })}
          >
            <Text style={styles.primaryBtnText}>Go to My {primaryRole} Home</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity style={styles.secondaryBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.secondaryBtnText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  checkingText: {
    marginTop: 12,
    fontSize: 14,
    color: '#64748B',
    fontWeight: '600',
  },
  card: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  icon: { fontSize: 40, marginBottom: 12 },
  title: { fontSize: 18, fontWeight: '800', color: '#0F172A', marginBottom: 8, textAlign: 'center' },
  subtitle: { fontSize: 13, color: '#475569', textAlign: 'center', lineHeight: 20, marginBottom: 20 },
  primaryBtn: {
    width: '100%',
    backgroundColor: '#034833',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    marginBottom: 10,
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  secondaryBtn: {
    width: '100%',
    backgroundColor: '#F1F5F9',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  secondaryBtnText: { color: '#334155', fontWeight: '700', fontSize: 14 },
});
