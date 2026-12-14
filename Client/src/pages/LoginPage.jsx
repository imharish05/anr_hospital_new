import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { sendLoginOtpApi, verifyLoginOtpApi } from '../services/api';
import { EMAIL_PATTERN, startSession } from '../services/authApi';
import { AuthShell, Alert, Field, PrimaryButton, OtpForm, useCooldown } from '../components/account/AuthParts';

// Only same-site paths are honoured, so a crafted link cannot bounce people elsewhere
const safeRedirect = (target) => (target && target.startsWith('/') && !target.startsWith('//') ? target : '/');

const LoginPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectTarget = safeRedirect(searchParams.get('redirect'));
  const { loginUser, setIsCartOpen } = useCart();

  useEffect(() => {
    if (setIsCartOpen) setIsCartOpen(false);
  }, [setIsCartOpen]);

  const [email, setEmail] = useState((searchParams.get('email') || '').trim());
  const [emailError, setEmailError] = useState('');
  const [otp, setOtp] = useState('');
  const [isOtpSent, setIsOtpSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [noAccount, setNoAccount] = useState(false);
  const [resendCooldown, setResendCooldown] = useCooldown();

  const registerLink = (() => {
    const params = new URLSearchParams();
    if (email.trim()) params.set('email', email.trim().toLowerCase());
    if (redirectTarget !== '/') params.set('redirect', redirectTarget);
    const qs = params.toString();
    return qs ? `/register?${qs}` : '/register';
  })();

  const handleSendOtp = async (e) => {
    if (e) e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');
    setNoAccount(false);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setEmailError('Enter your email address');
      return;
    }
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      setEmailError('Enter a valid email address, like doctor@hospital.com');
      return;
    }
    setEmailError('');

    setLoading(true);
    try {
      const res = await sendLoginOtpApi(cleanEmail);
      setIsOtpSent(true);
      setOtp('');
      setSuccessMessage(res.message || `Verification code sent to ${cleanEmail}`);
      setResendCooldown(30);
    } catch (err) {
      if (err?.code === 'ACCOUNT_NOT_FOUND' || err?.status === 404) {
        setNoAccount(true);
        setIsOtpSent(false);
      } else {
        setErrorMessage(err?.message || 'Unable to send verification code. Please check your email and try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    const cleanEmail = email.trim().toLowerCase();
    const cleanOtp = otp.trim();

    if (cleanOtp.length < 6) {
      setErrorMessage('Enter the 6-digit code sent to your email');
      return;
    }

    setLoading(true);
    try {
      const res = await verifyLoginOtpApi(cleanEmail, cleanOtp);
      const user = startSession(res);
      if (user) loginUser(user);
      setSuccessMessage('Verification successful! Signing you in...');
      setTimeout(() => {
        navigate(redirectTarget, { replace: true });
      }, 500);
    } catch (err) {
      setErrorMessage(err?.message || 'Incorrect or expired verification code');
    } finally {
      setLoading(false);
    }
  };

  const handleResetEmail = () => {
    setIsOtpSent(false);
    setOtp('');
    setErrorMessage('');
    setSuccessMessage('');
  };

  return (
    <AuthShell
      title={isOtpSent ? 'Enter verification code' : 'Sign in'}
      subtitle={
        isOtpSent ? (
          <>
            Code sent to <span className="font-semibold text-white underline decoration-teal-300/70 underline-offset-2">{email.trim().toLowerCase()}</span>
          </>
        ) : (
          'Enter your email and we will send you a 6-digit sign-in code. No password needed.'
        )
      }
      footer={
        <>
          New to ANR Hospital Garments?{' '}
          <Link to={registerLink} className="font-bold text-[#1A175A] hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      {noAccount && (
        <Alert tone="error">
          No account found for this email.{' '}
          <Link to={registerLink} className="font-bold underline">
            Create account
          </Link>
        </Alert>
      )}
      <Alert tone="error">{errorMessage}</Alert>
      {!errorMessage && !noAccount && <Alert tone="success">{successMessage}</Alert>}

      {!isOtpSent ? (
        <form onSubmit={handleSendOtp} noValidate className="space-y-5">
          <Field
            id="email-input"
            label="Email address"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            required
            autoFocus
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (emailError) setEmailError('');
              if (noAccount) setNoAccount(false);
            }}
            placeholder="Enter Your Email"
            error={emailError}
          />

          <PrimaryButton type="submit" loading={loading} loadingText="Sending code…">
            <span>Send Login OTP</span>
            <ArrowRight className="w-4 h-4 text-blue-200" aria-hidden="true" />
          </PrimaryButton>
        </form>
      ) : (
        <OtpForm
          otp={otp}
          onOtpChange={setOtp}
          onSubmit={handleVerifyOtp}
          onResend={() => handleSendOtp()}
          onBack={handleResetEmail}
          backLabel="Change email"
          submitLabel="Verify & Sign In"
          loading={loading}
          cooldown={resendCooldown}
        />
      )}
    </AuthShell>
  );
};

export default LoginPage;
