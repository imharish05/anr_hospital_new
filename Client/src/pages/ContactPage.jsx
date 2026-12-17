import React, { useState } from 'react';
import Layout from '../components/Layout';
import Breadcrumbs from '../components/Breadcrumbs';
import useStorefrontSetting from '../hooks/useStorefrontSetting';
import { submitContactEnquiry } from '../services/api';
import { ScrollReveal } from '../components/MotionPrimitives';
import {
  Phone,
  Mail,
  MapPin,
  Clock,
  Send,
  CheckCircle2,
  AlertCircle,
  Navigation,
  ArrowUpRight
} from 'lucide-react';

const ContactPage = () => {
  const { data: storefront } = useStorefrontSetting('storefront');
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    subject: '',
    message: ''
  });

  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const phones = ['9986044574', '6363429113'];
  const email = 'anr20072010@gmail.com';
  const primaryPhone = phones[0] || '';

  const validateForm = () => {
    const errors = {};
    const nameVal = formData.name.trim();
    const emailVal = formData.email.trim();
    const phoneVal = formData.phone.trim();
    const messageVal = formData.message.trim();

    if (!nameVal) {
      errors.name = 'Please enter your full name.';
    } else if (!/^[A-Za-z][A-Za-z\s.'-]{1,79}$/.test(nameVal)) {
      errors.name = 'Name must be 2–80 characters using letters only (dots, spaces, hyphens allowed).';
    }

    if (!emailVal) {
      errors.email = 'Please enter your official email address.';
    } else if (
      emailVal.includes('..') ||
      !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(emailVal)
    ) {
      errors.email = 'Please enter a valid email address (e.g. doctor@hospital.com).';
    }

    if (!phoneVal) {
      errors.phone = 'Please enter your 10-digit mobile number.';
    } else {
      const digits = phoneVal.replace(/\D/g, '');
      if (!/^[6-9]\d{9}$/.test(digits)) {
        errors.phone = 'Enter a valid 10-digit Indian mobile number starting with 6–9.';
      }
    }

    if (!formData.subject.trim()) {
      errors.subject = 'Please enter an inquiry subject.';
    }

    if (!messageVal) {
      errors.message = 'Please enter your message or uniform requirements.';
    } else if (messageVal.length < 10) {
      errors.message = 'Please provide at least 10 characters about your requirement.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleFieldChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: '' }));
    }
    if (errorMsg) setErrorMsg('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!validateForm()) {
      setErrorMsg('Please fix the highlighted fields before submitting.');
      return;
    }

    setLoading(true);
    try {
      const cleanPhone = formData.phone.replace(/\D/g, '');
      const res = await submitContactEnquiry({
        ...formData,
        name: formData.name.trim(),
        email: formData.email.trim(),
        phone: cleanPhone ? `+91${cleanPhone}` : '',
        message: formData.message.trim(),
      });
      if (res.success) {
        setSuccessMsg("Thank you! Your message has been sent. We'll get back to you soon.");
        setFieldErrors({});
        setFormData({
          name: '',
          email: '',
          phone: '',
          subject: '',
          message: ''
        });
      } else {
        setErrorMsg(res.message || 'Failed to submit inquiry. Please try again.');
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to connect to the server. Please try again in a moment.');
    } finally {
      setLoading(false);
    }
  };

  const cleanWaPhone = primaryPhone ? String(primaryPhone).replace(/\D/g, '') : '';
  const whatsappUrl = cleanWaPhone
    ? `https://wa.me/91${cleanWaPhone}?text=${encodeURIComponent(
        'Hello ANR Hospital Garments, I would like to enquire about medical uniforms and hospital apparel.'
      )}`
    : '';
  const mapsAddress = 'N0:1205, 12th Cross, 2nd Phase, 1st Stage, Banashankari, Girinagar, Bangalore-560085.';
  const googleMapsUrl = 'https://share.google/kBUb7fNh4v7FJm2yp';
  const mapEmbedUrl = mapsAddress ? `https://maps.google.com/maps?q=${encodeURIComponent(mapsAddress)}&t=&z=15&ie=UTF8&iwloc=&output=embed` : '';

  return (
    <Layout>
      <Breadcrumbs items={[{ label: 'Contact Us' }]} />

      {/* 1. Clean Two-Tone Hero Header with Soft Pastel Blue Gradient */}
      <section className="relative bg-gradient-to-b from-[#F5F7FF] to-[#EBF0FF] pt-9 pb-10 sm:pt-12 sm:pb-12 text-center overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-24 w-72 h-72 rounded-full"
          style={{ background: 'radial-gradient(circle, rgba(191,219,254,0.38) 0%, transparent 70%)' }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -right-20 w-72 h-72 rounded-full"
          style={{ background: 'radial-gradient(circle, rgba(199,210,254,0.38) 0%, transparent 70%)' }}
        />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 space-y-3">
          <ScrollReveal direction="pop" immediate className="inline-block">
            <span className="inline-flex items-center px-3.5 py-1 rounded-full bg-[#1A175A]/8 text-[11px] uppercase font-bold tracking-widest text-[#1A175A]">
              Direct Bangalore Factory Support
            </span>
          </ScrollReveal>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-[#1A175A]">
            Contact <span className="text-blue-600">Us</span>
          </h1>
          <p className="text-sm sm:text-base text-slate-600 max-w-2xl mx-auto">
            Reach out to our Bangalore manufacturing desk for clinic orders, hospital rate contracts, or custom department embroidery.
          </p>
        </div>
      </section>

      {/* 2. 4-Column Support Info Cards Strip with Soft Blue Cloud/Wave Band */}
      <section className="relative bg-[#DCE6FF] py-10 sm:py-12 overflow-hidden">
        {/* Top decorative wave */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 48"
          preserveAspectRatio="none"
          className="pointer-events-none absolute top-0 left-0 w-full h-6 sm:h-8 text-[#EBF0FF] fill-current"
        >
          <path d="M0,0 L1440,0 L1440,18 C1320,44 1200,44 1080,22 C960,0 840,42 720,24 C600,6 480,44 360,22 C240,0 120,40 0,20 Z" />
        </svg>
        {/* Bottom decorative wave */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 48"
          preserveAspectRatio="none"
          className="pointer-events-none absolute bottom-0 left-0 w-full h-6 sm:h-8 text-[#F5F7FF] fill-current"
        >
          <path d="M0,48 L1440,48 L1440,26 C1320,4 1200,4 1080,26 C960,46 840,8 720,26 C600,44 480,6 360,26 C240,46 120,10 0,28 Z" />
        </svg>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Card 1: Phone */}
            <a
              href={primaryPhone ? `tel:${String(primaryPhone).replace(/\s+/g, '')}` : '#'}
              className="group relative overflow-hidden bg-[#FAFBFD] rounded-2xl border border-white/80 p-5 shadow-md shadow-[#1A175A]/8 hover:shadow-lg hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-3"
            >
              <span aria-hidden="true" className="pointer-events-none absolute -right-6 -top-6 w-20 h-20 rounded-full bg-blue-100/70" />
              <span className="relative w-11 h-11 rounded-full bg-[#1A175A] text-white flex items-center justify-center shrink-0">
                <Phone className="w-5 h-5" />
              </span>
              <div className="relative">
                <p className="text-sm font-extrabold text-[#1A175A]">
                  {phones.join(' / ')}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Production &amp; Institutional Sales Desk
                </p>
              </div>
            </a>

            {/* Card 2: Email */}
            <a
              href={`mailto:${email}`}
              className="group relative overflow-hidden bg-[#FAFBFD] rounded-2xl border border-white/80 p-5 shadow-md shadow-[#1A175A]/8 hover:shadow-lg hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-3"
            >
              <span aria-hidden="true" className="pointer-events-none absolute -right-6 -top-6 w-20 h-20 rounded-full bg-blue-100/70" />
              <span className="relative w-11 h-11 rounded-full bg-[#1A175A] text-white flex items-center justify-center shrink-0">
                <Mail className="w-5 h-5" />
              </span>
              <div className="relative min-w-0">
                <p className="text-sm font-extrabold text-[#1A175A] break-all">
                  {email}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Official Quotes &amp; Inquiries
                </p>
              </div>
            </a>

            {/* Card 3: Featured Navy Location Card */}
            <a
              href={googleMapsUrl || '#'}
              target="_blank"
              rel="noopener noreferrer"
              className="group relative overflow-hidden bg-[#1A175A] text-white rounded-2xl p-5 shadow-xl shadow-[#1A175A]/25 hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-3"
            >
              <span aria-hidden="true" className="pointer-events-none absolute -right-6 -top-6 w-24 h-24 rounded-full bg-white/8" />
              <span className="relative w-11 h-11 rounded-full bg-white text-[#1A175A] flex items-center justify-center shrink-0">
                <MapPin className="w-5 h-5" />
              </span>
              <div className="relative">
                <p className="text-sm font-extrabold text-white">
                  Banashankari, Bengaluru
                </p>
                <p className="text-xs text-blue-100/85 mt-1">
                  {mapsAddress || 'Karnataka 560085, India'}
                </p>
              </div>
            </a>

            {/* Card 4: Operating Hours */}
            <div className="relative overflow-hidden bg-[#FAFBFD] rounded-2xl border border-white/80 p-5 shadow-md shadow-[#1A175A]/8 flex flex-col justify-between gap-3">
              <span aria-hidden="true" className="pointer-events-none absolute -right-6 -top-6 w-20 h-20 rounded-full bg-blue-100/70" />
              <span className="relative w-11 h-11 rounded-full bg-[#1A175A] text-white flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </span>
              <div className="relative">
                <p className="text-sm font-extrabold text-[#1A175A]">
                  {storefront?.workingHours || 'Mon – Sat, 9:00 AM – 6:30 PM'}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Emergency hospital dispatches supported on call
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Clean 2-Column Split: Form Left + Map & Info Right */}
      <section className="relative py-10 sm:py-12 bg-gradient-to-b from-[#F5F7FF] via-[#EEF3FF] to-white overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-20 w-80 h-80 rounded-full"
          style={{ background: 'radial-gradient(circle, rgba(191,219,254,0.35) 0%, transparent 70%)' }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-12 -right-20 w-80 h-80 rounded-full"
          style={{ background: 'radial-gradient(circle, rgba(199,210,254,0.35) 0%, transparent 70%)' }}
        />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Left 6 Cols: Storefront Contact Form */}
            <div className="lg:col-span-6 bg-white rounded-3xl border border-white/90 shadow-lg shadow-[#1A175A]/6 p-6 sm:p-8 flex flex-col">
              <div className="mb-6 space-y-1">
                <span className="text-[11px] uppercase font-extrabold tracking-widest text-blue-600">
                  Online Inquiry Form
                </span>
                <h2 className="text-2xl font-black text-[#1A175A] tracking-tight">
                  Send Us a Message
                </h2>
              </div>

              {successMsg && (
                <div className="mb-5 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}

              {errorMsg && (
                <div className="mb-5 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2.5">
                  <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate className="flex-1 flex flex-col space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                      Full Name / Dr. Name *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={formData.name}
                      onChange={(e) => {
                        const cleaned = e.target.value.replace(/[^A-Za-z\s.'-]/g, '');
                        handleFieldChange('name', cleaned);
                      }}
                      placeholder="Dr. Arjun Mehta"
                      aria-invalid={Boolean(fieldErrors.name)}
                      className={`w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border rounded-xl focus:outline-none transition-colors ${
                        fieldErrors.name ? 'border-rose-500 focus:border-rose-600' : 'border-slate-200 focus:border-[#1A175A]'
                      }`}
                    />
                    {fieldErrors.name && (
                      <p className="mt-1 text-[11px] font-medium text-rose-600">{fieldErrors.name}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                      Official Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={formData.email}
                      onChange={(e) => handleFieldChange('email', e.target.value)}
                      onBlur={(e) => {
                        const val = e.target.value.trim();
                        if (val && (val.includes('..') || !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(val))) {
                          setFieldErrors((prev) => ({
                            ...prev,
                            email: 'Please enter a valid email address (e.g. doctor@hospital.com).',
                          }));
                        }
                      }}
                      placeholder="doctor@hospital.com"
                      aria-invalid={Boolean(fieldErrors.email)}
                      className={`w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border rounded-xl focus:outline-none transition-colors ${
                        fieldErrors.email ? 'border-rose-500 focus:border-rose-600' : 'border-slate-200 focus:border-[#1A175A]'
                      }`}
                    />
                    {fieldErrors.email && (
                      <p className="mt-1 text-[11px] font-medium text-rose-600">{fieldErrors.email}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                      Mobile Number (India +91) *
                    </label>
                    <div
                      className={`flex items-center gap-2 px-3.5 bg-white border rounded-xl transition-colors ${
                        fieldErrors.phone
                          ? 'border-rose-500 focus-within:border-rose-600'
                          : 'border-slate-200 focus-within:border-[#1A175A]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1 py-2.5 text-sm font-semibold text-[#1A175A] select-none shrink-0">
                        <span>🇮🇳</span>
                        <span>+91</span>
                      </span>
                      <input
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        value={formData.phone}
                        onChange={(e) => {
                          const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 10);
                          handleFieldChange('phone', digitsOnly);
                        }}
                        placeholder="9876543210"
                        aria-invalid={Boolean(fieldErrors.phone)}
                        className="w-full py-2.5 text-sm text-slate-900 bg-transparent border-0 focus:outline-none"
                      />
                    </div>
                    {fieldErrors.phone && (
                      <p className="mt-1 text-[11px] font-medium text-rose-600">{fieldErrors.phone}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                      Inquiry Subject *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={formData.subject}
                      onChange={(e) => handleFieldChange('subject', e.target.value)}
                      placeholder="Enter inquiry subject"
                      aria-invalid={Boolean(fieldErrors.subject)}
                      className={`w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border rounded-xl focus:outline-none transition-colors ${
                        fieldErrors.subject ? 'border-rose-500 focus:border-rose-600' : 'border-slate-200 focus:border-[#1A175A]'
                      }`}
                    />
                    {fieldErrors.subject && (
                      <p className="mt-1 text-[11px] font-medium text-rose-600">{fieldErrors.subject}</p>
                    )}
                  </div>
                </div>

                <div className="flex-1 flex flex-col">
                  <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                    Your Message / Uniform Requirements *
                  </label>
                  <textarea
                    required
                    rows={6}
                    value={formData.message}
                    onChange={(e) => handleFieldChange('message', e.target.value)}
                    placeholder="Please share details such as department, product types, required sizes, or customization requirements..."
                    aria-invalid={Boolean(fieldErrors.message)}
                    className={`flex-1 min-h-[150px] w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border rounded-xl focus:outline-none transition-colors resize-none ${
                      fieldErrors.message ? 'border-rose-500 focus:border-rose-600' : 'border-slate-200 focus:border-[#1A175A]'
                    }`}
                  />
                  {fieldErrors.message && (
                    <p className="mt-1 text-[11px] font-medium text-rose-600">{fieldErrors.message}</p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 px-6 rounded-xl bg-[#1A175A] hover:bg-[#141247] text-white font-bold text-xs uppercase tracking-[0.18em] shadow-md flex items-center justify-center gap-2.5 transition-all hover:-translate-y-0.5 disabled:opacity-70"
                >
                  <span>{loading ? 'Submitting Message...' : 'Send Inquiry'}</span>
                  <Send className="w-4 h-4 text-blue-200" />
                </button>
              </form>
            </div>

            {/* Right 6 Cols: Info + Embedded Map + Direct Actions */}
            <div className="lg:col-span-6 bg-white rounded-3xl border border-white/90 shadow-lg shadow-[#1A175A]/6 p-6 sm:p-8 flex flex-col justify-between gap-5">
              <div>
                <h2 className="text-2xl sm:text-3xl font-black text-[#1A175A] tracking-tight">
                  Information? Send Us a <span className="text-blue-600">Message</span>
                </h2>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  Visit our Bangalore manufacturing facility or connect directly with our support desk for bulk hospital orders, sample swatches, and custom embroidery.
                </p>
              </div>

              {mapEmbedUrl && (
                <div className="flex-1 min-h-[300px] rounded-2xl overflow-hidden border border-slate-200 shadow-sm w-full bg-slate-100">
                  <iframe
                    title="ANR Hospital Garments Location Map"
                    src={mapEmbedUrl}
                    width="100%"
                    height="100%"
                    style={{ border: 0 }}
                    allowFullScreen=""
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {googleMapsUrl && (
                  <a
                    href={googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-[#1A175A] text-white text-xs font-bold shadow-sm hover:bg-[#141247] transition-all"
                  >
                    <Navigation className="w-3.5 h-3.5 text-blue-200 shrink-0" />
                    <span>Open in Google Maps</span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-white/70 shrink-0" />
                  </a>
                )}

                {whatsappUrl && (
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm transition-all"
                  >
                    <span>Instant WhatsApp Chat</span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-white/80 shrink-0" />
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
    </Layout>
  );
};

export default ContactPage;
