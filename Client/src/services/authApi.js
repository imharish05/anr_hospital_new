// Customer account API: sign-up, profile and saved delivery addresses.
// Kept apart from services/api.js; it shares that module's auth headers.
import { getAuthHeaders } from './api';

// Same base-URL rule as services/api.js
const RAW_ENV_BASE = import.meta.env.VITE_API_BASE_URL || '';
const API_BASE_URL = (
  !RAW_ENV_BASE || RAW_ENV_BASE.includes('anr-garments-api.onrender.com')
    ? 'https://anr-garments-api-n0gf.onrender.com/api'
    : RAW_ENV_BASE
).replace(/\/$/, '');

const request = async (path, { method = 'GET', body } = {}) => {
  let res;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    const offline = new Error('We could not reach the server. Check your internet connection and try again.');
    offline.status = 0;
    throw offline;
  }

  let data = null;
  if ((res.headers.get('content-type') || '').includes('application/json')) {
    data = await res.json().catch(() => null);
  }

  if (res.status === 429) {
    const wait = Number(res.headers.get('retry-after')) || Number(data?.retryAfterSeconds) || 60;
    const limited = new Error(data?.message || `Too many attempts. Please wait ${wait}s and try again.`);
    limited.status = 429;
    throw limited;
  }

  if (!res.ok || (data && data.success === false)) {
    const err = new Error(data?.message || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = data?.code;
    err.field = data?.field;
    throw err;
  }
  return data;
};

/* ------------------------------ validation ------------------------------ */
export const EMAIL_PATTERN = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

/** "+91 98765-43210" -> "9876543210" (what the form fields show and edit) */
export const toNationalPhone = (phone) => {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
};

export const phoneError = (phone, { required = true } = {}) => {
  const digits = toNationalPhone(phone);
  if (!digits) return required ? 'Enter your 10-digit mobile number' : '';
  if (digits.length !== 10) return 'Mobile number must be exactly 10 digits';
  if (!/^[6-9]/.test(digits)) return 'Mobile number must start with 6, 7, 8 or 9';
  return '';
};

/* ------------------------------ session ------------------------------ */
/**
 * The object kept in CartContext / localStorage for the signed-in customer.
 * `contact` stays for older screens that still read a single contact field.
 */
export const toStoredUser = (customer) => {
  if (!customer) return null;
  return {
    id: customer.id,
    name: customer.name || '',
    email: customer.email || '',
    phone: toNationalPhone(customer.phone),
    gstin: customer.gstin || '',
    legalEntityName: customer.legalEntityName || '',
    contact: customer.email || '',
  };
};

/** Saves the token and returns the user object to pass to loginUser(). */
export const startSession = (response) => {
  try {
    if (response?.token) localStorage.setItem('anr_token', response.token);
  } catch {
    // Storage blocked (private mode): the session lasts for this tab only
  }
  return toStoredUser(response?.customer);
};

/* ------------------------------ sign-up ------------------------------ */
export const sendSignupOtpApi = (details) =>
  request('/auth/send-signup-otp', { method: 'POST', body: details });

export const verifySignupOtpApi = (email, otp) =>
  request('/auth/verify-signup-otp', { method: 'POST', body: { email, otp } });

/* ------------------------------ profile ------------------------------ */
export const fetchProfileApi = async () => (await request('/auth/profile')).customer;

export const updateProfileApi = async (changes) =>
  (await request('/auth/profile', { method: 'PUT', body: changes })).customer;

/* ------------------------------ addresses ------------------------------ */
export const fetchAddressesApi = async () => {
  const data = await request('/customers/addresses');
  return Array.isArray(data?.addresses) ? data.addresses : [];
};

export const createAddressApi = async (address) =>
  (await request('/customers/addresses', { method: 'POST', body: address })).address;

export const updateAddressApi = async (id, address) =>
  (await request(`/customers/addresses/${encodeURIComponent(id)}`, { method: 'PUT', body: address })).address;

export const setDefaultAddressApi = async (id) =>
  (await request(`/customers/addresses/${encodeURIComponent(id)}/default`, { method: 'PUT' })).address;

export const deleteAddressApi = (id) =>
  request(`/customers/addresses/${encodeURIComponent(id)}`, { method: 'DELETE' });
