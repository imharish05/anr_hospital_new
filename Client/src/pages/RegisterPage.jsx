import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { AuthShell, Alert, Field, PrimaryButton, OtpForm, useCooldown } from '../components/account/AuthParts';
import {
  EMAIL_PATTERN,
  phoneError,
  toNationalPhone,
  sendSignupOtpApi,
  verifySignupOtpApi,
  startSession,
} from '../services/authApi';

// Only same-site paths are honoured, so a crafted link cannot bounce people elsewhere
const safeRedirect = (target) => (target && target.startsWith('/') && !target.startsWith('//') ? target : '/');

const RegisterPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectTarget = safeRedirect(searchParams.get('redirect'));
  const { loginUser, setIsCartOpen } = useCart();

  useEffect(() => {
    if (setIsCartOpen) setIsCartOpen(false);
  }, [setIsCartOpen]);

  const [form, setForm] = useState({
    name: '',
    email: (searchParams.get('email') || '').trim(),
    phone: '',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState('details'); // 'details' | 'otp'
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [emailTaken, setEmailTaken] = useState(false);
  const [cooldown, setCooldown] = useCooldown();

  const loginLink = (() => {
    const params = new URLSearchParams();
    if (form.email.trim()) params.set('email', form.email.trim().toLowerCase());
    if (redirectTarget !== '/') params.set('redirect', redirectTarget);
    const qs = params.toString();
    return qs ? `/login?${qs}` : '/login';
  })();

  const setField = (key) => (e) => {
    const value = key === 'phone' ? e.target.value.replace(/\D/g, '').slice(0, 10) : e.target.value;
    setForm((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) setFieldErrors((prev) => ({ ...prev, [key]: '' }));
    if (key === 'email') setEmailTaken(false);
  };

  const validate = () => {
    const errors = {};
    const name = form.name.trim();
    if (name.length < 2) errors.name = 'Enter your full name';
    else if (name.length > 120) errors.name = 'Name must be 120 characters or fewer';
    const email = form.email.trim();
    if (!email) errors.email = 'Enter your email address';
    else if (!EMAIL_PATTERN.test(email)) errors.email = 'Enter a valid email address, like doctor@hospital.com';
    const phoneProblem = phoneError(form.phone);
    if (phoneProblem) errors.phone = phoneProblem;
    return errors;
  };

  const sendCode = async () => {
    setErrorMessage('');
    setSuccessMessage('');
    setEmailTaken(false);

    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      const first = ['name', 'email', 'phone'].find((k) => errors[k]);
      document.getElementById(`register-${first}`)?.focus();
      return;
    }

    setLoading(true);
    try {
      const res = await sendSignupOtpApi({
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        phone: toNationalPhone(form.phone),
      });
      setStep('otp');
      setOtp('');
      setSuccessMessage(res?.message || `Verification code sent to ${form.email.trim().toLowerCase()}`);
      setCooldown(30);
    } catch (err) {
      if (err.code === 'EMAIL_EXISTS') {
        setEmailTaken(true);
        setStep('details');
      } else if (err.field && ['name', 'email', 'phone'].includes(err.field)) {
        setFieldErrors({ [err.field]: err.message });
        setStep('details');
      } else {
        setErrorMessage(err?.message || 'We could not send the verification code. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDetailsSubmit = (e) => {
    e.preventDefault();
    sendCode();
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');
    if (otp.length < 6) {
      setErrorMessage('Enter the 6-digit code sent to your email');
      return;
    }

    setLoading(true);
    try {
      const res = await verifySignupOtpApi(form.email.trim().toLowerCase(), otp);
      const user = startSession(res);
      if (user) loginUser(user);
      setSuccessMessage('Account created. Signing you in…');
      setTimeout(() => navigate(redirectTarget, { replace: true }), 500);
    } catch (err) {
      if (err.code === 'EMAIL_EXISTS') {
        setEmailTaken(true);
        setStep('details');
      } else {
        setErrorMessage(err?.message || 'Incorrect or expired verification code');
      }
    } finally {
      setLoading(false);
    }
  };

  const backToDetails = () => {
    setStep('details');
    setOtp('');
    setErrorMessage('');
    setSuccessMessage('');
  };

  return (
    <AuthShell
      title={step === 'otp' ? 'Verify your email' : 'Create your account'}
      subtitle={
        step === 'otp' ? (
          <>
            Enter the code we sent to <span className="font-semibold text-white underline decoration-teal-300/70 underline-offset-2">{form.email.trim().toLowerCase()}</span>
          </>
        ) : (
          'Track orders, save delivery addresses and reorder uniforms faster.'
        )
      }
      footer={
        <>
          Already have an account?{' '}
          <Link to={loginLink} className="font-bold text-[#1A175A] hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      {emailTaken && (
        <Alert tone="error">
          An account already exists for this email.{' '}
          <Link to={loginLink} className="font-bold underline">
            Sign in instead
          </Link>
        </Alert>
      )}
      <Alert tone="error">{errorMessage}</Alert>
      {!errorMessage && !emailTaken && <Alert tone="success">{successMessage}</Alert>}

      {step === 'details' ? (
        <form onSubmit={handleDetailsSubmit} noValidate className="space-y-4">
          <Field
            id="register-name"
            label="Full name"
            type="text"
            autoComplete="name"
            autoCapitalize="words"
            autoFocus
            required
            maxLength={120}
            value={form.name}
            onChange={setField('name')}
            placeholder="Enter Your Name"
            error={fieldErrors.name}
          />
          <Field
            id="register-email"
            label="Email address"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            required
            value={form.email}
            onChange={setField('email')}
            placeholder="Enter Your Email"
            
            error={fieldErrors.email}
          />
          <Field
            id="register-phone"
            label="Mobile number"
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            pattern="[0-9]*"
            maxLength={10}
            required
            prefix="+91"
            value={form.phone}
            onChange={setField('phone')}
            placeholder="Enter Your Mobile Number"
            
            error={fieldErrors.phone}
          />

          <PrimaryButton type="submit" loading={loading} loadingText="Sending code…" className="!mt-6">
            <span>Send verification code</span>
            <ArrowRight className="w-4 h-4 text-blue-200" aria-hidden="true" />
          </PrimaryButton>

          <p className="text-xs text-slate-500 text-center leading-relaxed">
            By creating an account you agree to our{' '}
            <Link to="/terms" className="underline hover:text-[#1A175A]">
              Terms
            </Link>{' '}
            and{' '}
            <Link to="/privacy-policy" className="underline hover:text-[#1A175A]">
              Privacy Policy
            </Link>
            .
          </p>
        </form>
      ) : (
        <OtpForm
          otp={otp}
          onOtpChange={setOtp}
          onSubmit={handleVerify}
          onResend={sendCode}
          onBack={backToDetails}
          backLabel="Edit details"
          submitLabel="Verify & create account"
          loading={loading}
          cooldown={cooldown}
        />
      )}
    </AuthShell>
  );
};

export default RegisterPage;
