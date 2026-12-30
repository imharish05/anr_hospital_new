import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import Layout from '../components/Layout';
import Breadcrumbs from '../components/Breadcrumbs';
import SearchableSelect from '../components/SearchableSelect';
import abstractBg from '../assets/abstract-bg.jpg';
import { useCart, formatColorLabel } from '../context/CartContext';
import { fetchSetting, fetchAvailableCoupons, validateCouponApi, createCheckoutOrder, checkPincodeServiceability, fetchShiprocketPostcodeDetails, fetchProductBySlug, INDIAN_STATES } from '../services/api';
import { getDistrictsForState } from '../utils/indiaLocations';
import { fetchAddressesApi, createAddressApi } from '../services/authApi';
import { payForOrder, PAYMENT_OUTCOME } from '../services/paymentShippingApi';
import { getShippingCharge } from '../utils/shipping';
import { EMAIL_PATTERN, validateIndianPhone, sanitizeGstinInput, validateGstin } from '../utils/formValidation';

import {
  CreditCard,
  AlertCircle,
  Truck,
  ShoppingBag,
  Lock,
  Check,
  Pencil,
  MapPin,
  Plus,
  ChevronRight,
  ShieldCheck,
  X
} from 'lucide-react';

const PENDING_ORDER_KEY = 'anr_pending_payment_order';

const CheckoutPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isBuyNow = searchParams.get('mode') === 'buy_now';
  const {
    cartItems: contextCartItems,
    subtotal: contextSubtotal,
    totalItems: contextTotalItems,
    clearCart: contextClearCart,
    currentUser,
  } = useCart();

  const buyNowItems = React.useMemo(() => {
    if (!isBuyNow) return [];
    try {
      const raw = JSON.parse(sessionStorage.getItem('anr_buy_now_items') || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }, [isBuyNow]);

  const usingBuyNow = isBuyNow;
  const cartItems = usingBuyNow ? buyNowItems : contextCartItems;
  const subtotal = usingBuyNow
    ? buyNowItems.reduce((sum, it) => sum + ((Number(it.price) || 0) + (Number(it.embroidery?.price) || 0)) * (Number(it.quantity) || 1), 0)
    : contextSubtotal;
  const totalItems = usingBuyNow
    ? buyNowItems.reduce((sum, it) => sum + (Number(it.quantity) || 1), 0)
    : contextTotalItems;
  const clearCart = usingBuyNow
    ? () => { try { sessionStorage.removeItem('anr_buy_now_items'); } catch { /* ignore */ } }
    : contextClearCart;

  // Redirect if not logged in (Requirement #2)
  useEffect(() => {
    const loggedIn = currentUser || localStorage.getItem('anr_user');
    if (!loggedIn) {
      navigate('/login?redirect=/checkout');
    }
  }, [currentUser, navigate]);

  // Payment settings from Admin
  const [paymentSettings, setPaymentSettings] = useState({
    enableCod: true,
    enableOnline: true,
    razorpayKeyId: '',
    codMinimumOrder: 0,
    codMaximumOrder: 50000
  });

  // Form states
  const userObj = currentUser || (() => {
    try {
      return JSON.parse(localStorage.getItem('anr_user') || '{}');
    } catch {
      return {};
    }
  })();

  const [customerName, setCustomerName] = useState(userObj.name || '');
  // A signed-in customer carries `email` / `phone`; older saved sessions used a single `contact` field
  const [customerPhone, setCustomerPhone] = useState(
    userObj.phone || (userObj.contact?.match(/^\d+$/) ? userObj.contact : '')
  );
  const [customerEmail, setCustomerEmail] = useState(
    userObj.email || (userObj.contact?.includes('@') ? userObj.contact : '')
  );
  const [hospitalName, setHospitalName] = useState(userObj.hospital || '');

  // Address Book & Shipping Address
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState('new');
  const [saveToAddressBook, setSaveToAddressBook] = useState(true);
  const [addressLine, setAddressLine] = useState('');
  const [city, setCity] = useState('');
  const [district, setDistrict] = useState('');
  const [state, setState] = useState('');
  const [pincode, setPincode] = useState('');
  const [postcodeLoading, setPostcodeLoading] = useState(false);
  const [districtOptions, setDistrictOptions] = useState([]);
  const [cityOptions, setCityOptions] = useState([]);

  // Billing Address
  const [sameAsShipping, setSameAsShipping] = useState(true);
  const [billingName, setBillingName] = useState('');
  const [billingPhone, setBillingPhone] = useState('');
  const [billingAddressLine, setBillingAddressLine] = useState('');
  const [billingCity, setBillingCity] = useState('');
  const [billingDistrict, setBillingDistrict] = useState('');
  const [billingState, setBillingState] = useState('');
  const [billingPincode, setBillingPincode] = useState('');
  const [billingPostcodeLoading, setBillingPostcodeLoading] = useState(false);
  const [billingDistrictOptions, setBillingDistrictOptions] = useState([]);
  const [billingCityOptions, setBillingCityOptions] = useState([]);

  // GST Invoice
  const [needGstInvoice, setNeedGstInvoice] = useState(false);
  const [gstin, setGstin] = useState('');
  const [gstErrors, setGstErrors] = useState({ legalEntityName: '', gstin: '' });
  const [legalEntityName, setLegalEntityName] = useState('');

  // Payment Selection
  const customized = cartItems.some(item => Boolean(item.embroidery));
  const [selectedPayment, setPaymentMethod] = useState('ONLINE');
  const paymentMethod = customized ? 'ONLINE' : selectedPayment; // 'ONLINE' | 'COD'

  // Coupon
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [couponError, setCouponError] = useState('');
  const [availableCoupons, setAvailableCoupons] = useState([]);
  const visibleCoupons = availableCoupons.filter(c => !c.eligibleProductIds ||
    cartItems.some(item => c.eligibleProductIds.includes(Number(item.productId || item.id))));

  // Policy checkbox
  const [termsAccepted, setTermsAccepted] = useState(false);

  // 2-step checkout UI ('1' = Delivery Details, '2' = Payment & Review)
  const [checkoutStep, setCheckoutStep] = useState(1);

  // Submission state
  const [submitting, setSubmitting] = useState(false);
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Shiprocket delivery partner state (sorted lowest rate first)
  const [couriers, setCouriers] = useState([]);
  const [selectedCourier, setSelectedCourier] = useState(null);
  const [couriersLoading, setCouriersLoading] = useState(false);
  const [showCourierPicker, setShowCourierPicker] = useState(false);

  // Lock background page scroll & support Escape key when Delivery Partner modal is open
  useEffect(() => {
    if (!showCourierPicker) return undefined;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setShowCourierPicker(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
    };
  }, [showCourierPicker]);

  // An online order that was created but not paid yet (payment window closed / declined).
  // Pressing Pay again re-opens THIS order instead of creating a duplicate.
  const [pendingOrder, setPendingOrder] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem(PENDING_ORDER_KEY) || 'null');
    } catch {
      return null;
    }
  });
  const [payNotice, setPayNotice] = useState(null); // { tone: 'info' | 'error', text }
  const payNoticeRef = useRef(null);

  const rememberPendingOrder = (value) => {
    setPendingOrder(value);
    try {
      if (value) sessionStorage.setItem(PENDING_ORDER_KEY, JSON.stringify(value));
      else sessionStorage.removeItem(PENDING_ORDER_KEY);
    } catch {
      // Session storage can be blocked; the order is still remembered for this page view
    }
  };

  const showPayNotice = (tone, text) => {
    setPayNotice({ tone, text });
    // The Pay button sits at the bottom of a long form: bring the message into view
    requestAnimationFrame(() => payNoticeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  };

  const applySavedAddress = (addr) => {
    if (!addr) return;
    setSelectedAddressId(addr.id);
    if (addr.name) setCustomerName(addr.name);
    if (addr.phone) setCustomerPhone(String(addr.phone).replace(/\D/g, '').slice(-10));
    const line = [addr.address, addr.addressLine2, addr.landmark].filter(Boolean).join(', ');
    setAddressLine(line || addr.address || '');
    setCity(addr.city || '');
    setState(addr.state || '');
    setPincode(String(addr.pincode || '').replace(/\D/g, '').slice(0, 6));
  };

  // Load saved Address Book for signed-in customers
  useEffect(() => {
    if (!currentUser) return;
    let cancelled = false;
    fetchAddressesApi()
      .then((list) => {
        if (cancelled || !Array.isArray(list) || list.length === 0) return;
        setSavedAddresses(list);
        const preferred = list.find((a) => a.isDefault) || list[0];
        if (preferred) {
          applySavedAddress(preferred);
        }
      })
      .catch(() => null);
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id]);

  // Load payment settings
  useEffect(() => {
    fetchSetting('payment')
      .then((data) => {
        if (data) {
          setPaymentSettings(data);
          if (!data.enableOnline && data.enableCod) setPaymentMethod('COD');
          if (!data.enableCod) {
            setPaymentMethod('ONLINE');
          }
        }
      })
      .catch(() => null)
      .finally(() => {
        setLoadingSettings(false);
      });
  }, []);

  // Load active public coupons for Available Offers strip
  useEffect(() => {
    let cancelled = false;
    fetchAvailableCoupons()
      .then((list) => {
        if (!cancelled) setAvailableCoupons(list);
      })
      .catch(() => null);
    return () => { cancelled = true; };
  }, []);

  // Calculate discounts (supports both admin schema type/value and calculated server discountAmount)
  const discountAmount = appliedCoupon ? (
    appliedCoupon.calculatedDiscount !== undefined
      ? Math.min(subtotal, Number(appliedCoupon.calculatedDiscount) || 0)
      : (appliedCoupon.type || appliedCoupon.discountType) === 'PERCENT'
        ? Math.min(
            Math.round((subtotal * Number(appliedCoupon.value ?? appliedCoupon.discountValue ?? 0)) / 100),
            Number(appliedCoupon.maxDiscount || Infinity)
          )
        : Math.min(subtotal, Number(appliedCoupon.value ?? appliedCoupon.discountValue ?? 0))
  ) : 0;

  // Fetch live Shiprocket couriers whenever a valid 6-digit pincode or payment method changes
  useEffect(() => {
    const cleanPin = String(pincode || '').replace(/\D/g, '');
    if (!/^[1-9]\d{5}$/.test(cleanPin)) {
      setCouriers([]);
      setSelectedCourier(null);
      return;
    }
    let cancelled = false;
    setCouriersLoading(true);
    const totalWeight = cartItems.reduce((sum, item) => {
      const qty = Number(item.quantity) || 1;
      const itemWeight = Number(item.weight ?? item.product?.weight);
      const unitWeight = Number.isFinite(itemWeight) && itemWeight > 0 ? itemWeight : 0.4;
      return sum + unitWeight * qty;
    }, 0);
    const weight = Math.round(Math.max(0.1, totalWeight || 0.4) * 100) / 100;
    checkPincodeServiceability(cleanPin, { cod: paymentMethod === 'COD', weight })
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res?.couriers)
          ? [...res.couriers].sort((a, b) => (Number(a.rate) || 9999) - (Number(b.rate) || 9999))
          : [];
        setCouriers(list);
        setSelectedCourier((prev) => {
          if (prev && list.some((c) => String(c.id) === String(prev.id))) {
            return list.find((c) => String(c.id) === String(prev.id)) || list[0] || null;
          }
          return list[0] || null;
        });
      })
      .catch(() => {
        if (!cancelled) {
          setCouriers([]);
          setSelectedCourier(null);
        }
      })
      .finally(() => {
        if (!cancelled) setCouriersLoading(false);
      });
    return () => { cancelled = true; };
  }, [pincode, paymentMethod, cartItems]);

  // Auto-fill State, District & City from Shiprocket API when shipping 6-digit pincode is entered
  useEffect(() => {
    const cleanPin = String(pincode || '').replace(/\D/g, '');
    if (!/^[1-9]\d{5}$/.test(cleanPin)) return undefined;
    let cancelled = false;
    setPostcodeLoading(true);
    fetchShiprocketPostcodeDetails(cleanPin)
      .then((res) => {
        if (cancelled || !res?.success) return;
        const nextDistricts = Array.isArray(res.districts) && res.districts.length > 0
          ? res.districts
          : res.district ? [res.district] : [];
        const nextCities = Array.isArray(res.cities) && res.cities.length > 0
          ? res.cities
          : res.city ? [res.city] : [];
        setDistrictOptions(nextDistricts);
        setCityOptions(nextCities);
        if (res.state) setState(res.state);
        if (res.district || nextDistricts[0]) setDistrict(res.district || nextDistricts[0]);
        if (res.city || nextCities[0]) setCity(res.city || nextCities[0]);
      })
      .finally(() => {
        if (!cancelled) setPostcodeLoading(false);
      });
    return () => { cancelled = true; };
  }, [pincode]);

  // Auto-fill Billing State, District & City from Shiprocket API when billing 6-digit pincode is entered
  useEffect(() => {
    if (sameAsShipping) return undefined;
    const cleanPin = String(billingPincode || '').replace(/\D/g, '');
    if (!/^[1-9]\d{5}$/.test(cleanPin)) return undefined;
    let cancelled = false;
    setBillingPostcodeLoading(true);
    fetchShiprocketPostcodeDetails(cleanPin)
      .then((res) => {
        if (cancelled || !res?.success) return;
        const nextDistricts = Array.isArray(res.districts) && res.districts.length > 0
          ? res.districts
          : res.district ? [res.district] : [];
        const nextCities = Array.isArray(res.cities) && res.cities.length > 0
          ? res.cities
          : res.city ? [res.city] : [];
        setBillingDistrictOptions(nextDistricts);
        setBillingCityOptions(nextCities);
        if (res.state) setBillingState(res.state);
        if (res.district || nextDistricts[0]) setBillingDistrict(res.district || nextDistricts[0]);
        if (res.city || nextCities[0]) setBillingCity(res.city || nextCities[0]);
      })
      .finally(() => {
        if (!cancelled) setBillingPostcodeLoading(false);
      });
    return () => { cancelled = true; };
  }, [billingPincode, sameAsShipping]);

  const hasValidPincode = /^[1-9]\d{5}$/.test(String(pincode || '').replace(/\D/g, ''));

  // Same delivery rule the server applies when it creates the order
  // Do NOT show ₹99 before a valid 6-digit pincode is entered
  const shippingCharge = subtotal <= 0 || !hasValidPincode
    ? 0
    : (selectedCourier && Number(selectedCourier.rate) > 0
        ? Math.round(Number(selectedCourier.rate))
        : (couriersLoading ? 0 : getShippingCharge(subtotal, appliedCoupon)));
  const [liveGstMap, setLiveGstMap] = useState({});
  const cartProductKey = cartItems.map((it) => `${it.id}:${it.variantId || ''}:${it.slug || ''}`).join('|');

  // Sync live gstRate & gstType from server so cart items added earlier never miss exclusive GST
  useEffect(() => {
    if (!cartItems.length) {
      setLiveGstMap({});
      return;
    }
    let cancelled = false;
    const uniqueTargets = [];
    const seen = new Set();
    for (const it of cartItems) {
      const k = String(it.id);
      if (!seen.has(k)) {
        seen.add(k);
        uniqueTargets.push({ id: it.id, slug: it.slug || String(it.id) });
      }
    }
    Promise.all(
      uniqueTargets.map((t) =>
        fetchProductBySlug(t.slug)
          .then((prod) => (prod ? { id: t.id, prod } : null))
          .catch(() => null)
      )
    ).then((rows) => {
      if (cancelled) return;
      const next = {};
      for (const r of rows) {
        if (!r?.prod) continue;
        next[String(r.id)] = {
          gstType: r.prod.gstType === 'exclusive' ? 'exclusive' : 'inclusive',
          gstRate: r.prod.gstRate || '0%',
          variants: Array.isArray(r.prod.variants) ? r.prod.variants : [],
        };
      }
      setLiveGstMap(next);
    });
    return () => {
      cancelled = true;
    };
  }, [cartProductKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const gstSummary = React.useMemo(() => {
    let exclusiveGstAmount = 0;
    let inclusiveGstAmount = 0;
    let hasExclusive = false;
    let hasInclusive = false;
    const exclusiveRates = new Set();

    for (const item of cartItems) {
      const qty = Number(item.quantity) || 1;
      const itemLineTotal = (Number(item.price) + (usingBuyNow ? Number(item.embroidery?.price || 0) : 0)) * qty;
      const base = appliedCoupon?.discountBase ?? subtotal;
      const eligible = !appliedCoupon?.discountedProducts || appliedCoupon.discountedProducts.includes(Number(item.productId || item.id));
      const itemDiscount = eligible && base > 0 ? (discountAmount * itemLineTotal) / base : 0;
      const itemTaxable = Math.max(0, itemLineTotal - itemDiscount);

      const live = liveGstMap[String(item.id)];
      const liveVariant = live?.variants?.find((v) => String(v.id) === String(item.variantId));
      const rawGst = liveVariant?.gstRate ?? live?.gstRate ?? item.gstRate ?? item.product?.gstRate ?? '0%';
      const parsedRate = parseFloat(String(rawGst).replace(/[^0-9.]/g, ''));
      const rate = Number.isFinite(parsedRate) ? parsedRate : 0;
      const resolvedType = live?.gstType ?? item.gstType ?? item.product?.gstType ?? 'inclusive';
      const isExclusive = String(resolvedType).toLowerCase() === 'exclusive';

      if (isExclusive && rate > 0) {
        hasExclusive = true;
        exclusiveRates.add(rate);
        exclusiveGstAmount += Math.round((itemTaxable * rate) / 100);
      } else {
        hasInclusive = true;
        if (rate > 0) {
          inclusiveGstAmount += Math.round((itemTaxable * rate) / (100 + rate));
        }
      }
    }

    return {
      exclusiveGstAmount,
      inclusiveGstAmount,
      hasExclusive,
      hasInclusive,
      exclusiveRates: Array.from(exclusiveRates).sort((a, b) => a - b),
    };
  }, [cartItems, subtotal, discountAmount, liveGstMap, appliedCoupon, usingBuyNow]);

  const finalPayable = Math.max(0, subtotal - discountAmount) + shippingCharge + gstSummary.exclusiveGstAmount;
  const codMin = Number(paymentSettings.codMinimumOrder ?? 0);
  const codMax = Number(paymentSettings.codMaximumOrder ?? 50000);
  const payable = Math.round(finalPayable);
  const codIssue = customized ? 'Customized embroidery orders require online payment.'
    : !paymentSettings.enableCod ? 'Cash on delivery is unavailable.'
    : payable < codMin ? 'Cash on delivery requires a minimum total of INR ' + codMin + '.'
    : codMax > 0 && payable > codMax ? 'Cash on delivery is available up to INR ' + codMax + '.' : '';
  const paymentIssue = paymentMethod === 'COD' ? codIssue
    : !paymentSettings.enableOnline ? 'Online payment is unavailable.' : '';


  const applyPromoCode = async (rawCode) => {
    const trimmed = String(rawCode || '').trim().toUpperCase();
    setCouponError('');
    if (!trimmed) return;
    setCouponCode(trimmed);

    try {
      const res = await validateCouponApi(trimmed, subtotal, totalItems, usingBuyNow
        ? cartItems.map(item => ({...item, price:Number(item.price) + Number(item.embroidery?.price || 0)}))
        : cartItems);
      if (res?.valid && res?.coupon) {
        setAppliedCoupon({
          ...res.coupon,
          calculatedDiscount: res.discountAmount,
          discountBase: res.discountBase,
          discountedProducts: res.discountedProducts,
        });
      } else {
        setAppliedCoupon(null);
        setCouponError(res?.message || 'Invalid or expired coupon voucher code');
      }
    } catch (err) {
      setAppliedCoupon(null);
      setCouponError(err?.message || 'Invalid or expired coupon voucher code');
    }
  };

  useEffect(() => {
    if (usingBuyNow) return;
    const code = sessionStorage.getItem('cartCoupon');
    if (code) {
      sessionStorage.removeItem('cartCoupon');
      applyPromoCode(code);
    }
  }, [usingBuyNow]);

  const handleApplyCoupon = (e) => {
    e.preventDefault();
    applyPromoCode(couponCode);
  };

  const validateDeliveryStep = () => {
    setErrorMsg('');
    if (!customerName.trim() || !customerPhone.trim() || !addressLine.trim() || !city.trim() || !state.trim() || !pincode.trim()) {
      setErrorMsg('Please complete all required delivery address fields.');
      return false;
    }
    const phoneCheck = validateIndianPhone(customerPhone);
    if (!phoneCheck.isValid) {
      setErrorMsg(phoneCheck.message);
      return false;
    }
    if (!/^[1-9]\d{5}$/.test(pincode.trim())) {
      setErrorMsg('Please enter a valid 6-digit PIN code.');
      return false;
    }
    if (!EMAIL_PATTERN.test(customerEmail.trim())) {
      setErrorMsg('Please enter a valid email address for your order updates and invoice.');
      return false;
    }
    if (!sameAsShipping) {
      if (!billingName.trim() || !billingAddressLine.trim() || !billingCity.trim() || !billingState.trim() || !billingPincode.trim()) {
        setErrorMsg('Please complete all required billing address fields.');
        return false;
      }
      const bPhoneCheck = validateIndianPhone(billingPhone);
      if (!bPhoneCheck.isValid) {
        setErrorMsg(`Billing: ${bPhoneCheck.message}`);
        return false;
      }
      if (!/^[1-9]\d{5}$/.test(billingPincode.trim())) {
        setErrorMsg('Please enter a valid 6-digit billing PIN code.');
        return false;
      }
    }
    if (needGstInvoice) {
      const nextGstErrors = { legalEntityName: '', gstin: '' };
      const cleanEntity = legalEntityName.trim();
      if (!cleanEntity || cleanEntity.length < 2) {
        nextGstErrors.legalEntityName = 'Enter the Registered Legal Entity Name (min 2 characters).';
      }
      const gstinErr = validateGstin(gstin, { required: true });
      if (gstinErr) {
        nextGstErrors.gstin = gstinErr;
      }
      setGstErrors(nextGstErrors);
      if (nextGstErrors.legalEntityName || nextGstErrors.gstin) {
        setErrorMsg(nextGstErrors.legalEntityName || nextGstErrors.gstin);
        return false;
      }
    } else if (gstErrors.legalEntityName || gstErrors.gstin) {
      setGstErrors({ legalEntityName: '', gstin: '' });
    }
    return true;
  };

  const handleContinueToPayment = () => {
    if (!validateDeliveryStep()) return;
    setCheckoutStep(2);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    if (submitting || loadingSettings || couriersLoading) return;
    if (paymentIssue) {
      setErrorMsg(paymentIssue);
      return;
    }
    setErrorMsg('');
    setPayNotice(null);

    if (!termsAccepted) {
      setErrorMsg('Please accept the Terms & Conditions to continue.');
      return;
    }

    if (!validateDeliveryStep()) {
      setCheckoutStep(1);
      return;
    }

    setSubmitting(true);

    const shippingAddress = {
      name: customerName.trim(),
      phone: customerPhone.trim(),
      email: customerEmail.trim(),
      hospitalName: hospitalName.trim(),
      addressLine: addressLine.trim(),
      addressLine1: addressLine.trim(),
      city: city.trim(),
      district: district.trim(),
      state: state.trim(),
      pincode: pincode.trim(),
      postalCode: pincode.trim(),
    };

    const baseBilling = sameAsShipping
      ? shippingAddress
      : {
          name: billingName.trim(),
          phone: billingPhone.trim(),
          email: customerEmail.trim(),
          addressLine: billingAddressLine.trim(),
          addressLine1: billingAddressLine.trim(),
          city: billingCity.trim(),
          district: billingDistrict.trim(),
          state: billingState.trim(),
          pincode: billingPincode.trim(),
          postalCode: billingPincode.trim(),
        };

    const billingAddress = needGstInvoice
      ? {
          ...baseBilling,
          legalEntityName: legalEntityName.trim(),
          gstin: gstin.trim().toUpperCase(),
        }
      : baseBilling;

    // Best-effort save new address to customer's Address Book
    if (currentUser && selectedAddressId === 'new' && saveToAddressBook) {
      createAddressApi({
        label: hospitalName.trim() ? 'Hospital' : 'Home',
        name: customerName.trim(),
        phone: customerPhone.trim(),
        address: addressLine.trim(),
        city: city.trim(),
        state: state.trim(),
        pincode: pincode.trim(),
        isDefault: savedAddresses.length === 0,
      })
        .then((created) => {
          if (created?.id) {
            setSavedAddresses((prev) => [created, ...prev]);
            setSelectedAddressId(created.id);
          }
        })
        .catch(() => null);
    }

    const orderPayload = {
      shippingAddress,
      billingAddress,
      items: cartItems.map((item) => ({
        productId: item.productId || item.id,
        variantId: item.variantId || null,
        name: item.name,
        color: formatColorLabel(item.color),
        size: item.size,
        pocket: item.pocket || null,
        quantity: item.quantity,
        price: item.price,
        image: item.image || item.productImage || null,
        productImage: item.image || item.productImage || null,
        embroidery: item.embroidery || null,
      })),
      paymentMethod,
      selectedCourierId: selectedCourier?.id || null,
      couponCode: appliedCoupon?.code || null,
      notes: hospitalName.trim() ? `Facility: ${hospitalName.trim()}` : 'Storefront Direct Order',
    };

    // Anything that changes what is being bought or where it goes makes it a different order
    const fingerprint = JSON.stringify({
      items: orderPayload.items.map((i) => [i.productId, i.variantId, i.size, i.color, i.pocket, i.quantity, i.embroidery]),
      coupon: orderPayload.couponCode,
      shippingAddress,
      billingAddress,
      courierId: selectedCourier?.id || null,
      total: finalPayable,
    });

    try {
      let orderId = null;
      let orderSnapshot = null;

      if (paymentMethod === 'ONLINE' && pendingOrder && pendingOrder.fingerprint === fingerprint) {
        orderId = pendingOrder.id;
        orderSnapshot = pendingOrder.order || { id: pendingOrder.id, orderNumber: pendingOrder.orderNumber };
      } else {
        const res = await createCheckoutOrder(orderPayload);
        orderSnapshot = res?.order;
        orderId = orderSnapshot?.id;
        if (!orderId) {
          throw new Error('Order could not be confirmed by the server. Please try again.');
        }
      }

      if (paymentMethod === 'COD') {
        rememberPendingOrder(null);
        clearCart();
        navigate(`/order-success/${orderId}`, {
          replace: true,
          state: { order: orderSnapshot },
        });
        return;
      }

      // Online payment (Razorpay). The order now exists; keep hold of it until it is paid.
      rememberPendingOrder({ id: orderId, orderNumber: orderSnapshot?.orderNumber, fingerprint, order: orderSnapshot });

      const result = await payForOrder({
        orderId,
        prefill: { name: customerName.trim(), email: customerEmail.trim(), contact: customerPhone.trim() },
      });

      if (result.status === PAYMENT_OUTCOME.PAID) {
        rememberPendingOrder(null);
        clearCart();
        navigate(`/order-success/${orderId}`, {
          replace: true,
          state: { order: { ...orderSnapshot, paymentStatus: 'PAID', status: 'PAID' } },
        });
        return;
      }

      if (result.status === PAYMENT_OUTCOME.REFUNDING) {
        // Money was taken but the order could not go ahead: nothing left to retry here
        rememberPendingOrder(null);
        showPayNotice('error', result.message);
        return;
      }

      if (result.expired) {
        // The unpaid order timed out: the next press of Pay places a fresh one
        rememberPendingOrder(null);
        showPayNotice('error', 'That order timed out before it was paid. Press Pay again to place it afresh.');
        return;
      }

      showPayNotice(result.status === PAYMENT_OUTCOME.DISMISSED ? 'info' : 'error', result.message);
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to place your order right now. Please try again.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSubmitting(false);
    }
  };

  const hasRetryableOrder = paymentMethod === 'ONLINE' && Boolean(pendingOrder);

  if (cartItems.length === 0) {
    return (
      <Layout>
        <div className="py-24 text-center max-w-md mx-auto px-4 space-y-4">
          <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center mx-auto text-slate-400">
            <ShoppingBag className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-black text-slate-900">Your Cart is Empty</h2>
          <p className="text-xs text-slate-500">Add medical scrub suits or consultation coats before proceeding to checkout.</p>
          <Link to="/" className="inline-block px-6 py-3 rounded-xl bg-[#1A175A] text-white text-xs font-bold">
            Shop Scrubs & Coats
          </Link>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <Breadcrumbs items={[{ label: 'Cart', href: '/cart' }, { label: 'Checkout' }]} />

      <section
        className="py-6 sm:py-10 bg-[#F8FAFC] min-h-screen font-sans"
        style={{
          backgroundImage: `linear-gradient(rgba(248, 250, 252, 0.25), rgba(248, 250, 252, 0.25)), url(${abstractBg})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundAttachment: 'fixed',
        }}
      >
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
          {/* Top 2-Step Checkout Header Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-5 mb-6 border-b border-slate-200/80">
            <div className="flex items-center gap-3 sm:gap-5">
              <button
                type="button"
                onClick={() => setCheckoutStep(1)}
                className="flex items-center gap-2 text-xs sm:text-sm font-semibold cursor-pointer"
              >
                <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                  checkoutStep === 1 ? 'bg-[#1A175A] text-white' : 'bg-emerald-600 text-white'
                }`}>
                  {checkoutStep > 1 ? <Check className="w-3.5 h-3.5" /> : '1'}
                </span>
                <span className={checkoutStep === 1 ? 'text-slate-900 font-bold' : 'text-slate-600'}>
                  Delivery Details
                </span>
              </button>

              <span className="h-px w-8 sm:w-14 bg-slate-300" />

              <button
                type="button"
                onClick={() => { if (checkoutStep === 2 || validateDeliveryStep()) setCheckoutStep(2); }}
                className="flex items-center gap-2 text-xs sm:text-sm font-semibold cursor-pointer"
              >
                <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                  checkoutStep === 2 ? 'bg-[#1A175A] text-white' : 'bg-slate-200 text-slate-600'
                }`}>
                  2
                </span>
                <span className={checkoutStep === 2 ? 'text-slate-900 font-bold' : 'text-slate-400'}>
                  Payment &amp; Review
                </span>
              </button>
            </div>

            <Link
              to="/cart"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs hover:border-[#1A175A] transition-colors"
            >
              <ShoppingBag className="w-3.5 h-3.5 text-[#1A175A]" />
              <span>Bag</span>
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#1A175A] px-1.5 text-[10px] font-bold text-white">
                {totalItems}
              </span>
            </Link>
          </div>

          {errorMsg && (
            <div className="mb-6 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2.5">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left 7 Cols */}
            <div className="lg:col-span-7 space-y-5">
              {checkoutStep === 1 ? (
                <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200/90 shadow-sm space-y-5">
                  <div>
                    <h1 className="font-serif text-2xl sm:text-3xl font-bold text-slate-900">
                      Shipping / Delivery Address
                    </h1>
                    <p className="text-sm text-slate-500 mt-1">
                      Enter the address where you want your orders delivered.
                    </p>
                  </div>

                  {/* Saved Address Book Picker */}
                  {savedAddresses.length > 0 && (
                    <div className="space-y-3 pt-1">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                          <MapPin className="w-4 h-4 text-[#1A175A]" />
                          <span>Select Delivery Address</span>
                        </p>
                        <Link to="/account?tab=addresses" className="text-xs font-semibold text-[#1A175A] hover:underline">
                          Manage Address Book
                        </Link>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        {savedAddresses.map((addr) => {
                          const isSelected = selectedAddressId === addr.id;
                          return (
                            <div
                              key={addr.id}
                              role="button"
                              tabIndex={0}
                              onClick={() => applySavedAddress(addr)}
                              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); applySavedAddress(addr); } }}
                              className={`text-left rounded-2xl border p-4 sm:p-5 transition-all cursor-pointer ${
                                isSelected
                                  ? 'border-[#1A175A] bg-[#1A175A]/[0.03] ring-1 ring-[#1A175A]'
                                  : 'border-slate-200 bg-white hover:border-slate-300'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 mb-2.5">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                                    isSelected ? 'border-[#1A175A]' : 'border-slate-300'
                                  }`}>
                                    {isSelected && <span className="h-2 w-2 rounded-full bg-[#1A175A]" />}
                                  </span>
                                  <span className="text-sm font-bold text-slate-900 truncate">{addr.label || 'Saved'}</span>
                                  {addr.isDefault && (
                                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                                      Default
                                    </span>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    applySavedAddress(addr);
                                    setSelectedAddressId('new');
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:border-[#1A175A] hover:text-[#1A175A]"
                                >
                                  <Pencil className="w-3 h-3" />
                                  <span>Edit</span>
                                </button>
                              </div>
                              <p className="text-sm font-bold text-slate-900 truncate">{addr.name}</p>
                              <p className="text-xs sm:text-[13px] text-slate-600 mt-1 line-clamp-2 leading-relaxed">
                                {addr.address}, {addr.city}, {addr.state}, {addr.pincode}
                              </p>
                              <p className="text-xs sm:text-[13px] text-slate-500 mt-1.5">
                                India • {addr.phone}
                              </p>
                            </div>
                          );
                        })}

                        <button
                          type="button"
                          onClick={() => {
                            setSelectedAddressId('new');
                            setAddressLine('');
                            setCity('');
                            setState('');
                            setPincode('');
                          }}
                          className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed p-5 text-center transition-colors cursor-pointer min-h-[130px] ${
                            selectedAddressId === 'new'
                              ? 'border-[#1A175A] bg-[#1A175A]/[0.03] text-[#1A175A]'
                              : 'border-slate-300 text-slate-600 hover:border-[#1A175A] hover:text-[#1A175A]'
                          }`}
                        >
                          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-700">
                            <Plus className="w-4 h-4" />
                          </span>
                          <span className="text-sm font-bold mt-1">Use a new address</span>
                          <span className="text-xs text-slate-400">Enter different address details below</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {(savedAddresses.length === 0 || selectedAddressId === 'new') && (
                    <>
                      {/* Full Name & Mobile Number */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                        Full Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={customerName}
                        onChange={e => setCustomerName(e.target.value)}
                        placeholder="Dr. Arjun Mehta"
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:border-[#1A175A] focus:outline-none focus:ring-2 focus:ring-[#1A175A]/15"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                        Mobile Number (India only) <span className="text-rose-500">*</span>
                      </label>
                      <div className="flex items-center overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:border-[#1A175A] focus-within:ring-2 focus-within:ring-[#1A175A]/15">
                        <span className="shrink-0 whitespace-nowrap px-3 py-2.5 text-sm font-semibold text-slate-500 bg-slate-50 border-r border-slate-200 select-none">
                          IN +91
                        </span>
                        <input
                          type="tel"
                          inputMode="numeric"
                          maxLength={10}
                          required
                          value={customerPhone}
                          onChange={e => setCustomerPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                          placeholder="98765 43210"
                          className="w-full px-3 py-2.5 text-sm bg-transparent focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Email Address */}
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Email Address <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="email"
                      required
                      value={customerEmail}
                      onChange={e => setCustomerEmail(e.target.value)}
                      placeholder="doctor@hospital.com"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:border-[#1A175A] focus:outline-none focus:ring-2 focus:ring-[#1A175A]/15"
                    />
                  </div>

                  {/* Street Address */}
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Street Address / House No. / Flat <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={addressLine}
                      onChange={e => { setAddressLine(e.target.value); if (selectedAddressId !== 'new') setSelectedAddressId('new'); }}
                      placeholder="Flat / House no., building, street or locality"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:border-[#1A175A] focus:outline-none focus:ring-2 focus:ring-[#1A175A]/15"
                    />
                  </div>

                  {/* State & District */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                        State <span className="text-rose-500">*</span>
                      </label>
                      <SearchableSelect
                        value={state}
                        onChange={(val) => {
                          if (val !== state) {
                            setDistrict('');
                            setCity('');
                            setDistrictOptions([]);
                            setCityOptions([]);
                          }
                          setState(val);
                          if (selectedAddressId !== 'new') setSelectedAddressId('new');
                        }}
                        options={[state, ...INDIAN_STATES]}
                        placeholder="Select State"
                        searchPlaceholder="Search state..."
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                        District <span className="text-rose-500">*</span>
                      </label>
                      <SearchableSelect
                        value={district}
                        onChange={(val) => {
                          setDistrict(val);
                          if (!city) setCity(val);
                          if (selectedAddressId !== 'new') setSelectedAddressId('new');
                        }}
                        options={[district, ...districtOptions, ...getDistrictsForState(state), city]}
                        placeholder={postcodeLoading ? 'Loading...' : 'Select District'}
                        searchPlaceholder="Search district..."
                        disabled={!state && districtOptions.length === 0 && !district}
                        disabledText="Select State or enter Pincode"
                      />
                    </div>
                  </div>

                  {/* City & Pincode (Pincode right before Country) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                        City <span className="text-rose-500">*</span>
                      </label>
                      <SearchableSelect
                        value={city}
                        onChange={(val) => {
                          setCity(val);
                          if (selectedAddressId !== 'new') setSelectedAddressId('new');
                        }}
                        options={[city, ...cityOptions, district, ...getDistrictsForState(state)]}
                        placeholder={postcodeLoading ? 'Loading...' : 'Select City'}
                        searchPlaceholder="Search city..."
                        disabled={!state && cityOptions.length === 0 && !city}
                        disabledText="Select State or enter Pincode"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                        Pincode <span className="text-rose-500">*</span>
                        {postcodeLoading && <span className="ml-2 text-xs font-normal text-slate-500">Fetching via Shiprocket...</span>}
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        value={pincode}
                        onChange={e => { setPincode(e.target.value.replace(/\D/g, '').slice(0, 6)); if (selectedAddressId !== 'new') setSelectedAddressId('new'); }}
                        placeholder="6 digits (e.g. 560070)"
                        className="w-full h-11 px-3.5 text-sm bg-white border border-slate-300 rounded-xl focus:border-[#1A175A] focus:outline-none focus:ring-2 focus:ring-[#1A175A]/15"
                      />
                    </div>
                  </div>

                  {/* Country */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                        Country
                      </label>
                      <input
                        type="text"
                        value="India"
                        readOnly
                        disabled
                        className="w-full h-11 px-3.5 text-sm bg-slate-50 text-slate-600 border border-slate-200 rounded-xl"
                      />
                    </div>
                  </div>

                    {currentUser && selectedAddressId === 'new' && (
                      <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={saveToAddressBook}
                          onChange={(e) => setSaveToAddressBook(e.target.checked)}
                          className="w-4 h-4 accent-[#1A175A] rounded"
                        />
                        <span>Save this address for future orders</span>
                      </label>
                    )}
                    </>
                  )}

                  {/* Billing Address & GST Checkboxes */}
                  <div className="space-y-3 pt-2 border-t border-slate-100">

                    <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sameAsShipping}
                        onChange={e => setSameAsShipping(e.target.checked)}
                        className="w-4 h-4 accent-[#1A175A] rounded"
                      />
                      <span>Billing address is the same as shipping address</span>
                    </label>

                    {!sameAsShipping && (
                      <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-5 sm:p-6 space-y-4 mt-2">
                        <h3 className="text-base font-bold text-[#1A175A]">Billing Address</h3>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                              Full Name <span className="text-rose-500">*</span>
                            </label>
                            <input
                              type="text"
                              required
                              value={billingName}
                              onChange={e => setBillingName(e.target.value)}
                              placeholder="Full name or accounts desk"
                              className="w-full h-11 px-3.5 text-sm bg-white border border-slate-300 rounded-xl focus:border-[#1A175A] focus:outline-none focus:ring-2 focus:ring-[#1A175A]/15"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                              Mobile Number <span className="text-rose-500">*</span>
                            </label>
                            <div className="flex items-center h-11 overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:border-[#1A175A] focus-within:ring-2 focus-within:ring-[#1A175A]/15">
                              <span className="inline-flex items-center shrink-0 whitespace-nowrap px-3 h-full text-sm font-semibold text-slate-500 bg-slate-100 border-r border-slate-200 select-none">
                                IN +91
                              </span>
                              <input
                                type="tel"
                                inputMode="numeric"
                                maxLength={10}
                                required
                                value={billingPhone}
                                onChange={e => setBillingPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                                placeholder="9876543210"
                                className="w-full h-full px-3.5 text-sm bg-transparent focus:outline-none"
                              />
                            </div>
                          </div>
                        </div>

                        <div>
                          <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                            Street Address / House No. / Flat <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="text"
                            required
                            value={billingAddressLine}
                            onChange={e => setBillingAddressLine(e.target.value)}
                            placeholder="Billing building, street, floor"
                            className="w-full h-11 px-3.5 text-sm bg-white border border-slate-300 rounded-xl focus:border-[#1A175A] focus:outline-none focus:ring-2 focus:ring-[#1A175A]/15"
                          />
                        </div>

                        {/* Billing State & District */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                              State <span className="text-rose-500">*</span>
                            </label>
                            <SearchableSelect
                              value={billingState}
                              onChange={(val) => {
                                if (val !== billingState) {
                                  setBillingDistrict('');
                                  setBillingCity('');
                                  setBillingDistrictOptions([]);
                                  setBillingCityOptions([]);
                                }
                                setBillingState(val);
                              }}
                              options={[billingState, ...INDIAN_STATES]}
                              placeholder="Select State"
                              searchPlaceholder="Search state..."
                            />
                          </div>

                          <div>
                            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                              District <span className="text-rose-500">*</span>
                            </label>
                            <SearchableSelect
                              value={billingDistrict}
                              onChange={(val) => {
                                setBillingDistrict(val);
                                if (!billingCity) setBillingCity(val);
                              }}
                              options={[billingDistrict, ...billingDistrictOptions, ...getDistrictsForState(billingState), billingCity]}
                              placeholder={billingPostcodeLoading ? 'Loading...' : 'Select District'}
                              searchPlaceholder="Search district..."
                              disabled={!billingState && billingDistrictOptions.length === 0 && !billingDistrict}
                              disabledText="Select State or enter Pincode"
                            />
                          </div>
                        </div>

                        {/* Billing City & Pincode (Pincode right before Country) */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                              City <span className="text-rose-500">*</span>
                            </label>
                            <SearchableSelect
                              value={billingCity}
                              onChange={setBillingCity}
                              options={[billingCity, ...billingCityOptions, billingDistrict, ...getDistrictsForState(billingState)]}
                              placeholder={billingPostcodeLoading ? 'Loading...' : 'Select City'}
                              searchPlaceholder="Search city..."
                              disabled={!billingState && billingCityOptions.length === 0 && !billingCity}
                              disabledText="Select State or enter Pincode"
                            />
                          </div>

                          <div>
                            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                              Pincode <span className="text-rose-500">*</span>
                              {billingPostcodeLoading && <span className="ml-2 text-xs font-normal text-slate-500">Fetching via Shiprocket...</span>}
                            </label>
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={6}
                              required
                              value={billingPincode}
                              onChange={e => setBillingPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                              placeholder="6 digits (e.g. 560070)"
                              className="w-full h-11 px-3.5 text-sm bg-white border border-slate-300 rounded-xl focus:border-[#1A175A] focus:outline-none focus:ring-2 focus:ring-[#1A175A]/15"
                            />
                          </div>
                        </div>

                        {/* Billing Country */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                              Country
                            </label>
                            <input
                              type="text"
                              value="India"
                              readOnly
                              disabled
                              className="w-full h-11 px-3.5 text-sm bg-slate-100 text-slate-600 border border-slate-200 rounded-xl"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={needGstInvoice}
                        onChange={e => {
                          const checked = e.target.checked;
                          setNeedGstInvoice(checked);
                          if (!checked) setGstErrors({ legalEntityName: '', gstin: '' });
                        }}
                        className="w-4 h-4 accent-[#1A175A] rounded"
                      />
                      <span>Require Official GST Tax Invoice</span>
                    </label>

                    {needGstInvoice && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                        <div>
                          <input
                            type="text"
                            maxLength={120}
                            value={legalEntityName}
                            onChange={e => {
                              setLegalEntityName(e.target.value);
                              if (gstErrors.legalEntityName) setGstErrors(prev => ({ ...prev, legalEntityName: '' }));
                            }}
                            onBlur={() => {
                              const clean = legalEntityName.trim();
                              if (!clean || clean.length < 2) {
                                setGstErrors(prev => ({ ...prev, legalEntityName: 'Enter the Registered Legal Entity Name (min 2 characters).' }));
                              }
                            }}
                            placeholder="Registered Legal Entity Name *"
                            className={`w-full px-3 py-2 text-xs bg-slate-50 border rounded-lg ${
                              gstErrors.legalEntityName ? 'border-red-400 focus:outline-red-500' : 'border-slate-300'
                            }`}
                          />
                          {gstErrors.legalEntityName && (
                            <p className="mt-1 text-[11px] font-medium text-red-600">{gstErrors.legalEntityName}</p>
                          )}
                        </div>
                        <div>
                          <input
                            type="text"
                            maxLength={15}
                            value={gstin}
                            onChange={e => {
                              setGstin(sanitizeGstinInput(e.target.value));
                              if (gstErrors.gstin) setGstErrors(prev => ({ ...prev, gstin: '' }));
                            }}
                            onBlur={() => {
                              const err = validateGstin(gstin, { required: true });
                              if (err) setGstErrors(prev => ({ ...prev, gstin: err }));
                            }}
                            placeholder="15-Digit GSTIN (e.g. 29AAAAA0000A1Z5) *"
                            className={`w-full px-3 py-2 text-xs font-mono bg-slate-50 border rounded-lg uppercase ${
                              gstErrors.gstin ? 'border-red-400 focus:outline-red-500' : 'border-slate-300'
                            }`}
                          />
                          {gstErrors.gstin && (
                            <p className="mt-1 text-[11px] font-medium text-red-600">{gstErrors.gstin}</p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleContinueToPayment}
                    className="w-full py-3.5 px-6 rounded-xl bg-[#1A175A] hover:bg-[#141247] text-white text-xs sm:text-sm font-bold uppercase tracking-wider shadow-md flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <span>Continue to Payment</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                /* Step 2: Payment & Review */
                <div className="space-y-5">
                  {/* Compact Delivery & Billing Summary with Edit */}
                  <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs flex items-start justify-between gap-4">
                    <div className="space-y-1 text-xs text-slate-600">
                      <p className="font-bold text-slate-900 text-sm">Delivering to {customerName}</p>
                      <p>{addressLine}, {city}, {state} - {pincode}</p>
                      <p>Phone: +91 {customerPhone} • {customerEmail}</p>
                      {!sameAsShipping && (
                        <p className="text-[11px] text-slate-500 pt-1">
                          <strong>Billing:</strong> {billingName}, {billingAddressLine}, {billingCity}, {billingState} - {billingPincode}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setCheckoutStep(1)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#1A175A] hover:bg-slate-50 shrink-0 cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                  </div>

                  {/* Payment Options */}
                  <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200/90 shadow-sm space-y-4">
                    <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                      <CreditCard className="w-5 h-5 text-[#1A175A]" />
                      <h2 className="font-serif text-lg font-bold text-slate-900">
                        Payment Method
                      </h2>
                    </div>

                    <div className="space-y-3">
                      {loadingSettings ? (
                        <div className="space-y-3">
                          <div className="h-20 rounded-2xl skeleton-bone" />
                          <div className="h-20 rounded-2xl skeleton-bone" />
                        </div>
                      ) : (
                        <>
                          {paymentSettings.enableOnline && (
                            <label className={`block p-4 rounded-2xl border cursor-pointer transition-all ${
                              paymentMethod === 'ONLINE'
                                ? 'border-[#1A175A] bg-[#1A175A]/5 ring-1 ring-[#1A175A]'
                                : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}>
                              <div className="flex items-center gap-3">
                                <input
                                  type="radio"
                                  name="paymentMethod"
                                  value="ONLINE"
                                  checked={paymentMethod === 'ONLINE'}
                                  onChange={() => setPaymentMethod('ONLINE')}
                                  className="w-4 h-4 accent-[#1A175A]"
                                />
                                <div>
                                  <div className="text-xs font-bold text-slate-900">
                                    Online Payment (Razorpay: UPI, Cards, Net Banking)
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    Instant checkout via GPay, PhonePe, Cards or Net Banking.
                                  </div>
                                </div>
                              </div>
                            </label>
                          )}

                          {customized && (
                            <p className="text-sm text-slate-700">
                              Custom-embroidered items cannot be returned. This order requires online payment and cannot be cancelled.
                              {!paymentSettings.enableOnline && ' Online payment is currently unavailable.'}
                            </p>
                          )}
                          {!customized && paymentSettings.enableCod && codIssue && <p className="text-sm text-amber-800">{codIssue}</p>}
                          {!customized && !paymentSettings.enableOnline && !paymentSettings.enableCod && <p role="alert">Payment is currently unavailable.</p>}
                          {!codIssue && (
                            <label className={`block p-4 rounded-2xl border cursor-pointer transition-all ${
                              paymentMethod === 'COD'
                                ? 'border-[#1A175A] bg-[#1A175A]/5 ring-1 ring-[#1A175A]'
                                : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}>
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-3">
                                  <input
                                    type="radio"
                                    name="paymentMethod"
                                    value="COD"
                                    checked={paymentMethod === 'COD'}
                                    onChange={() => setPaymentMethod('COD')}
                                    className="w-4 h-4 accent-[#1A175A]"
                                  />
                                  <div>
                                    <div className="text-xs font-bold text-slate-900">
                                      Cash on Delivery (COD)
                                    </div>
                                    <div className="text-[11px] text-slate-500">
                                      Pay cash or UPI to courier agent upon delivery.
                                    </div>
                                  </div>
                                </div>
                                <span className="text-[10px] uppercase font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full shrink-0">
                                  Pay on Arrival
                                </span>
                              </div>
                            </label>
                          )}
                        </>
                      )}
                    </div>

                    {/* Terms & Conditions */}
                    <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200/80">
                      <label className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          required
                          checked={termsAccepted}
                          onChange={e => setTermsAccepted(e.target.checked)}
                          className="w-4 h-4 mt-0.5 accent-[#1A175A] rounded shrink-0"
                        />
                        <span className="leading-snug">
                          I accept the <strong>Terms &amp; Conditions</strong>. Request cancellation within <strong>24 hours of ordering</strong> and before dispatch. Approval is required. Custom-embroidered items are non-returnable. Orders containing them cannot be cancelled or paid for on delivery.
                        </span>
                      </label>
                    </div>

                    {payNotice && (
                      <div
                        ref={payNoticeRef}
                        role="alert"
                        className={`p-4 rounded-2xl border text-xs font-semibold flex items-start gap-2.5 ${
                          payNotice.tone === 'error'
                            ? 'bg-rose-50 border-rose-200 text-rose-800'
                            : 'bg-blue-50 border-blue-200 text-blue-900'
                        }`}
                      >
                        <AlertCircle className={`w-4 h-4 shrink-0 mt-0.5 ${payNotice.tone === 'error' ? 'text-rose-600' : 'text-blue-700'}`} />
                        <span className="leading-relaxed">
                          {payNotice.text}
                          {pendingOrder?.orderNumber && (
                            <span className="block mt-1 font-bold">Order #{pendingOrder.orderNumber}</span>
                          )}
                        </span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting || !termsAccepted || loadingSettings || couriersLoading || Boolean(paymentIssue)}
                      aria-busy={submitting}
                      title={!termsAccepted ? 'Please accept the Terms & Conditions to proceed' : undefined}
                      className="w-full min-h-[50px] py-3.5 px-6 rounded-xl bg-[#1A175A] hover:bg-[#141247] text-white font-bold text-sm shadow-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-[#1A175A] cursor-pointer"
                    >
                      <Lock className="w-4 h-4 text-blue-200" />
                      <span>
                        {submitting
                          ? (paymentMethod === 'COD' ? 'Confirming Order…' : 'Opening secure payment…')
                          : paymentMethod === 'COD'
                            ? `Confirm Cash on Delivery Order • ₹${finalPayable.toLocaleString()}`
                            : hasRetryableOrder
                              ? `Retry Payment • ₹${finalPayable.toLocaleString()}`
                              : `Pay Online (Razorpay) • ₹${finalPayable.toLocaleString()}`}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Right 5 Cols: Modern Order Summary + Trust Strip */}
            <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-24">
              <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm space-y-5">
                <div className="flex items-baseline justify-between pb-3.5 border-b border-slate-100">
                  <h2 className="font-serif text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Order Summary</h2>
                  <span className="text-sm text-slate-500 font-medium">{totalItems} {totalItems === 1 ? 'item' : 'items'}</span>
                </div>

                {/* Items Mini List */}
                <div className="space-y-3.5 max-h-72 overflow-y-auto pt-1 pr-1">
                  {cartItems.map((item, idx) => (
                    <div key={idx} className="flex items-start gap-3.5 pb-3.5 border-b border-slate-100 last:border-0 last:pb-0">
                      <div className="relative shrink-0">
                        <img
                          src={item.image}
                          alt={item.name}
                          loading="lazy"
                          decoding="async"
                          onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }}
                          className="w-14 h-14 object-cover rounded-xl bg-slate-100 border border-slate-200/70"
                        />
                        <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#1c140d] px-1 text-[10px] font-bold text-white shadow-sm">
                          {item.quantity}
                        </span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm sm:text-base font-semibold text-slate-900 leading-snug">{item.name}</div>
                        <div className="text-xs sm:text-sm text-slate-500 mt-0.5">
                          Size: {item.size} · Color: {typeof item.color === 'object' && item.color !== null ? (item.color.name || item.color.hex) : item.color}
                        </div>
                        {item.embroidery && (
                          <div className="mt-1 pl-2 border-l-2 border-[#1A175A]/50 text-[11px] text-slate-600">
                            <span className="font-semibold text-[#1A175A]">Custom Embroidery</span>
                            {Number(item.embroidery.price || 0) > 0 && ` (+₹${item.embroidery.price})`}
                          </div>
                        )}
                        <div className="text-sm font-bold text-slate-900 mt-1">
                          ₹{(item.price * item.quantity).toLocaleString()}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Coupon Section */}
                <div className="pt-4 border-t border-slate-100">
                  {appliedCoupon ? (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                          <Check className="w-3.5 h-3.5" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="rounded border border-emerald-300 bg-white px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                              {appliedCoupon.code}
                            </span>
                            <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">
                              APPLIED
                            </span>
                          </div>
                          <p className="text-[11px] text-emerald-700 mt-0.5">
                            Saving ₹{discountAmount.toLocaleString()} on your order
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => { setAppliedCoupon(null); setCouponCode(''); }}
                        className="rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 shrink-0 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex gap-2.5">
                        <input
                          type="text"
                          value={couponCode}
                          onChange={e => setCouponCode(e.target.value.toUpperCase())}
                          placeholder="ENTER PROMO CODE"
                          className="flex-1 min-w-0 px-4 py-2.5 text-sm tracking-wider uppercase bg-white border border-slate-200 rounded-xl placeholder:text-slate-400 focus:border-[#1c140d] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleApplyCoupon}
                          className="px-5 py-2.5 rounded-xl bg-[#1c140d] hover:bg-[#2d2116] text-white text-sm font-semibold transition-colors shrink-0 cursor-pointer"
                        >
                          Apply
                        </button>
                      </div>
                      {couponError && <p className="text-xs text-rose-600">{couponError}</p>}
                      {visibleCoupons.length > 0 && (
                        <div className="space-y-2 pt-0.5">
                          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                            AVAILABLE OFFERS:
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {visibleCoupons.map((c) => (
                              <button
                                key={c.id || c.code}
                                type="button"
                                onClick={() => applyPromoCode(c.code)}
                                title={c.description || `Apply ${c.code}`}
                                className="px-3 py-1.5 rounded-lg border border-dashed border-amber-600/60 bg-amber-50/30 text-xs font-semibold uppercase tracking-wide text-amber-800 hover:bg-amber-50 transition-colors cursor-pointer"
                              >
                                + {c.code}{c.minQuantity > 1 && ' ('+c.minQuantity+(c.sameProductOnly ? '+ of same product)' : '+ items)')}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Totals Breakdown */}
                <div className="space-y-3 pt-4 border-t border-slate-100 text-sm text-slate-600">
                  <div className="flex items-center justify-between">
                    <span>Subtotal</span>
                    <span className="font-semibold text-slate-900">₹{subtotal.toLocaleString()}</span>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                        <span>Delivery</span>
                        {couriersLoading ? (
                          <span className="text-xs text-slate-400">(Checking partners…)</span>
                        ) : selectedCourier && hasValidPincode ? (
                          <>
                            <span className="text-slate-700 truncate">({selectedCourier.name})</span>
                            {couriers.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setShowCourierPicker((v) => !v)}
                                title="Change delivery partner"
                                aria-label="Change delivery partner"
                                className="p-0.5 rounded text-amber-700 hover:text-amber-800 hover:bg-amber-50 transition-colors shrink-0 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        ) : null}
                      </div>
                      <div className="shrink-0">
                        {!hasValidPincode ? (
                          <span className="text-xs font-medium text-slate-400">Enter pincode</span>
                        ) : couriersLoading ? (
                          <span className="text-xs font-medium text-slate-400">Calculating…</span>
                        ) : (
                          <span className="font-semibold text-slate-900">₹{shippingCharge.toLocaleString()}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {discountAmount > 0 && (
                    <div className="flex items-center justify-between text-emerald-700 font-semibold">
                      <span>Coupon Discount ({appliedCoupon?.code})</span>
                      <span>-₹{discountAmount.toLocaleString()}</span>
                    </div>
                  )}

                  <div className="flex items-baseline justify-between pt-3.5 border-t border-slate-200">
                    <span className="text-sm font-bold uppercase tracking-wide text-slate-900">TOTAL</span>
                    <div className="text-right">
                      <span className="text-xl font-bold text-slate-900">₹{finalPayable.toLocaleString()}</span>
                      <span className="block text-[11px] text-slate-400 font-normal mt-0.5">
                        Includes GST
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 3 Trust Badges */}
              <div className="grid grid-cols-3 divide-x divide-slate-200 text-center py-2 text-[11px] text-slate-500">
                <div className="flex flex-col items-center gap-1 px-2">
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                  <span>SSL Secure</span>
                </div>
                <div className="flex flex-col items-center gap-1 px-2">
                  <Truck className="w-3.5 h-3.5 text-slate-400" />
                  <span>Express Delivery</span>
                </div>
                <div className="flex flex-col items-center gap-1 px-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
                  <span>Quality Assured</span>
                </div>
              </div>
            </div>
          </form>
        </div>
      </section>

      {/* Delivery Partner Selection Modal */}
      {showCourierPicker && couriers.length > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="courier-modal-title"
          onClick={() => setShowCourierPicker(false)}
          className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50/70">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-[#EEF1FB] text-[#1A175A] flex items-center justify-center shrink-0">
                  <Truck className="w-4 h-4" />
                </span>
                <div>
                  <h3 id="courier-modal-title" className="text-sm font-extrabold text-[#1A175A]">
                    Choose Delivery Partner
                  </h3>
                  <p className="text-xs text-slate-500">Sorted by lowest shipping rate first</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCourierPicker(false)}
                aria-label="Close delivery partner modal"
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-2.5 max-h-[60vh] overflow-y-auto overscroll-contain">
              {couriers.map((c, idx) => {
                const isSelected = selectedCourier && String(selectedCourier.id) === String(c.id);
                const cRate = Math.round(Number(c.rate) || 0);
                return (
                  <button
                    key={c.id || `${c.name}-${idx}`}
                    type="button"
                    onClick={() => {
                      setSelectedCourier(c);
                      setShowCourierPicker(false);
                    }}
                    className={`w-full flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left transition-all cursor-pointer border ${
                      isSelected
                        ? 'bg-[#1A175A] text-white border-[#1A175A] shadow-md'
                        : 'bg-white text-slate-800 border-slate-200 hover:border-[#1A175A]/40 hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold truncate">{c.name}</span>
                        {idx === 0 && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              isSelected
                                ? 'bg-teal-400/20 text-teal-200'
                                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            }`}
                          >
                            Lowest
                          </span>
                        )}
                      </div>
                      {c.estimatedDays && (
                        <p className={`text-xs mt-0.5 ${isSelected ? 'text-blue-200' : 'text-slate-500'}`}>
                          Est. {c.estimatedDays} days{c.etd ? ` (${c.etd})` : ''}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="text-sm font-extrabold">₹{cRate.toLocaleString()}</span>
                      {isSelected && <Check className="w-4 h-4 text-teal-300" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
};

export default CheckoutPage;