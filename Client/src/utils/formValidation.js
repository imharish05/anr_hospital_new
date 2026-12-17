export const EMAIL_PATTERN = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
export const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/;

export const sanitizeGstinInput = (value) => {
  return String(value || '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 15);
};

export const validateGstin = (value, { required = false } = {}) => {
  const clean = sanitizeGstinInput(value);
  if (!clean) {
    return required ? '15-digit GSTIN is required for a GST Tax Invoice.' : '';
  }
  if (!GSTIN_PATTERN.test(clean)) {
    return 'Enter a valid 15-character GSTIN (e.g. 29AAAAA0000A1Z5).';
  }
  const stateCode = parseInt(clean.slice(0, 2), 10);
  if (Number.isNaN(stateCode) || stateCode < 1 || stateCode > 38) {
    return 'GSTIN must start with a valid Indian state code (01–38).';
  }
  return '';
};

/**
 * Normalizes and validates an Indian mobile phone number.
 * Accepts 10-digit numbers starting with 6–9, optionally prefixed with +91, 91, or 0.
 * Rejects letters, invalid characters, wrong length, starting digits 0–5, and all-same digits.
 *
 * @param {string} phone
 * @param {{ required?: boolean }} [options]
 * @returns {{ isValid: boolean, message: string, nationalNumber: string, formatted: string }}
 */
export const validateIndianPhone = (phone, { required = true } = {}) => {
  const raw = String(phone || '').trim();
  if (!raw) {
    return {
      isValid: !required,
      message: required ? 'Official Indian mobile number is required.' : '',
      nationalNumber: '',
      formatted: '',
    };
  }

  if (/[a-zA-Z]/.test(raw)) {
    return {
      isValid: false,
      message: 'Phone number must not contain letters.',
      nationalNumber: '',
      formatted: '',
    };
  }

  if (/[^0-9+\s\-()]/.test(raw)) {
    return {
      isValid: false,
      message: 'Phone number contains invalid characters.',
      nationalNumber: '',
      formatted: '',
    };
  }

  const digits = raw.replace(/\D/g, '');
  let national = digits;

  if (digits.length === 12 && digits.startsWith('91')) {
    national = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    national = digits.slice(1);
  }

  if (national.length !== 10) {
    return {
      isValid: false,
      message: 'Enter a valid 10-digit Indian mobile number (e.g. +91 98765 43210).',
      nationalNumber: '',
      formatted: '',
    };
  }

  if (!/^[6-9]\d{9}$/.test(national)) {
    return {
      isValid: false,
      message: 'Indian mobile number must start with 6, 7, 8, or 9.',
      nationalNumber: '',
      formatted: '',
    };
  }

  if (/^(\d)\1{9}$/.test(national)) {
    return {
      isValid: false,
      message: 'Please enter a genuine Indian mobile number.',
      nationalNumber: '',
      formatted: '',
    };
  }

  return {
    isValid: true,
    message: '',
    nationalNumber: national,
    formatted: `+91${national}`,
  };
};

/**
 * Sanitizes phone input as the user types (digits, +, spaces, hyphens, parentheses).
 */
export const sanitizePhoneInput = (value) => {
  return String(value || '').replace(/[^0-9+\s\-()]/g, '').slice(0, 16);
};

/**
 * Detects obvious keyboard-mash / repeated-character gibberish like "hhhhuhuuuuuuuu".
 */
const hasExcessiveRepeats = (value, maxRun = 3) => {
  const pattern = new RegExp(`(.)\\1{${maxRun},}`, 'i');
  return pattern.test(value);
};

/**
 * Validates organization / hospital name.
 */
export const validateOrganizationName = (value) => {
  const trimmed = String(value || '').trim();
  if (!trimmed) return 'Organization / Hospital name is required.';
  if (trimmed.length < 3 || trimmed.length > 120) {
    return 'Organization name must be between 3 and 120 characters.';
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9\s.&,'()/-]{2,119}$/.test(trimmed)) {
    return 'Enter a valid organization name (letters, numbers, spaces, . & , - / allowed).';
  }
  if (!/[A-Za-z]{2,}/.test(trimmed) || hasExcessiveRepeats(trimmed, 3)) {
    return 'Please enter a genuine hospital or organization name.';
  }
  return '';
};

/**
 * Validates contact person name (and optional title, e.g. "Dr. Ramesh / Purchase Manager").
 */
export const validateContactPerson = (value) => {
  const trimmed = String(value || '').trim();
  if (!trimmed) return 'Contact person name is required.';
  if (trimmed.length < 2 || trimmed.length > 80) {
    return 'Contact person name must be between 2 and 80 characters.';
  }
  if (!/^[A-Za-z][A-Za-z\s./,'&()-]{1,79}$/.test(trimmed)) {
    return 'Enter a valid name using letters only (dots, spaces, / and - allowed; no numbers).';
  }
  if (hasExcessiveRepeats(trimmed, 3)) {
    return 'Please enter a genuine contact person name.';
  }
  return '';
};

/**
 * Validates official email address.
 */
export const validateOfficialEmail = (value) => {
  const trimmed = String(value || '').trim();
  if (!trimmed) return 'Official email address is required.';
  if (trimmed.length > 150 || !EMAIL_PATTERN.test(trimmed)) {
    return 'Enter a valid official email address (e.g. purchase@hospital.com).';
  }
  return '';
};

/**
 * Validates optional delivery city & state.
 */
export const validateDeliveryLocation = (value) => {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '';
  if (trimmed.length < 2 || trimmed.length > 100) {
    return 'Delivery location must be between 2 and 100 characters.';
  }
  if (!/^[A-Za-z][A-Za-z\s.,()-]{1,99}$/.test(trimmed) || hasExcessiveRepeats(trimmed, 3)) {
    return 'Enter a valid city and state (e.g. Bangalore, Karnataka).';
  }
  return '';
};
