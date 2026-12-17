import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Alert, Field, PrimaryButton } from './AuthParts';
import { phoneError, toNationalPhone, updateProfileApi } from '../../services/authApi';

const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/;

const toForm = (user) => ({
  name: user?.name || '',
  phone: toNationalPhone(user?.phone),
  gstin: user?.gstin || '',
  legalEntityName: user?.legalEntityName || '',
});

/* "Profile & Tax Credentials": edit and save the signed-in customer's details */
const ProfileTab = ({ user, loading, onSaved }) => {
  const [form, setForm] = useState(() => toForm(user));
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ tone: '', text: '' });
  const [showGstDetails, setShowGstDetails] = useState(() => Boolean(user?.gstin || user?.legalEntityName));

  // Refill when fresher details arrive from the server (but not while the customer is typing)
  const userKey = [user?.name, user?.phone, user?.gstin, user?.legalEntityName].join('|');
  useEffect(() => {
    setForm(toForm(user));
    if (user?.gstin || user?.legalEntityName) {
      setShowGstDetails(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userKey]);

  const saved = toForm(user);
  const dirty = Object.keys(saved).some((k) => String(form[k]).trim() !== String(saved[k]).trim());

  const validateProfileField = (key, value) => {
    const trimmed = String(value || '').trim();
    if (key === 'name') {
      if (!trimmed) return 'Full name is required';
      if (trimmed.length < 2) return 'Enter at least 2 characters for your full name';
    }
    if (key === 'phone') {
      if (!trimmed) return 'Mobile number is required';
      return phoneError(trimmed) || '';
    }
    if (key === 'gstin' && trimmed && !GSTIN_PATTERN.test(trimmed)) {
      return 'GSTIN has 15 characters, for example 29ABCDE1234F1Z5';
    }
    return '';
  };

  const setField = (key) => (e) => {
    let value = e.target.value;
    if (key === 'phone') value = value.replace(/\D/g, '').slice(0, 10);
    if (key === 'gstin') value = value.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 15);
    setForm((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) setFieldErrors((prev) => ({ ...prev, [key]: '' }));
    if (feedback.text) setFeedback({ tone: '', text: '' });
  };

  const handleBlur = (key) => () => {
    const err = validateProfileField(key, form[key]);
    if (err) setFieldErrors((prev) => ({ ...prev, [key]: err }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errors = {};
    const nameErr = validateProfileField('name', form.name);
    if (nameErr) errors.name = nameErr;
    const phoneErr = validateProfileField('phone', form.phone);
    if (phoneErr) errors.phone = phoneErr;
    const gstinErr = validateProfileField('gstin', form.gstin);
    if (gstinErr) errors.gstin = gstinErr;
    if (form.gstin.trim() && form.legalEntityName.trim().length > 0 && form.legalEntityName.trim().length < 2) {
      errors.legalEntityName = 'Enter the registered business name as printed on the GST certificate';
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      const first = ['name', 'phone', 'gstin', 'legalEntityName'].find((k) => errors[k]);
      document.getElementById(`profile-${first}`)?.focus();
      toast.error('Please fill in all required fields correctly.');
      return;
    }

    setSaving(true);
    setFeedback({ tone: '', text: '' });
    try {
      const customer = await updateProfileApi({
        name: form.name.trim(),
        phone: form.phone,
        gstin: form.gstin.trim(),
        legalEntityName: form.legalEntityName.trim(),
      });
      onSaved(customer);
      setFeedback({ tone: 'success', text: 'Your details are saved.' });
      toast.success('Profile details saved.');
    } catch (err) {
      if (err.field && ['name', 'phone', 'gstin', 'legalEntityName'].includes(err.field)) {
        setFieldErrors({ [err.field]: err.message });
      } else {
        const msg = err?.message || 'Could not save your details. Please try again.';
        setFeedback({ tone: 'error', text: msg });
        toast.error(msg);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-xs w-full"
    >
      <h2 className="text-base font-bold text-slate-900">Your details</h2>
      <p className="text-sm text-slate-600 mt-1 mb-4">
        These fill in your checkout form and appear on your invoices.
      </p>

      {feedback.text && <Alert tone={feedback.tone}>{feedback.text}</Alert>}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field
          id="profile-name"
          className="sm:col-span-2"
          label="Full name"
          type="text"
          autoComplete="name"
          maxLength={120}
          required
          disabled={loading}
          value={form.name}
          onChange={setField('name')}
          onBlur={handleBlur('name')}
          placeholder="Dr. Arjun Mehta"
          error={fieldErrors.name}
        />
        <Field
          id="profile-email"
          label="Email address"
          type="email"
          value={user?.email || ''}
          readOnly
          disabled
          hint="Your sign-in email cannot be changed here."
        />
        <Field
          id="profile-phone"
          label="Mobile number"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          pattern="[0-9]*"
          maxLength={10}
          required
          prefix="+91"
          disabled={loading}
          value={form.phone}
          onChange={setField('phone')}
          onBlur={handleBlur('phone')}
          placeholder="98765 43210"
          error={fieldErrors.phone}
        />
      </div>

      <div className="mt-6 pt-5 border-t border-slate-100">
        <div className="flex items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">GST invoice details</h2>
            <p className="text-sm text-slate-600 mt-1">
              Add these if your hospital or clinic claims input tax credit.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={showGstDetails}
            aria-label="Toggle GST invoice details"
            onClick={() => setShowGstDetails((prev) => !prev)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-[#1A175A]/30 ${
              showGstDetails ? 'bg-[#1A175A]' : 'bg-slate-200'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                showGstDetails ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {showGstDetails && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
            <Field
              id="profile-gstin"
              label="GSTIN"
              optional
              type="text"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={15}
              disabled={loading}
              value={form.gstin}
              onChange={setField('gstin')}
              onBlur={handleBlur('gstin')}
              placeholder="29ABCDE1234F1Z5"
              error={fieldErrors.gstin}
            />
            <Field
              id="profile-legalEntityName"
              label="Registered business name"
              optional
              type="text"
              autoComplete="organization"
              maxLength={150}
              disabled={loading}
              value={form.legalEntityName}
              onChange={setField('legalEntityName')}
              placeholder="As printed on the GST certificate"
              error={fieldErrors.legalEntityName}
            />
          </div>
        )}
      </div>

      <div className="mt-5 flex flex-col sm:flex-row sm:items-center gap-3">
        <PrimaryButton
          type="submit"
          loading={saving}
          loadingText="Saving…"
          disabled={!dirty || loading}
          className="sm:!w-auto sm:px-8"
        >
          Save changes
        </PrimaryButton>
        {!dirty && !saving && !feedback.text && (
          <span className="text-sm text-slate-500">No unsaved changes</span>
        )}
      </div>
    </form>
  );
};

export default ProfileTab;
