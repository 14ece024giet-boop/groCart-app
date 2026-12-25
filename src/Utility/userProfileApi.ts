import apiClient from './apiClient';
import { ApiResponse } from './apiConfig';
import { getAuthTokens } from './tokenStorage';
import { checkMyAreaServiceabilityApi } from './deliveryFeeApi';

export type StrictAppRole = 'Admin' | 'Seller' | 'Rider' | 'Customer';

export interface AllowedSectionSummary {
  id: number;
  name: string;
  slug: string;
}

export interface UserProfileDto {
  id?: string;
  name: string;
  email: string;
  phoneNumber: string;
  roles?: string[];
  primaryRole?: 'Admin' | 'Seller' | 'Rider' | 'Customer';
  isAdmin?: boolean;
  isSeller?: boolean;
  isRider?: boolean;
  hasSellerProfile?: boolean;
  isSellerApproved?: boolean;
  storeName?: string | null;
  allowedSections?: AllowedSectionSummary[] | null;
}

const MS_ROLE_CLAIM = 'http://schemas.microsoft.com/ws/2008/06/identity/claims/role';

function decodeBase64Url(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(input.length / 4) * 4, '=');
  if (typeof globalThis.atob === 'function') {
    return globalThis.atob(padded);
  }
  return '';
}

/**
 * Extracts Role claims locally from the stored JWT as an instant fallback before /user/profile resolves.
 */
export async function getRolesFromStoredToken(): Promise<string[]> {
  try {
    const tokens = await getAuthTokens();
    const token = tokens?.accessToken;
    if (!token) return [];
    const parts = token.split('.');
    if (parts.length < 2) return [];
    const jsonStr = decodeBase64Url(parts[1]);
    if (!jsonStr) return [];
    const payload = JSON.parse(jsonStr);
    const rawRole = payload?.[MS_ROLE_CLAIM] ?? payload?.role ?? payload?.roles;
    if (Array.isArray(rawRole)) return rawRole.map(String);
    if (typeof rawRole === 'string' && rawRole.trim()) return [rawRole.trim()];
  } catch {
    // Ignore malformed JWT payloads cleanly
  }
  return [];
}

export function deriveRoleFlags(roles: string[] = [], profile?: Partial<UserProfileDto> | null) {
  const has = (target: string) =>
    roles.some((r) => r.toLowerCase() === target.toLowerCase());

  const isAdmin = Boolean(profile?.isAdmin || has('Admin'));
  const isSeller = Boolean(profile?.isSeller || has('Seller'));
  const isRider = Boolean(profile?.isRider || has('Rider'));

  // Priority hierarchy guarantees each account gets ONE strict dedicated role UI
  const primaryRole: StrictAppRole = isAdmin
    ? 'Admin'
    : isSeller
      ? 'Seller'
      : isRider
        ? 'Rider'
        : 'Customer';

  return {
    roles,
    primaryRole,
    isAdmin,
    isSeller,
    isRider,
    canAccessSeller: primaryRole === 'Seller',
    canAccessRider: primaryRole === 'Rider',
    canAccessAdmin: primaryRole === 'Admin',
    canAccessCustomer: primaryRole === 'Customer',
  };
}

export function getHomeRouteForRole(role: StrictAppRole): 'AdminMasterCatalog' | 'SellerInventory' | 'RiderDashboard' | 'Main' {
  if (role === 'Admin') return 'AdminMasterCatalog';
  if (role === 'Seller') return 'SellerInventory';
  if (role === 'Rider') return 'RiderDashboard';
  return 'Main';
}

export async function resolveCurrentPrimaryRole(): Promise<StrictAppRole> {
  const tokenRoles = await getRolesFromStoredToken();
  let flags = deriveRoleFlags(tokenRoles, null);
  try {
    const profileRes = await getUserProfileApi();
    if (profileRes?.success && profileRes.data) {
      const mergedRoles = profileRes.data.roles?.length ? profileRes.data.roles : tokenRoles;
      flags = deriveRoleFlags(mergedRoles, profileRes.data);
    }
  } catch {
    // Fallback to JWT token claims if profile fails
  }
  return flags.primaryRole;
}

export async function resolvePostLoginRoute(): Promise<{
  name: 'AdminMasterCatalog' | 'SellerInventory' | 'RiderDashboard' | 'Main' | 'ServiceUnavailable';
  params?: { pinCode?: string; localityName?: string; message?: string };
}> {
  const role = await resolveCurrentPrimaryRole();
  if (role !== 'Customer') {
    return { name: getHomeRouteForRole(role) };
  }

  const area = await checkMyAreaServiceabilityApi();
  if (area.hasSavedAddress && area.serviceable === false) {
    return {
      name: 'ServiceUnavailable',
      params: { pinCode: area.pinCode, localityName: area.localityName, message: area.message },
    };
  }
  return { name: 'Main' };
}

export const getUserProfileApi = async (): Promise<ApiResponse<UserProfileDto>> => {
  const endpoint = `/user/profile`;
  try {
    const response = await apiClient.get<ApiResponse<UserProfileDto>>(endpoint);
    return response.data;
  } catch (error: any) {
    if (error?.response?.status === 401) {
      console.log('ℹ️ [User Profile] User session expired or unauthenticated (401)');
    } else {
      console.error('Error fetching user profile:', error);
    }
    throw error;
  }
};

export const updateUserProfileApi = async (
  profileData: UserProfileDto
): Promise<ApiResponse<null>> => {
  const endpoint = `/user/profile`;
  try {
    const response = await apiClient.put<ApiResponse<null>>(endpoint, profileData);
    return response.data;
  } catch (error: any) {
    console.error('Error updating user profile:', error);
    throw error;
  }
};
