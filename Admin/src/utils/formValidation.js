import { useState, useCallback } from 'react';

export const ERROR_INPUT_CLASS = 'border-red-500 ring-2 ring-red-500/20';

/**
 * Smoothly scrolls to a form field by DOM id and focuses it if focusable.
 */
export const scrollToField = (id) => {
  if (!id || typeof document === 'undefined') return;
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const focusable = el.matches('input, select, textarea, button')
    ? el
    : el.querySelector('input, select, textarea');
  if (focusable && typeof focusable.focus === 'function') {
    setTimeout(() => focusable.focus({ preventScroll: true }), 260);
  }
};

/**
 * Reusable field-level validation state hook for Admin forms.
 * Tracks per-field errors and scrolls to the first invalid field on submit.
 */
export const useFormValidation = () => {
  const [fieldErrors, setFieldErrors] = useState({});

  const clearFieldError = useCallback((key) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const clearAllErrors = useCallback(() => {
    setFieldErrors({});
  }, []);

  const validateFields = useCallback((rules) => {
    const errors = {};
    let firstId = null;
    for (const rule of rules) {
      if (!rule) continue;
      const { key, id, invalid, message } = rule;
      if (invalid) {
        errors[key] = message;
        if (!firstId) firstId = id || key;
      }
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      scrollToField(firstId);
      return false;
    }
    setFieldErrors({});
    return true;
  }, []);

  return {
    fieldErrors,
    setFieldErrors,
    clearFieldError,
    clearAllErrors,
    validateFields,
  };
};
