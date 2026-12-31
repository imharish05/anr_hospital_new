import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Save,
  Upload,
  Sparkles,
  Info,
  Layers,
  Target,
  MapPin,
  RefreshCw,
  Plus,
  Trash2,
  ExternalLink,
  X,
  CheckCircle2,
  Image as ImageIcon,
  Building2,
  HelpCircle,
  Star,
} from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import ScrollableTabs from '../components/ScrollableTabs';
import ClinicianReviewsManager from '../components/ClinicianReviewsManager';
import api from '../services/api';
import toast from 'react-hot-toast';
import { validateImageFile } from '../utils/fileValidation';
import { getImageUrl } from '../utils/imageUrl';
import StorefrontLinkInput from '../components/StorefrontLinkInput';

const DEFAULT_ABOUT_PHOTOS = {
  hero: '/uploads/settings/6d370ca0-33c5-47cd-9daa-c728e5e5ab8f.png',
  who: '/about/scrub-navy.jpg',
  whoInset: '/uploads/settings/6d370ca0-33c5-47cd-9daa-c728e5e5ab8f.png',
  missionMain: '/uploads/settings/mission-gown.jpg',
  missionAccent: '/about/scrub-cargo.jpg',
  missionAnrCare: '/uploads/products/77e26a5d-c13d-4416-a342-85e760820aa7.png',
  missionInHouse: '/uploads/products/g27mnsxe1jbdzoqpxxmj.png',
};

const TABS = [
  { id: 'hero', label: 'Hero & Highlights', icon: Sparkles },
  { id: 'who', label: 'Company Story & Media', icon: Info },
  { id: 'fabrics', label: 'Fabric Standards', icon: Layers },
  { id: 'mission', label: 'Mission & Values', icon: Target },
  { id: 'bulk', label: 'Bulk & Institutions', icon: Building2 },
  { id: 'contact', label: 'Contact & Office', icon: MapPin },
  { id: 'faqs', label: 'FAQs & Perks', icon: HelpCircle },
  { id: 'clinician', label: 'Seen in ANR (Reviews)', icon: Star },
];

const DEFAULT_SETTINGS = {
  hero: {
    eyebrow: 'About ANR Hospital Garments',
    title: 'We are in the Healthcare Industry Since 2019.',
    text: 'Based in Bengaluru, Karnataka. We are specialized in all kinds of Medical Uniforms.\n\nWe manufacture Medical Uniforms and supply directly to Hospitals – Doctors, Nurses & Staff, Medical Colleges, Clinics & Laboratories.',
    imageUrl: '',
    tags: [
      { kicker: 'We are', title: 'Manufacturers', foot: 'Cutting, Stitching, Logo & Name Embroidering at In-house.' },
      { kicker: 'We supply', title: 'Hospitals, Medical Colleges, Clinics, Laboratories', foot: 'One set or a full department' },
      { kicker: 'Based in', title: 'Bengaluru, Karnataka', foot: 'Dispatch across India' },
    ],
  },
  who: {
    eyebrow: 'Who we are',
    title: 'ANR Hospital Garments that only does Hospital Uniforms',
    text: 'In recent times, hospitals in India are growing faster than ever before. Now-a-days, healthcare professionals have been dramatically changing towards hygiene standards, professional identity and comfortable clinical performance.\n\nHence, for the above requirements, medical uniforms have become very vital and are most widely used in Indian hospitals today.\n\nANR Hospital Garments is specialized in medical uniforms and offers:',
    imageUrl: '',
    insetImageUrl: '',
    whatWeMakeTitle: 'What we make',
    whatWeMakeItems: [
      { name: 'Scrub Suits', href: '/products?category=scrub-suits' },
      { name: 'Lab Coats & Aprons', href: '/products?category=lab-coats' },
      { name: 'Underscrubs', href: '/products?category=underscrubs' },
      { name: 'Patient Gowns', href: '/products?category=patient-gowns' },
      { name: 'Patient Wear Sets', href: '/products?category=patient-wear' },
      { name: 'Scrub Caps', href: '/products/scrub-caps' },
    ],
    pillars: [
      { title: 'Quality', sub: 'Premium Fabric & Finish', icon: 'shield' },
      { title: 'Craftsmanship', sub: 'Precision in Every Stitch', icon: 'scissors' },
      { title: 'Reliability', sub: 'On-Time & Consistent Supply', icon: 'truck' },
      { title: 'Healthcare Focus', sub: 'Designed for Better Care', icon: 'heart' },
    ],
  },
  fabrics: {
    eyebrow: 'Fabric',
    title: 'Fabric plays a vital role in Hospital Uniforms because this has a direct impact on Comfort, Durability, Hygiene, Professional Identity & Cost of Ownership',
    text: 'Here is the precise quality of fabrics that are used in Indian Hospitals.',
    list: [
      'Poly-Cotton (PC)',
      'Poly-Viscose (PV)',
      'Cotton Spandex',
      'Colour Lock Technology',
      '3X Cooling',
      'Yarn Dyed',
      'Italian Feel',
      'Anti-Bacterial Fabric',
      'Water Repellent Finish',
      '4-Way Stretch',
      'Spun Shades Threads',
    ],
  },
  mission: 'To provide hospital uniforms that protect and maintain professional identity, comfortable hygiene standards at an affordable price.',
  missionTitle: 'Our mission',
  valuesTitle: 'What we stand for',
  values: [
    'Comfort through long shifts',
    'Durable stitching',
    'Consistent sizing',
    'Honest pricing',
    'Patient dignity',
    'On-time dispatch',
  ],
  missionImages: { main: '', accent: '' },
  contact: {
    eyebrow: 'Bulk and individual orders',
    title: 'Talk to the people who make it',
    text: 'Tell us what your team wears, how many sets you need, and whether you want names or a hospital logo embroidered. We reply with sizes, pricing and a dispatch date.',
    button: 'Contact us',
    to: '/contact',
  },
  bulkSection: {
    eyebrow: 'For hospitals, clinics and colleges',
    titleLine1: 'Ordering uniforms',
    titleLine2: 'for a whole team',
    text: 'A department order runs the same way every time, from the first message to the cartons reaching your stores.',
    button: 'Request a bulk quote',
    to: '/bulk-order',
    steps: [
      { title: 'Send us your list', text: 'Garment types, colours by department and rough quantities. A photo of what your team wears today helps.' },
      { title: 'Agree sizes and embroidery', text: 'We reply with sizing for each garment and a price for the quantity. Tell us the names, departments or hospital logo to embroider.' },
      { title: 'GST invoice and dispatch', text: 'Every order ships with a GST invoice carrying your GSTIN. Plain garments leave first; embroidered sets follow once stitched.' },
    ],
  },
  office: {
    label: 'Manufacturing & office',
    address: [
      'No. 1205, 12th Cross, 2nd Phase, 1st Stage,',
      'Banashankari, Girinagar, Bengaluru 560085',
    ],
    phone: '9986044574',
    email: 'anr20072010@gmail.com',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=No+1205+12th+Cross+2nd+Phase+1st+Stage+Banashankari+Girinagar+Bengaluru+560085',
  },
};

const DEFAULT_FABRIC_FEATURES = {
  eyebrow: 'Clinical Textile Engineering',
  title: 'Engineered for 14-Hour Hospital Shifts',
  subtitle: 'Every ANR uniform is milled from medical-grade poly-viscose and breathable cotton blends tested for hospital laundering.',
  features: [
    {
      title: 'Fluid-Repellent Barrier',
      badge: 'Hydro-Shield',
      description: 'DWR-treated weave resists blood, saline, and clinical fluid splashes while staying soft on skin.',
      metric: 'Antimicrobial Finish',
    },
    {
      title: '4-Way Comfort Stretch',
      badge: 'FlexWeave',
      description: 'Ergonomic bi-directional stretch engineered for unrestricted movement in OT and ICU wards.',
      metric: '210 GSM Twill',
    },
    {
      title: 'Autoclave & High-Temp Wash',
      badge: 'ColorLock',
      description: 'Vat-dyed fibers retain color fastness and seam strength through repeated 60°C+ industrial sanitizing.',
      metric: '100+ Wash Cycles',
    },
    {
      title: 'Triple-Stitched Stress Points',
      badge: 'ProSeam',
      description: 'Reinforced pocket bar-tacks and double-needle seams carry clinical tools without tearing.',
      metric: 'Factory QC Certified',
    },
  ],
};

const DEFAULT_FAQ_SETTINGS = {
  eyebrow: 'Healthcare Procurement & Support',
  title: 'Frequently Asked Questions',
  subtitle: 'Everything doctors, clinics, and hospital procurement teams need to know about ANR Hospital Garments.',
  shippingPerks: [
    { title: 'PAN INDIA', description: 'Pan-India express dispatch across hospitals and clinics.' },
    { title: 'Direct Bangalore Manufacturing', description: 'Factory-direct pricing with strict biomedical hygiene packing.' },
    { title: 'GST Input Tax Invoices', description: 'Compliant HSN tax invoices issued for every clinic and hospital order.' },
    { title: 'Pre-Shipment Cancellation', description: 'Full cancellation refund anytime before courier dispatch.' },
  ],
  items: [
    {
      category: 'Products & Sizing',
      q: 'What fabric GSM do ANR scrub suits and lab coats use?',
      a: 'Our scrub suits use breathable 180-210 GSM poly-viscose and cotton-rich clinical twill engineered for humid Indian wards, while doctor lab coats use crisp 220+ GSM medical suiting.',
    },
  ],
};

const SiteSettingsAdminPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab');
  const [activeTab, setActiveTabState] = useState(
    TABS.some((t) => t.id === initialTab) ? initialTab : 'hero'
  );
  const setActiveTab = (nextTab) => {
    setActiveTabState(nextTab);
    setSearchParams({ tab: nextTab }, { replace: true });
  };
  useEffect(() => {
    const paramTab = searchParams.get('tab');
    if (paramTab && TABS.some((t) => t.id === paramTab) && paramTab !== activeTab) {
      setActiveTabState(paramTab);
    }
  }, [searchParams]); // eslint-disable-line react-hooks/exhaustive-deps
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [fabricFeatures, setFabricFeatures] = useState(DEFAULT_FABRIC_FEATURES);
  const [faqSettings, setFaqSettings] = useState(DEFAULT_FAQ_SETTINGS);
  const [institutionsData, setInstitutionsData] = useState({
    eyebrow: 'Who We Supply',
    items: [
      { title: 'Multi-Specialty Hospitals', sub: 'Surgical & ICU Scrubs', icon: 'hospital' },
      { title: 'Medical Colleges & Teaching Hospitals', sub: 'Resident Doctor Aprons', icon: 'college' },
      { title: 'Diagnostic & Pathology Labs', sub: 'Lab Coats & Underscrubs', icon: 'lab' },
      { title: 'Dental & Specialty Clinics', sub: 'Custom Embroidered Sets', icon: 'clinic' },
    ],
  });

  // New item inputs
  const [newFabric, setNewFabric] = useState('');
  const [newValue, setNewValue] = useState('');

  // Hero image states
  const [heroImageFile, setHeroImageFile] = useState(null);
  const [heroImagePreview, setHeroImagePreview] = useState('');
  const [heroDragging, setHeroDragging] = useState(false);
  const heroFileRef = useRef(null);

  // Who We Are image states
  const [whoImageFile, setWhoImageFile] = useState(null);
  const [whoImagePreview, setWhoImagePreview] = useState('');
  const [whoDragging, setWhoDragging] = useState(false);
  const whoFileRef = useRef(null);

  // Who We Are overlapping inset image states
  const [whoInsetFile, setWhoInsetFile] = useState(null);
  const [whoInsetPreview, setWhoInsetPreview] = useState('');
  const [whoInsetDragging, setWhoInsetDragging] = useState(false);
  const whoInsetRef = useRef(null);

  // Mission Main image states
  const [missionMainFile, setMissionMainFile] = useState(null);
  const [missionMainPreview, setMissionMainPreview] = useState('');
  const [missionMainDragging, setMissionMainDragging] = useState(false);
  const missionMainRef = useRef(null);

  // Mission Accent image states
  const [missionAccentFile, setMissionAccentFile] = useState(null);
  const [missionAccentPreview, setMissionAccentPreview] = useState('');
  const [missionAccentDragging, setMissionAccentDragging] = useState(false);
  const missionAccentRef = useRef(null);

  const [missionAnrCareFile, setMissionAnrCareFile] = useState(null);
  const [missionAnrCarePreview, setMissionAnrCarePreview] = useState('');
  const missionAnrCareRef = useRef(null);

  const [missionInHouseFile, setMissionInHouseFile] = useState(null);
  const [missionInHousePreview, setMissionInHousePreview] = useState('');
  const missionInHouseRef = useRef(null);

  // Fetch Site Settings from backend
  const loadSettings = async () => {
    try {
      setLoading(true);
      const [res, ffRes, instRes, faqRes] = await Promise.all([
        api.get('/site-settings/about'),
        api.get('/site-settings/fabric_features').catch(() => null),
        api.get('/site-settings/institutions').catch(() => null),
        api.get('/site-settings/faqs').catch(() => null),
      ]);
      if (faqRes?.data?.success && faqRes.data.data) {
        const fq = faqRes.data.data;
        setFaqSettings({
          eyebrow: fq.eyebrow || DEFAULT_FAQ_SETTINGS.eyebrow,
          title: fq.title || DEFAULT_FAQ_SETTINGS.title,
          subtitle: fq.subtitle || DEFAULT_FAQ_SETTINGS.subtitle,
          shippingPerks: Array.isArray(fq.shippingPerks) ? fq.shippingPerks : DEFAULT_FAQ_SETTINGS.shippingPerks,
          items: Array.isArray(fq.items) ? fq.items : DEFAULT_FAQ_SETTINGS.items,
        });
      }
      if (instRes?.data?.success && instRes.data.data) {
        const inst = instRes.data.data;
        if (Array.isArray(inst.items) && inst.items.length) {
          setInstitutionsData({
            eyebrow: inst.eyebrow || 'Who We Supply',
            items: inst.items,
          });
        }
      }
      if (ffRes?.data?.success && ffRes.data.data) {
        const ff = ffRes.data.data;
        setFabricFeatures({
          eyebrow: ff.eyebrow || DEFAULT_FABRIC_FEATURES.eyebrow,
          title: ff.title || DEFAULT_FABRIC_FEATURES.title,
          subtitle: ff.subtitle || DEFAULT_FABRIC_FEATURES.subtitle,
          features: Array.isArray(ff.features) && ff.features.length
            ? ff.features
            : DEFAULT_FABRIC_FEATURES.features,
        });
      }
      if (res.data && res.data.success) {
        const d = res.data.data;
        setSettings({
          hero: {
            eyebrow: d.hero?.eyebrow || DEFAULT_SETTINGS.hero.eyebrow,
            title: d.hero?.title || DEFAULT_SETTINGS.hero.title,
            text: d.hero?.text || DEFAULT_SETTINGS.hero.text,
            imageUrl: d.hero?.imageUrl || '',
            tags: d.hero?.tags?.length ? d.hero.tags : DEFAULT_SETTINGS.hero.tags,
          },
          who: {
            eyebrow: d.who?.eyebrow || DEFAULT_SETTINGS.who.eyebrow,
            title: d.who?.title || DEFAULT_SETTINGS.who.title,
            text: d.who?.text || DEFAULT_SETTINGS.who.text,
            imageUrl: d.who?.imageUrl || '',
            insetImageUrl: d.who?.insetImageUrl || '',
            whatWeMakeTitle: d.who?.whatWeMakeTitle || DEFAULT_SETTINGS.who.whatWeMakeTitle,
            whatWeMakeItems: Array.isArray(d.who?.whatWeMakeItems) && d.who.whatWeMakeItems.length
              ? d.who.whatWeMakeItems
              : DEFAULT_SETTINGS.who.whatWeMakeItems,
            pillars: Array.isArray(d.who?.pillars) && d.who.pillars.length
              ? d.who.pillars
              : DEFAULT_SETTINGS.who.pillars,
          },
          fabrics: {
            eyebrow: d.fabrics?.eyebrow || DEFAULT_SETTINGS.fabrics.eyebrow,
            title: d.fabrics?.title || DEFAULT_SETTINGS.fabrics.title,
            text: d.fabrics?.text || DEFAULT_SETTINGS.fabrics.text,
            list: d.fabrics?.list?.length ? d.fabrics.list : DEFAULT_SETTINGS.fabrics.list,
          },
          mission: d.mission || DEFAULT_SETTINGS.mission,
          missionTitle: d.missionTitle || DEFAULT_SETTINGS.missionTitle,
          valuesTitle: d.valuesTitle || DEFAULT_SETTINGS.valuesTitle,
          values: d.values?.length ? d.values : DEFAULT_SETTINGS.values,
          missionImages: {
            main: d.missionImages?.main || '',
            accent: d.missionImages?.accent || '',
          },
          contact: {
            eyebrow: d.contact?.eyebrow || DEFAULT_SETTINGS.contact.eyebrow,
            title: d.contact?.title || DEFAULT_SETTINGS.contact.title,
            text: d.contact?.text || DEFAULT_SETTINGS.contact.text,
            button: d.contact?.button || DEFAULT_SETTINGS.contact.button,
            to: d.contact?.to || DEFAULT_SETTINGS.contact.to,
          },
          bulkSection: {
            ...DEFAULT_SETTINGS.bulkSection,
            ...(d.bulkSection || {}),
            steps: Array.isArray(d.bulkSection?.steps) && d.bulkSection.steps.length
              ? d.bulkSection.steps
              : DEFAULT_SETTINGS.bulkSection.steps,
          },
          office: {
            label: d.office?.label || DEFAULT_SETTINGS.office.label,
            phone: d.office?.phone || DEFAULT_SETTINGS.office.phone,
            email: d.office?.email || DEFAULT_SETTINGS.office.email,
            mapsUrl: d.office?.mapsUrl || DEFAULT_SETTINGS.office.mapsUrl,
            address: Array.isArray(d.office?.address)
              ? d.office.address
              : (typeof d.office?.address === 'string'
                  ? d.office.address.split('\n').filter(Boolean)
                  : DEFAULT_SETTINGS.office.address),
          },
        });
        setHeroImagePreview(d.hero?.imageUrl || '');
        setWhoImagePreview(d.who?.imageUrl || '');
        setWhoInsetPreview(d.who?.insetImageUrl || '');
        setMissionMainPreview(d.missionImages?.main || '');
        setMissionAccentPreview(d.missionImages?.accent || '');
        setMissionAnrCarePreview(d.missionImages?.anrCare || '');
        setMissionInHousePreview(d.missionImages?.inHouse || '');
      }
    } catch (err) {
      toast.error('Failed to load site settings');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  // Generic image picker handler
  const processImagePicker = (eOrFile, setFile, setPreview, ref) => {
    const file = eOrFile instanceof File ? eOrFile : eOrFile.target?.files?.[0];
    if (file) {
      const val = validateImageFile(file, { maxSizeMB: 5 });
      if (!val.isValid) {
        toast.error(val.error);
        if (ref?.current) ref.current.value = '';
        return;
      }
      setFile(file);
      const reader = new FileReader();
      reader.onloadend = () => setPreview(reader.result);
      reader.readAsDataURL(file);
    }
  };

  // Fabric list management
  const handleAddFabric = (e) => {
    e.preventDefault();
    const trimmed = newFabric.trim();
    if (!trimmed) {
      setFabricInputError('Please fill this detail');
      scrollAndHighlight('fabric-pill-input');
      return;
    }
    setFabricInputError('');
    if (settings.fabrics.list.includes(trimmed)) {
      toast.error('Fabric already exists in list');
      return;
    }
    setSettings((prev) => ({
      ...prev,
      fabrics: { ...prev.fabrics, list: [...prev.fabrics.list, trimmed] },
    }));
    setNewFabric('');
  };

  const handleRemoveFabric = (fabricToRemove) => {
    if (settings.fabrics.list.length <= 1) {
      toast.error('Keep at least one fabric in the list');
      return;
    }
    setSettings((prev) => ({
      ...prev,
      fabrics: {
        ...prev.fabrics,
        list: prev.fabrics.list.filter((f) => f !== fabricToRemove),
      },
    }));
  };

  // Values list management
  const [highlightedKey, setHighlightedKey] = useState(null);
  const [fabricInputError, setFabricInputError] = useState('');
  const [valueInputError, setValueInputError] = useState('');
  const scrollAndHighlight = (idKey) => {
    setHighlightedKey(idKey);
    setTimeout(() => {
      const el = document.getElementById(idKey);
      if (el) {
        el.scrollIntoView({ block: 'center' });
        const firstInput = el.querySelector('input, textarea');
        if (firstInput) firstInput.focus();
      }
    }, 60);
    setTimeout(() => setHighlightedKey((cur) => (cur === idKey ? null : cur)), 2200);
  };

  const handleAddValue = (e) => {
    e.preventDefault();
    const trimmed = newValue.trim();
    if (!trimmed) {
      setValueInputError('Please fill this detail');
      scrollAndHighlight('core-value-input');
      return;
    }
    setValueInputError('');
    if (settings.values.includes(trimmed)) {
      toast.error('Value already exists in list');
      return;
    }
    setSettings((prev) => ({
      ...prev,
      values: [...prev.values, trimmed],
    }));
    setNewValue('');
  };

  const handleRemoveValue = (valueToRemove) => {
    if (settings.values.length <= 1) {
      toast.error('Keep at least one core value');
      return;
    }
    setSettings((prev) => ({
      ...prev,
      values: prev.values.filter((v) => v !== valueToRemove),
    }));
  };

  // Hang tag updates
  const handleTagChange = (index, field, value) => {
    const nextTags = [...settings.hero.tags];
    nextTags[index] = { ...nextTags[index], [field]: value };
    setSettings((prev) => ({
      ...prev,
      hero: { ...prev.hero, tags: nextTags },
    }));
  };

  const [highlightedTagIdx, setHighlightedTagIdx] = useState(null);

  const handleAddTag = () => {
    if (settings.hero.tags.length >= 6) {
      toast.error('Maximum 6 hang tags allowed');
      return;
    }
    const newIdx = settings.hero.tags.length;
    setHighlightedTagIdx(newIdx);
    setTimeout(() => {
      document.getElementById(`hero-tag-${newIdx}`)?.scrollIntoView({ block: 'center' });
    }, 60);
    setTimeout(() => setHighlightedTagIdx((cur) => (cur === newIdx ? null : cur)), 2200);
    setSettings((prev) => ({
      ...prev,
      hero: {
        ...prev.hero,
        tags: [
          ...prev.hero.tags,
          { kicker: '', title: '', foot: '' },
        ],
      },
    }));
  };

  const handleRemoveTag = (index) => {
    if (settings.hero.tags.length <= 1) {
      toast.error('Keep at least 1 hang tag');
      return;
    }
    setSettings((prev) => ({
      ...prev,
      hero: {
        ...prev.hero,
        tags: prev.hero.tags.filter((_, i) => i !== index),
      },
    }));
  };

  // Validation
  const validateForm = () => {
    if (!settings.hero.title?.trim()) {
      toast.error('Hero title is required');
      setActiveTab('hero');
      return false;
    }
    if (!settings.hero.text?.trim()) {
      toast.error('Hero introductory text is required');
      setActiveTab('hero');
      return false;
    }
    const invalidTagIndex = (settings.hero.tags || []).findIndex(
      (tag) => !tag?.kicker?.trim() || !tag?.title?.trim() || !tag?.foot?.trim()
    );
    if (invalidTagIndex !== -1) {
      toast.error(`Highlight #${invalidTagIndex + 1}: Kicker, Tag Title, and Footer Note are all required`);
      setActiveTab('hero');
      return false;
    }
    if (!settings.who.title?.trim()) {
      toast.error('Who We Are section title is required');
      setActiveTab('who');
      return false;
    }
    if (!settings.who.text?.trim()) {
      toast.error('Who We Are narrative is required');
      setActiveTab('who');
      return false;
    }
    if (!settings.fabrics.list?.length) {
      toast.error('Add at least one fabric to the list');
      setActiveTab('fabrics');
      return false;
    }
    if (!settings.mission?.trim()) {
      toast.error('Mission statement is required');
      setActiveTab('mission');
      return false;
    }
    if (!settings.values?.length) {
      toast.error('Add at least one core value');
      setActiveTab('mission');
      return false;
    }
    const officePhone = String(settings.office?.phone || '').replace(/\D/g, '');
    if (settings.office?.phone && !/^\d{10}$/.test(officePhone)) {
      toast.error('Official Direct Phone Line must be exactly 10 digits');
      setActiveTab('contact');
      return false;
    }
    const officeEmail = String(settings.office?.email || '').trim();
    if (officeEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(officeEmail)) {
      toast.error('Official Inquiries Email must be a valid email address');
      setActiveTab('contact');
      return false;
    }
    return true;
  };

  // Save Settings
  const handleSave = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setSaving(true);
    setUploadProgress(0);
    try {
      const fd = new FormData();
      fd.append('data', JSON.stringify(settings));

      if (heroImageFile) fd.append('heroImage', heroImageFile);
      if (whoImageFile) fd.append('whoImage', whoImageFile);
      if (whoInsetFile) fd.append('whoInsetImage', whoInsetFile);
      if (missionMainFile) fd.append('missionMain', missionMainFile);
      if (missionAccentFile) fd.append('missionAccent', missionAccentFile);
      if (missionAnrCareFile) fd.append('missionAnrCare', missionAnrCareFile);
      if (missionInHouseFile) fd.append('missionInHouse', missionInHouseFile);

      const cleanFabricFeatures = {
        ...fabricFeatures,
        features: (fabricFeatures.features || []).filter((f) => String(f?.title || '').trim()),
      };
      const cleanInstitutions = {
        ...institutionsData,
        items: (institutionsData.items || []).filter((it) => String(it?.title || '').trim()),
      };
      const cleanFaqs = {
        eyebrow: String(faqSettings.eyebrow || '').trim() || DEFAULT_FAQ_SETTINGS.eyebrow,
        title: String(faqSettings.title || '').trim() || DEFAULT_FAQ_SETTINGS.title,
        subtitle: String(faqSettings.subtitle || '').trim() || DEFAULT_FAQ_SETTINGS.subtitle,
        shippingPerks: (faqSettings.shippingPerks || []).filter((pk) => String(pk?.title || '').trim()),
        items: (faqSettings.items || []).filter((it) => String(it?.q || '').trim() && String(it?.a || '').trim()),
      };

      const [res] = await Promise.all([
        api.post('/site-settings/about', fd, {
          headers: {
            'Content-Type': 'multipart/form-data',
          },
          onUploadProgress: (pe) => {
            if (pe.total) {
              setUploadProgress(Math.round((pe.loaded / pe.total) * 100));
            }
          },
        }),
        api.put('/site-settings/fabric_features', cleanFabricFeatures).catch(() => null),
        api.put('/site-settings/institutions', cleanInstitutions).catch(() => null),
        api.put('/site-settings/faqs', cleanFaqs).catch(() => null),
      ]);

      if (res.data && res.data.success) {
        toast.success('Site settings saved successfully!');
        const savedData = res.data.data;
        setSettings(savedData);
        setHeroImagePreview(savedData.hero?.imageUrl || '');
        setWhoImagePreview(savedData.who?.imageUrl || '');
        setWhoInsetPreview(savedData.who?.insetImageUrl || '');
        setMissionMainPreview(savedData.missionImages?.main || '');
        setMissionAccentPreview(savedData.missionImages?.accent || '');
        setHeroImageFile(null);
        setWhoImageFile(null);
        setWhoInsetFile(null);
        setMissionMainFile(null);
        setMissionAccentFile(null);
      }
    } catch (err) {
      const errMsg = err.response?.data?.message || 'Failed to save settings';
      toast.error(errMsg);
      console.error(err);
    } finally {
      setSaving(false);
      setUploadProgress(null);
    }
  };

  if (loading) {
    return (
      <AdminLayout title="Site Settings">
        <div className="space-y-6 w-full animate-pulse">
          <div className="flex gap-2 pb-2 border-b border-neutral-200">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-9 w-28 bg-neutral-200 rounded-lg" />
            ))}
          </div>
          <div className="bg-white rounded-xl p-6 border border-neutral-100 shadow-sm space-y-5">
            <div className="h-6 bg-neutral-200 rounded w-44" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="space-y-2">
                  <div className="h-3 bg-neutral-200 rounded w-24" />
                  <div className="h-10 bg-neutral-100 rounded-lg w-full" />
                </div>
              ))}
            </div>
            <div className="h-10 bg-neutral-200 rounded-xl w-32 mt-4" />
          </div>
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout title="Site Settings">
      <div className="w-full space-y-6">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-brand-light shadow-sm">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#1a175a]" />
              <span className="text-xs font-semibold uppercase tracking-widest text-[#1a175a]">
                Brand Content Management
              </span>
            </div>
            <h2 className="text-2xl font-playfair font-bold text-brand-text mt-1">
              About Page & Website Content
            </h2>
            <p className="text-xs text-brand-grey mt-1">
              Configure every heading, text, badge, fabric, value, image, and office detail on the About page.
            </p>
          </div>

          <a
            href="http://localhost:5173/about"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg border border-[#1a175a]/30 text-[#1a175a] hover:bg-blue-50/50 transition-colors w-fit"
          >
            <span>Preview About Page</span>
            <ExternalLink size={14} />
          </a>
        </div>

        {/* Navigation Tabs */}
        <ScrollableTabs tabs={TABS} activeTab={activeTab} onChange={setActiveTab} />

        {activeTab === 'clinician' ? (
          <ClinicianReviewsManager />
        ) : (
        /* Content Form */
        <form onSubmit={handleSave} className="space-y-6">
          <AnimatePresence mode="wait">
            {/* ── TAB 1: HERO & HANG TAGS ────────────────────────────────── */}
            {activeTab === 'hero' && (
              <motion.div
                key="hero"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                <div className="bg-white rounded-2xl border border-brand-light shadow-sm p-6 space-y-4">
                  <div className="border-b border-brand-light pb-3">
                    <h3 className="text-base font-semibold text-brand-text">Hero Section Copy</h3>
                    <p className="text-xs text-brand-grey mt-0.5">
                      Top banner introductory text and branding eyebrow.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-brand-grey mb-1.5">
                        Eyebrow Label
                      </label>
                      <input
                        type="text"
                        value={settings.hero.eyebrow}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            hero: { ...settings.hero, eyebrow: e.target.value },
                          })
                        }
                        className="w-full border border-brand-light px-3.5 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#1a175a]"
                        placeholder="About ANR Hospitals"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-semibold text-brand-grey">
                          Hero Main Title <span className="text-rose-500">*</span>
                        </label>
                        <span className="text-[11px] text-neutral-400">{(settings.hero.title || '').length}/90</span>
                      </div>
                      <input
                        type="text"
                        required
                        maxLength={90}
                        value={settings.hero.title}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            hero: { ...settings.hero, title: e.target.value },
                          })
                        }
                        className="w-full border border-brand-light px-3.5 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#1a175a]"
                        placeholder="Founded with a passion for style and comfort"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-semibold text-brand-grey">
                          Hero Introductory Description <span className="text-rose-500">*</span>
                        </label>
                        <span className="text-[11px] text-neutral-400">{(settings.hero.text || '').length}/260</span>
                      </div>
                      <textarea
                        rows={3}
                        required
                        maxLength={260}
                        value={settings.hero.text}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            hero: { ...settings.hero, text: e.target.value },
                          })
                        }
                        className="w-full border border-brand-light px-3.5 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#1a175a] leading-relaxed"
                        placeholder="We are manufacturers and wholesale distributors of high-quality..."
                      />
                    </div>

                    {/* Hero Photo Upload (Unified Banner-style) */}
                    <div>
                      <label className="block text-xs font-semibold text-brand-grey mb-1.5">
                        About Hero Photo
                      </label>
                      <div
                        onClick={() => heroFileRef.current?.click()}
                        onDragEnter={(e) => { e.preventDefault(); setHeroDragging(true); }}
                        onDragOver={(e) => { e.preventDefault(); setHeroDragging(true); }}
                        onDragLeave={(e) => { e.preventDefault(); setHeroDragging(false); }}
                        onDrop={(e) => {
                          e.preventDefault();
                          setHeroDragging(false);
                          if (e.dataTransfer.files?.[0]) {
                            processImagePicker(e.dataTransfer.files[0], setHeroImageFile, setHeroImagePreview, heroFileRef);
                          }
                        }}
                        className={`relative border-2 border-dashed rounded-xl p-4 transition-all flex items-center justify-center cursor-pointer bg-neutral-50/60 ${
                          heroDragging
                            ? 'border-[#1a175a] bg-blue-50/20'
                            : 'border-brand-light hover:border-[#1a175a]'
                        }`}
                      >
                        {(() => {
                          const effectiveHeroSrc = heroImagePreview
                            ? (heroImagePreview.startsWith('data:') ? heroImagePreview : getImageUrl(heroImagePreview))
                            : DEFAULT_ABOUT_PHOTOS.hero;
                          const isDefaultHero = !heroImagePreview;
                          return (
                            <>
                              <img
                                src={effectiveHeroSrc}
                                alt="About Hero Preview"
                                onError={(e) => {
                                  e.currentTarget.onerror = null;
                                  e.currentTarget.src = DEFAULT_ABOUT_PHOTOS.hero;
                                }}
                                className="max-h-52 w-auto mx-auto rounded-lg object-contain"
                              />
                              <span className={`absolute top-3 left-3 text-[10px] font-semibold px-2.5 py-0.5 rounded-full shadow-xs ${
                                isDefaultHero
                                  ? 'bg-white text-neutral-700 border border-neutral-200'
                                  : 'bg-emerald-600 text-white'
                              }`}>
                                {isDefaultHero ? 'Default Photo (Click to replace)' : heroImageFile ? 'New File Ready' : 'Custom Photo'}
                              </span>
                              {!isDefaultHero && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setHeroImageFile(null);
                                    setHeroImagePreview('');
                                    setSettings(prev => ({ ...prev, hero: { ...prev.hero, imageUrl: '' } }));
                                    if (heroFileRef.current) heroFileRef.current.value = '';
                                  }}
                                  className="absolute top-3 right-3 bg-white hover:bg-rose-50 text-neutral-600 hover:text-rose-600 border border-neutral-200 p-1.5 rounded-full shadow-xs transition-colors"
                                  title="Revert to default storefront photo"
                                >
                                  <X size={14} />
                                </button>
                              )}
                            </>
                          );
                        })()}
                        <input
                          type="file"
                          ref={heroFileRef}
                          onChange={(e) => processImagePicker(e, setHeroImageFile, setHeroImagePreview, heroFileRef)}
                          accept="image/*"
                          className="hidden"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Hang Tags Editor */}
                <div className="bg-white rounded-2xl border border-brand-light shadow-sm p-6 space-y-4">
                  <div className="flex items-center justify-between border-b border-brand-light pb-3">
                    <div>
                      <h3 className="text-base font-semibold text-brand-text">Hero Highlight Cards</h3>
                      <p className="text-xs text-brand-grey mt-0.5">
                        Highlight cards displayed in the About Hero section.
                      </p>
                    </div>
                    {settings.hero.tags.length < 6 && (
                      <button
                        type="button"
                        onClick={handleAddTag}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 bg-blue-50 text-[#1a175a] rounded-lg hover:bg-blue-100/70 transition-colors"
                      >
                        <Plus size={14} /> Add Tag
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {settings.hero.tags.map((tag, idx) => (
                      <div
                        key={idx}
                        id={`hero-tag-${idx}`}
                        className={`h-full flex flex-col justify-between border rounded-xl p-4 space-y-3 relative group transition-all duration-300 ${
                          highlightedTagIdx === idx
                            ? 'border-[#1a175a] ring-2 ring-[#1a175a]/30 bg-blue-50/40'
                            : 'border-brand-light bg-neutral-50/50'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-[#1a175a] uppercase tracking-wider">
                            Highlight #{idx + 1}
                          </span>
                          {settings.hero.tags.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveTag(idx)}
                              className="text-neutral-400 hover:text-rose-500 p-1 transition-colors"
                              title="Delete tag"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="block text-[10px] font-semibold text-brand-grey">
                              Kicker (e.g. We are / Based in)
                            </label>
                            <span className="text-[10px] text-neutral-400">{(tag.kicker || '').length}/40</span>
                          </div>
                          <input
                            type="text"
                            maxLength={40}
                            value={tag.kicker}
                            onChange={(e) => handleTagChange(idx, 'kicker', e.target.value)}
                            className="w-full border border-brand-light bg-white px-2.5 py-1.5 rounded-lg text-xs focus:outline-none focus:border-[#1a175a]"
                            placeholder="We are"
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="block text-[10px] font-semibold text-brand-grey">
                              Tag Title (Main) *
                            </label>
                            <span className="text-[10px] text-neutral-400">{(tag.title || '').length}/100</span>
                          </div>
                          <input
                            type="text"
                            required
                            maxLength={100}
                            value={tag.title}
                            onChange={(e) => handleTagChange(idx, 'title', e.target.value)}
                            className="w-full border border-brand-light bg-white px-2.5 py-1.5 rounded-lg text-xs font-medium focus:outline-none focus:border-[#1a175a]"
                            placeholder="Manufacturers"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-semibold text-brand-grey mb-1">
                            Footer Note
                          </label>
                          <input
                            type="text"
                            value={tag.foot}
                            onChange={(e) => handleTagChange(idx, 'foot', e.target.value)}
                            className="w-full border border-brand-light bg-white px-2.5 py-1.5 rounded-lg text-xs focus:outline-none focus:border-[#1a175a]"
                            placeholder="High-quality clothing"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}

            {/* ── TAB 2: WHO WE ARE & MEDIA ──────────────────────────────── */}
            {activeTab === 'who' && (
              <motion.div
                key="who"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                <div className="bg-white rounded-2xl border border-brand-light shadow-sm p-6 space-y-6">
                  <div className="border-b border-brand-light pb-3">
                    <h3 className="text-base font-semibold text-brand-text">Company Story & Profile</h3>
                    <p className="text-xs text-brand-grey mt-0.5">
                      Section highlighting who ANR Hospitals is, where we manufacture, and what we distribute.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-brand-grey mb-1.5">
                        Section Eyebrow Badge
                      </label>
                      <input
                        type="text"
                        value={settings.who.eyebrow}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            who: { ...settings.who, eyebrow: e.target.value },
                          })
                        }
                        className="w-full border border-brand-light px-3.5 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#1a175a]"
                        placeholder="Who We Are"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-semibold text-brand-grey">
                          Section Heading <span className="text-rose-500">*</span>
                        </label>
                        <span className="text-[11px] text-neutral-400">{(settings.who.title || '').length}/80</span>
                      </div>
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={settings.who.title}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            who: { ...settings.who, title: e.target.value },
                          })
                        }
                        className="w-full border border-brand-light px-3.5 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#1a175a]"
                        placeholder="Manufacturers and wholesale distributors"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-semibold text-brand-grey">
                          Story & Manufacturing Narrative <span className="text-rose-500">*</span>
                        </label>
                        <span className="text-[11px] text-neutral-400">{(settings.who.text || '').length}/600</span>
                      </div>
                      <textarea
                        rows={4}
                        required
                        maxLength={600}
                        value={settings.who.text}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            who: { ...settings.who, text: e.target.value },
                          })
                        }
                        className="w-full border border-brand-light px-3.5 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#1a175a] leading-relaxed"
                        placeholder="High-quality men's wear, kid's wear, shorts, cargo pants, 3/4ths and stylish T-shirts, made and supplied from Coimbatore."
                      />
                    </div>
                  </div>

                  {/* Who We Are + Hero Photos Side by Side */}
                  <div className="border-t border-brand-light pt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-semibold text-brand-grey mb-0.5">
                          Company Story Photo
                        </label>
                        <p className="text-[11px] text-brand-grey">
                          Displayed next to the company story on the About page. PNG, JPG, or WebP up to 5MB.
                        </p>
                      </div>

                    <div
                      onClick={() => whoFileRef.current?.click()}
                      onDragEnter={(e) => { e.preventDefault(); setWhoDragging(true); }}
                      onDragOver={(e) => { e.preventDefault(); setWhoDragging(true); }}
                      onDragLeave={(e) => { e.preventDefault(); setWhoDragging(false); }}
                      onDrop={(e) => {
                        e.preventDefault();
                        setWhoDragging(false);
                        if (e.dataTransfer.files?.[0]) {
                          processImagePicker(e.dataTransfer.files[0], setWhoImageFile, setWhoImagePreview, whoFileRef);
                        }
                      }}
                      className={`relative border-2 border-dashed rounded-xl p-4 transition-all flex items-center justify-center cursor-pointer bg-neutral-50/60 ${
                        whoDragging
                          ? 'border-[#1a175a] bg-blue-50/20'
                          : 'border-brand-light hover:border-[#1a175a]'
                      }`}
                    >
                      {(() => {
                        const effectiveWhoSrc = whoImagePreview
                          ? (whoImagePreview.startsWith('data:') ? whoImagePreview : getImageUrl(whoImagePreview))
                          : DEFAULT_ABOUT_PHOTOS.who;
                        const isDefaultWho = !whoImagePreview;
                        return (
                          <>
                            <img
                              src={effectiveWhoSrc}
                              alt="Company Story Banner Preview"
                              onError={(e) => {
                                e.currentTarget.onerror = null;
                                e.currentTarget.src = DEFAULT_ABOUT_PHOTOS.who;
                              }}
                              className="max-h-52 w-auto mx-auto rounded-lg object-contain"
                            />
                            <span className={`absolute top-3 left-3 text-[10px] font-semibold px-2.5 py-0.5 rounded-full shadow-xs ${
                              isDefaultWho
                                ? 'bg-white text-neutral-700 border border-neutral-200'
                                : 'bg-emerald-600 text-white'
                            }`}>
                              {isDefaultWho ? 'Default Photo (Click to replace)' : whoImageFile ? 'New File Ready' : 'Custom Photo'}
                            </span>
                            {!isDefaultWho && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setWhoImageFile(null);
                                  setWhoImagePreview('');
                                  setSettings(prev => ({ ...prev, who: { ...prev.who, imageUrl: '' } }));
                                  if (whoFileRef.current) whoFileRef.current.value = '';
                                }}
                                className="absolute top-3 right-3 bg-white hover:bg-rose-50 text-neutral-600 hover:text-rose-600 border border-neutral-200 p-1.5 rounded-full shadow-xs transition-colors"
                                title="Revert to default storefront photo"
                              >
                                <X size={14} />
                              </button>
                            )}
                          </>
                        );
                      })()}
                      <input
                        type="file"
                        ref={whoFileRef}
                        onChange={(e) => processImagePicker(e, setWhoImageFile, setWhoImagePreview, whoFileRef)}
                        accept="image/*"
                        className="hidden"
                      />
                    </div>
                    </div>

                    {/* Company Story Inset Photo Upload (Independent from Hero Photo) */}
                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-semibold text-brand-grey mb-0.5">
                          Company Story Inset Photo
                        </label>
                        <p className="text-[11px] text-brand-grey">
                          Displayed as the overlapping inset photo in the Company Story section on the About page. PNG, JPG, or WebP up to 5MB.
                        </p>
                      </div>
                      <div
                        onClick={() => whoInsetRef.current?.click()}
                        onDragEnter={(e) => { e.preventDefault(); setWhoInsetDragging(true); }}
                        onDragOver={(e) => { e.preventDefault(); setWhoInsetDragging(true); }}
                        onDragLeave={(e) => { e.preventDefault(); setWhoInsetDragging(false); }}
                        onDrop={(e) => {
                          e.preventDefault();
                          setWhoInsetDragging(false);
                          if (e.dataTransfer.files?.[0]) {
                            processImagePicker(e.dataTransfer.files[0], setWhoInsetFile, setWhoInsetPreview, whoInsetRef);
                          }
                        }}
                        className={`relative border-2 border-dashed rounded-xl p-4 transition-all flex items-center justify-center cursor-pointer bg-neutral-50/60 ${
                          whoInsetDragging
                            ? 'border-[#1a175a] bg-blue-50/20'
                            : 'border-brand-light hover:border-[#1a175a]'
                        }`}
                      >
                        {(() => {
                          const effectiveWhoInsetSrc = whoInsetPreview
                            ? (whoInsetPreview.startsWith('data:') ? whoInsetPreview : getImageUrl(whoInsetPreview))
                            : DEFAULT_ABOUT_PHOTOS.whoInset;
                          const isDefaultWhoInset = !whoInsetPreview;
                          return (
                            <>
                              <img
                                src={effectiveWhoInsetSrc}
                                alt="Company Story Inset Preview"
                                onError={(e) => {
                                  e.currentTarget.onerror = null;
                                  e.currentTarget.src = DEFAULT_ABOUT_PHOTOS.whoInset;
                                }}
                                className="max-h-52 w-auto mx-auto rounded-lg object-contain"
                              />
                              <span className={`absolute top-3 left-3 text-[10px] font-semibold px-2.5 py-0.5 rounded-full shadow-xs ${
                                isDefaultWhoInset
                                  ? 'bg-white text-neutral-700 border border-neutral-200'
                                  : 'bg-emerald-600 text-white'
                              }`}>
                                {isDefaultWhoInset ? 'Default Photo (Click to replace)' : whoInsetFile ? 'New File Ready' : 'Custom Photo'}
                              </span>
                              {!isDefaultWhoInset && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setWhoInsetFile(null);
                                    setWhoInsetPreview('');
                                    setSettings(prev => ({ ...prev, who: { ...prev.who, insetImageUrl: '' } }));
                                    if (whoInsetRef.current) whoInsetRef.current.value = '';
                                  }}
                                  className="absolute top-3 right-3 bg-white hover:bg-rose-50 text-neutral-600 hover:text-rose-600 border border-neutral-200 p-1.5 rounded-full shadow-xs transition-colors"
                                  title="Revert to default storefront photo"
                                >
                                  <X size={14} />
                                </button>
                              )}
                            </>
                          );
                        })()}
                        <input
                          type="file"
                          ref={whoInsetRef}
                          onChange={(e) => processImagePicker(e, setWhoInsetFile, setWhoInsetPreview, whoInsetRef)}
                          accept="image/*"
                          className="hidden"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* What We Make Card Editor */}
                <div className="bg-white rounded-2xl border border-brand-light shadow-sm p-6 space-y-4">
                  <div className="flex items-center justify-between border-b border-brand-light pb-3">
                    <div>
                      <h3 className="text-base font-semibold text-brand-text">What We Make (Product List Card)</h3>
                      <p className="text-xs text-brand-grey mt-0.5">
                        Editable 2-column product list shown inside the Who We Are section.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const newIdx = (settings.who.whatWeMakeItems || []).length;
                        setSettings((prev) => ({
                          ...prev,
                          who: {
                            ...prev.who,
                            whatWeMakeItems: [
                              ...(prev.who.whatWeMakeItems || []),
                              { name: '', href: '/products' },
                            ],
                          },
                        }));
                        scrollAndHighlight(`what-we-make-${newIdx}`);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 bg-blue-50 text-[#1a175a] rounded-lg hover:bg-blue-100/70 transition-colors"
                    >
                      <Plus size={14} /> Add Item
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-brand-grey mb-1.5">
                      Card Header Title
                    </label>
                    <input
                      type="text"
                      value={settings.who.whatWeMakeTitle || ''}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          who: { ...prev.who, whatWeMakeTitle: e.target.value },
                        }))
                      }
                      className="w-full max-w-md border border-brand-light px-3.5 py-2 rounded-lg text-sm focus:outline-none focus:border-[#1a175a]"
                      placeholder="What we make"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {(settings.who.whatWeMakeItems || []).map((item, idx) => (
                      <div
                        key={idx}
                        id={`what-we-make-${idx}`}
                        className={`flex items-center gap-2 border rounded-xl p-3 transition-all duration-300 ${
                          highlightedKey === `what-we-make-${idx}`
                            ? 'border-[#1a175a] ring-2 ring-[#1a175a]/30 bg-blue-50/40'
                            : 'border-brand-light bg-neutral-50/50'
                        }`}
                      >
                        <div className="flex-1 space-y-2">
                          <input
                            type="text"
                            value={item.name || ''}
                            onChange={(e) => {
                              const next = [...(settings.who.whatWeMakeItems || [])];
                              next[idx] = { ...next[idx], name: e.target.value };
                              setSettings((prev) => ({
                                ...prev,
                                who: { ...prev.who, whatWeMakeItems: next },
                              }));
                            }}
                            className="w-full border border-brand-light bg-white px-2.5 py-1.5 rounded-lg text-xs font-medium focus:outline-none focus:border-[#1a175a]"
                            placeholder="Item name (e.g. Scrub Suits)"
                          />
                          <StorefrontLinkInput
                            value={item.href || ''}
                            onChange={(val) => {
                              const next = [...(settings.who.whatWeMakeItems || [])];
                              next[idx] = { ...next[idx], href: val };
                              setSettings((prev) => ({
                                ...prev,
                                who: { ...prev.who, whatWeMakeItems: next },
                              }));
                            }}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] text-brand-grey"
                            placeholder="Link path (e.g. /products?category=scrub-suits)"
                          />
                        </div>
                        {(settings.who.whatWeMakeItems || []).length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setSettings((prev) => ({
                                ...prev,
                                who: {
                                  ...prev.who,
                                  whatWeMakeItems: prev.who.whatWeMakeItems.filter((_, i) => i !== idx),
                                },
                              }))
                            }
                            className="text-neutral-400 hover:text-rose-500 p-1.5 transition-colors"
                            title="Remove item"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Bottom 4 Trust Boxes Editor */}
                <div className="bg-white rounded-2xl border border-brand-light shadow-sm p-6 space-y-4">
                  <div className="flex items-center justify-between border-b border-brand-light pb-3">
                    <div>
                      <h3 className="text-base font-semibold text-brand-text">Who We Are — Bottom Trust Boxes</h3>
                      <p className="text-xs text-brand-grey mt-0.5">
                        The 4 highlight boxes displayed below the Who We Are section.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const newIdx = (settings.who.pillars || []).length;
                        setSettings((prev) => ({
                          ...prev,
                          who: {
                            ...prev.who,
                            pillars: [
                              ...(prev.who.pillars || []),
                              { title: '', sub: '', icon: 'shield' },
                            ],
                          },
                        }));
                        scrollAndHighlight(`trust-box-${newIdx}`);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 bg-blue-50 text-[#1a175a] rounded-lg hover:bg-blue-100/70 transition-colors"
                    >
                      <Plus size={14} /> Add Box
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {(settings.who.pillars || []).map((pillar, idx) => (
                      <div
                        key={idx}
                        id={`trust-box-${idx}`}
                        className={`border rounded-xl p-4 space-y-2.5 transition-all duration-300 ${
                          highlightedKey === `trust-box-${idx}`
                            ? 'border-[#1a175a] ring-2 ring-[#1a175a]/30 bg-blue-50/40'
                            : 'border-brand-light bg-neutral-50/50'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-[#1a175a] uppercase tracking-wider">
                            Box #{idx + 1}
                          </span>
                          {(settings.who.pillars || []).length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setSettings((prev) => ({
                                  ...prev,
                                  who: {
                                    ...prev.who,
                                    pillars: prev.who.pillars.filter((_, i) => i !== idx),
                                  },
                                }))
                              }
                              className="text-neutral-400 hover:text-rose-500 p-1 transition-colors"
                              title="Delete box"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[10px] font-semibold text-brand-grey mb-1">
                              Box Title
                            </label>
                            <input
                              type="text"
                              value={pillar.title || ''}
                              onChange={(e) => {
                                const next = [...(settings.who.pillars || [])];
                                next[idx] = { ...next[idx], title: e.target.value };
                                setSettings((prev) => ({
                                  ...prev,
                                  who: { ...prev.who, pillars: next },
                                }));
                              }}
                              className="w-full border border-brand-light bg-white px-2.5 py-1.5 rounded-lg text-xs font-medium focus:outline-none focus:border-[#1a175a]"
                              placeholder="Quality"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-brand-grey mb-1">
                              Icon
                            </label>
                            <select
                              value={pillar.icon || 'shield'}
                              onChange={(e) => {
                                const next = [...(settings.who.pillars || [])];
                                next[idx] = { ...next[idx], icon: e.target.value };
                                setSettings((prev) => ({
                                  ...prev,
                                  who: { ...prev.who, pillars: next },
                                }));
                              }}
                              className="w-full border border-brand-light bg-white px-2.5 py-1.5 rounded-lg text-xs focus:outline-none focus:border-[#1a175a]"
                            >
                              <option value="shield">Shield (Quality)</option>
                              <option value="scissors">Scissors (Craftsmanship)</option>
                              <option value="truck">Truck (Reliability)</option>
                              <option value="heart">Heart (Healthcare)</option>
                              <option value="sparkles">Sparkles</option>
                              <option value="check">Check</option>
                              <option value="target">Target</option>
                              <option value="clock">Clock</option>
                            </select>
                          </div>
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-brand-grey mb-1">
                            Subtitle
                          </label>
                          <input
                            type="text"
                            value={pillar.sub || ''}
                            onChange={(e) => {
                              const next = [...(settings.who.pillars || [])];
                              next[idx] = { ...next[idx], sub: e.target.value };
                              setSettings((prev) => ({
                                ...prev,
                                who: { ...prev.who, pillars: next },
                              }));
                            }}
                            className="w-full border border-brand-light bg-white px-2.5 py-1.5 rounded-lg text-xs focus:outline-none focus:border-[#1a175a]"
                            placeholder="Premium Fabric & Finish"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}

            {/* ── TAB 3: SUPERIOR FABRICS ───────────────────────────────── */}
            {activeTab === 'fabrics' && (
              <motion.div
                key="fabrics"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                <div className="bg-white rounded-2xl border border-brand-light shadow-sm p-6 space-y-6">
                  <div className="border-b border-brand-light pb-3">
                    <h3 className="text-base font-semibold text-brand-text">Our Fabrics Showcase</h3>
                    <p className="text-xs text-brand-grey mt-0.5">
                      Highlight the superior fabrics crafted into garments for durability, comfort, and trends.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-brand-grey mb-1.5">
                        Section Eyebrow Badge
                      </label>
                      <input
                        type="text"
                        value={settings.fabrics.eyebrow}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            fabrics: { ...settings.fabrics, eyebrow: e.target.value },
                          })
                        }
                        className="w-full border border-brand-light px-3.5 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#1a175a]"
                        placeholder="Superior Materials"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-brand-grey mb-1.5">
                        Section Title
                      </label>
                      <input
                        type="text"
                        value={settings.fabrics.title}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            fabrics: { ...settings.fabrics, title: e.target.value },
                          })
                        }
                        className="w-full border border-brand-light px-3.5 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#1a175a]"
                        placeholder="Superior fabrics, chosen with care"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-xs font-semibold text-brand-grey mb-1.5">
                        Section Subtitle / Description
                      </label>
                      <input
                        type="text"
                        maxLength={400}
                        value={settings.fabrics.text}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            fabrics: { ...settings.fabrics, text: e.target.value },
                          })
                        }
                        className="w-full border border-brand-light px-3.5 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#1a175a]"
                        placeholder="We use superior fabrics to ensure durability, comfort, and the latest trends..."
                      />
                    </div>
                  </div>

                  {/* Fabrics Tag Manager */}
                  <div className="border-t border-brand-light pt-6 space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-brand-grey mb-1">
                        Active Fabrics ({settings.fabrics.list.length})
                      </label>
                      <p className="text-[11px] text-brand-grey mb-3">
                        Fabric photos in the client directory automatically map by name (e.g. 2-way Lycra, Loopknit, NS Fabric, Pure Cotton).
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2.5 p-4 rounded-xl bg-neutral-50/70 border border-brand-light min-h-[70px]">
                      {settings.fabrics.list.map((fabric) => (
                        <span
                          key={fabric}
                          className="inline-flex items-center gap-1.5 bg-white border border-[#1a175a]/40 text-brand-text px-3 py-1.5 rounded-full text-xs font-medium shadow-xs"
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-[#1a175a]" />
                          {fabric}
                          <button
                            type="button"
                            onClick={() => handleRemoveFabric(fabric)}
                            className="text-neutral-400 hover:text-rose-500 ml-1"
                            title={`Remove ${fabric}`}
                          >
                            <X size={13} />
                          </button>
                        </span>
                      ))}
                    </div>

                    <div className="flex gap-2 max-w-md pt-1">
                      <input
                        id="fabric-pill-input"
                        type="text"
                        value={newFabric}
                        onChange={(e) => {
                          setNewFabric(e.target.value);
                          if (fabricInputError) setFabricInputError('');
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddFabric(e);
                          }
                        }}
                        className={`flex-1 border px-3 py-2 rounded-lg text-xs focus:outline-none focus:border-[#1a175a] transition-all duration-300 ${
                          fabricInputError || highlightedKey === 'fabric-pill-input'
                            ? 'border-rose-500 ring-2 ring-rose-400/40 bg-rose-50/40'
                            : 'border-brand-light bg-white'
                        }`}
                        placeholder="Add new fabric name (e.g. Linen Blend)..."
                      />
                      <button
                        type="button"
                        onClick={handleAddFabric}
                        className="px-4 py-2 bg-[#1a175a] text-white rounded-lg text-xs font-semibold hover:bg-[#120f40] transition-colors inline-flex items-center gap-1"
                      >
                        <Plus size={14} /> Add
                      </button>
                    </div>
                    {fabricInputError && (
                      <p className="text-[11px] font-medium text-rose-600 mt-1">{fabricInputError}</p>
                    )}
                  </div>
                </div>

                {/* Fabric Right-Side 4 Feature Boxes Editor */}
                <div className="bg-white rounded-2xl border border-brand-light shadow-sm p-6 space-y-4">
                  <div className="flex items-center justify-between border-b border-brand-light pb-3">
                    <div>
                      <h3 className="text-base font-semibold text-brand-text">Fabric Feature Boxes (Right Side)</h3>
                      <p className="text-xs text-brand-grey mt-0.5">
                        Numbered feature cards displayed on the right side of the Fabric section.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const newIdx = (fabricFeatures.features || []).length;
                        setFabricFeatures((prev) => ({
                          ...prev,
                          features: [
                            ...(prev.features || []),
                            {
                              title: '',
                              badge: '',
                              metric: '',
                              description: '',
                            },
                          ],
                        }));
                        scrollAndHighlight(`fabric-box-${newIdx}`);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 bg-blue-50 text-[#1a175a] rounded-lg hover:bg-blue-100/70 transition-colors"
                    >
                      <Plus size={14} /> Add Box
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {(fabricFeatures.features || []).map((feat, idx) => (
                      <div
                        key={idx}
                        id={`fabric-box-${idx}`}
                        className={`border rounded-xl p-4 space-y-3 transition-all duration-300 ${
                          highlightedKey === `fabric-box-${idx}`
                            ? 'border-[#1a175a] ring-2 ring-[#1a175a]/30 bg-blue-50/40'
                            : 'border-brand-light bg-neutral-50/50'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-[#1a175a] uppercase tracking-wider">
                            Box #{String(idx + 1).padStart(2, '0')}
                          </span>
                          {(fabricFeatures.features || []).length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setFabricFeatures((prev) => ({
                                  ...prev,
                                  features: prev.features.filter((_, i) => i !== idx),
                                }))
                              }
                              className="text-neutral-400 hover:text-rose-500 p-1 transition-colors"
                              title="Delete box"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>

                        <div>
                          <label className="block text-[10px] font-semibold text-brand-grey mb-1">
                            Box Title
                          </label>
                          <input
                            type="text"
                            value={feat.title || ''}
                            onChange={(e) => {
                              const next = [...(fabricFeatures.features || [])];
                              next[idx] = { ...next[idx], title: e.target.value };
                              setFabricFeatures((prev) => ({ ...prev, features: next }));
                            }}
                            className="w-full border border-brand-light bg-white px-2.5 py-1.5 rounded-lg text-xs font-medium focus:outline-none focus:border-[#1a175a]"
                            placeholder="Fluid-Repellent Barrier"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-semibold text-brand-grey mb-1">
                            Metric / Sub-label
                          </label>
                          <input
                            type="text"
                            value={feat.metric || ''}
                            onChange={(e) => {
                              const next = [...(fabricFeatures.features || [])];
                              next[idx] = { ...next[idx], metric: e.target.value };
                              setFabricFeatures((prev) => ({ ...prev, features: next }));
                            }}
                            className="w-full border border-brand-light bg-white px-2.5 py-1.5 rounded-lg text-xs focus:outline-none focus:border-[#1a175a]"
                            placeholder="210 GSM Twill"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-semibold text-brand-grey mb-1">
                            Description
                          </label>
                          <textarea
                            rows={2}
                            value={feat.description || feat.desc || ''}
                            onChange={(e) => {
                              const next = [...(fabricFeatures.features || [])];
                              next[idx] = { ...next[idx], description: e.target.value };
                              setFabricFeatures((prev) => ({ ...prev, features: next }));
                            }}
                            className="w-full border border-brand-light bg-white px-2.5 py-1.5 rounded-lg text-xs focus:outline-none focus:border-[#1a175a] leading-relaxed"
                            placeholder="Feature description..."
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}

            {/* ── TAB 4: MISSION & CORE VALUES ──────────────────────────── */}
            {activeTab === 'mission' && (
              <motion.div
                key="mission"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                {/* Mission Text & Title */}
                <div className="bg-white rounded-2xl border border-brand-light shadow-sm p-6 space-y-4">
                  <div className="border-b border-brand-light pb-3">
                    <h3 className="text-base font-semibold text-brand-text">Mission Statement</h3>
                    <p className="text-xs text-brand-grey mt-0.5">
                      Core brand philosophy. Wrap phrases in <code className="bg-neutral-100 px-1 py-0.5 rounded text-[#1a175a] font-mono">**double asterisks**</code> to emphasize them with a gold italic style.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-brand-grey mb-1.5">
                        Mission Heading Title
                      </label>
                      <input
                        type="text"
                        value={settings.missionTitle}
                        onChange={(e) => setSettings({ ...settings, missionTitle: e.target.value })}
                        className="w-full border border-brand-light px-3.5 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#1a175a]"
                        placeholder="Our mission"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-brand-grey mb-1.5">
                        Values Subheading Title
                      </label>
                      <input
                        type="text"
                        value={settings.valuesTitle}
                        onChange={(e) => setSettings({ ...settings, valuesTitle: e.target.value })}
                        className="w-full border border-brand-light px-3.5 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#1a175a]"
                        placeholder="What we stand for"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-xs font-semibold text-brand-grey mb-1.5">
                        Mission Statement Text <span className="text-rose-500">*</span>
                      </label>
                      <textarea
                        rows={4}
                        required
                        maxLength={300}
                        value={settings.mission}
                        onChange={(e) =>
                          setSettings({ ...settings, mission: e.target.value })
                        }
                        className="w-full border border-brand-light px-3.5 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#1a175a] leading-relaxed"
                        placeholder="To deliver exceptional clothing that combines **modern fashion** with **unmatched comfort**..."
                      />
                    </div>
                  </div>

                  {/* Live Highlight Preview */}
                  <div className="p-4 bg-[#FBF7EE] rounded-xl border border-[#BEA266]/40">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#7A5F28] block mb-1.5">
                      Live Accent Preview
                    </span>
                    <p className="font-playfair text-base sm:text-lg text-black leading-relaxed">
                      {settings.mission.split('**').map((part, i) =>
                        i % 2 === 1 ? (
                          <span
                            key={i}
                            className="font-medium text-[#7A5F28] italic px-1"
                          >
                            {part}
                          </span>
                        ) : (
                          <span key={i}>{part}</span>
                        )
                      )}
                    </p>
                  </div>
                </div>

                {/* Mission Collage Images */}
                <div className="bg-white rounded-2xl border border-brand-light shadow-sm p-6 space-y-4">
                  <div className="border-b border-brand-light pb-3">
                    <h3 className="text-base font-semibold text-brand-text">Mission Section Collage Images</h3>
                    <p className="text-xs text-brand-grey mt-0.5">
                      The large craftsmanship photo and smaller overlapping framed detail photo on the About page.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Main Craftsmanship Image */}
                    <div className="border border-brand-light rounded-xl p-4 bg-neutral-50/50 space-y-3">
                      <span className="text-xs font-bold text-brand-text block">
                        Main Collage Photo (Large)
                      </span>
                      <div
                        onClick={() => missionMainRef.current?.click()}
                        onDragEnter={(e) => { e.preventDefault(); setMissionMainDragging(true); }}
                        onDragOver={(e) => { e.preventDefault(); setMissionMainDragging(true); }}
                        onDragLeave={(e) => { e.preventDefault(); setMissionMainDragging(false); }}
                        onDrop={(e) => {
                          e.preventDefault();
                          setMissionMainDragging(false);
                          if (e.dataTransfer.files?.[0]) {
                            processImagePicker(e.dataTransfer.files[0], setMissionMainFile, setMissionMainPreview, missionMainRef);
                          }
                        }}
                        className={`border-2 border-dashed rounded-xl h-56 overflow-hidden flex flex-col items-center justify-center cursor-pointer transition-all bg-white ${
                          missionMainDragging
                            ? 'border-[#1a175a] bg-blue-50/20'
                            : 'border-brand-light hover:border-[#1a175a]'
                        }`}
                      >
                        {(() => {
                          const effectiveMainSrc = missionMainPreview
                            ? (missionMainPreview.startsWith('data:') ? missionMainPreview : getImageUrl(missionMainPreview))
                            : getImageUrl(DEFAULT_ABOUT_PHOTOS.missionMain);
                          const isDefaultMain = !missionMainPreview;
                          return (
                            <div className="relative h-full w-full overflow-hidden group">
                              <img
                                src={effectiveMainSrc}
                                alt="Mission Main Preview"
                                onError={(e) => {
                                  e.currentTarget.onerror = null;
                                  e.currentTarget.src = DEFAULT_ABOUT_PHOTOS.missionMain;
                                }}
                                className="h-full w-full object-contain"
                              />
                              <span className={`absolute bottom-2 left-2 text-[9px] font-semibold px-2 py-0.5 rounded-full shadow ${
                                isDefaultMain ? 'bg-white/95 text-neutral-700' : 'bg-emerald-600 text-white'
                              }`}>
                                {isDefaultMain ? 'Default Photo (Click to replace)' : 'Custom Photo'}
                              </span>
                              {!isDefaultMain && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setMissionMainFile(null);
                                    setMissionMainPreview('');
                                    setSettings(prev => ({
                                      ...prev,
                                      missionImages: { ...prev.missionImages, main: '' },
                                    }));
                                    if (missionMainRef.current) missionMainRef.current.value = '';
                                  }}
                                  title="Revert to default photo"
                                  className="absolute top-2 right-2 bg-black/70 hover:bg-rose-600 text-white p-1 rounded-full"
                                >
                                  <Trash2 size={12} />
                                </button>
                              )}
                            </div>
                          );
                        })()}
                        <input
                          type="file"
                          ref={missionMainRef}
                          onChange={(e) => processImagePicker(e, setMissionMainFile, setMissionMainPreview, missionMainRef)}
                          accept="image/*"
                          className="hidden"
                        />
                      </div>
                    </div>

                    {/* Accent Detail Image */}
                    <div className="border border-brand-light rounded-xl p-4 bg-neutral-50/50 space-y-3">
                      <span className="text-xs font-bold text-brand-text block">
                        Accent Detail Photo (Overlapping)
                      </span>
                      <div
                        onClick={() => missionAccentRef.current?.click()}
                        onDragEnter={(e) => { e.preventDefault(); setMissionAccentDragging(true); }}
                        onDragOver={(e) => { e.preventDefault(); setMissionAccentDragging(true); }}
                        onDragLeave={(e) => { e.preventDefault(); setMissionAccentDragging(false); }}
                        onDrop={(e) => {
                          e.preventDefault();
                          setMissionAccentDragging(false);
                          if (e.dataTransfer.files?.[0]) {
                            processImagePicker(e.dataTransfer.files[0], setMissionAccentFile, setMissionAccentPreview, missionAccentRef);
                          }
                        }}
                        className={`border-2 border-dashed rounded-xl h-56 overflow-hidden flex flex-col items-center justify-center cursor-pointer transition-all bg-white ${
                          missionAccentDragging
                            ? 'border-[#1a175a] bg-blue-50/20'
                            : 'border-brand-light hover:border-[#1a175a]'
                        }`}
                      >
                        {(() => {
                          const effectiveAccentSrc = missionAccentPreview
                            ? (missionAccentPreview.startsWith('data:') ? missionAccentPreview : getImageUrl(missionAccentPreview))
                            : DEFAULT_ABOUT_PHOTOS.missionAccent;
                          const isDefaultAccent = !missionAccentPreview;
                          return (
                            <div className="relative h-full w-full overflow-hidden group">
                              <img
                                src={effectiveAccentSrc}
                                alt="Mission Accent Preview"
                                onError={(e) => {
                                  e.currentTarget.onerror = null;
                                  e.currentTarget.src = DEFAULT_ABOUT_PHOTOS.missionAccent;
                                }}
                                className="h-full w-full object-contain"
                              />
                              <span className={`absolute bottom-2 left-2 text-[9px] font-semibold px-2 py-0.5 rounded-full shadow ${
                                isDefaultAccent ? 'bg-white/95 text-neutral-700' : 'bg-emerald-600 text-white'
                              }`}>
                                {isDefaultAccent ? 'Default Photo (Click to replace)' : 'Custom Photo'}
                              </span>
                              {!isDefaultAccent && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setMissionAccentFile(null);
                                    setMissionAccentPreview('');
                                    setSettings(prev => ({
                                      ...prev,
                                      missionImages: { ...prev.missionImages, accent: '' },
                                    }));
                                    if (missionAccentRef.current) missionAccentRef.current.value = '';
                                  }}
                                  title="Revert to default photo"
                                  className="absolute top-2 right-2 bg-black/70 hover:bg-rose-600 text-white p-1 rounded-full"
                                >
                                  <Trash2 size={12} />
                                </button>
                              )}
                            </div>
                          );
                        })()}
                        <input
                          type="file"
                          ref={missionAccentRef}
                          onChange={(e) => processImagePicker(e, setMissionAccentFile, setMissionAccentPreview, missionAccentRef)}
                          accept="image/*"
                          className="hidden"
                        />
                      </div>
                    </div>

                    {/* Diamond 2: Aprons / Top-Right */}
                    <div className="border border-neutral-200 rounded-xl p-4 bg-white">
                      <label className="block text-xs font-semibold text-neutral-700 mb-2">
                        Collage Image 3 (Top-Right)
                      </label>
                      <div
                        onClick={() => missionAnrCareRef.current?.click()}
                        className="relative group h-56 w-full rounded-xl border-2 border-dashed border-brand-light hover:border-[#1a175a] bg-white overflow-hidden cursor-pointer flex items-center justify-center transition-colors"
                      >
                        <img
                          src={missionAnrCarePreview ? (missionAnrCarePreview.startsWith('data:') ? missionAnrCarePreview : getImageUrl(missionAnrCarePreview)) : getImageUrl(DEFAULT_ABOUT_PHOTOS.missionAnrCare)}
                          alt="Aprons Collage"
                          className="w-full h-full object-contain"
                        />
                        {missionAnrCarePreview && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setMissionAnrCareFile(null);
                              setMissionAnrCarePreview('');
                              if (missionAnrCareRef.current) missionAnrCareRef.current.value = '';
                            }}
                            className="absolute top-2 right-2 bg-black/70 hover:bg-red-600 text-white p-1.5 rounded-full"
                            title="Reset to default"
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                        <input
                          type="file"
                          ref={missionAnrCareRef}
                          onChange={(e) => processImagePicker(e, setMissionAnrCareFile, setMissionAnrCarePreview, missionAnrCareRef)}
                          accept="image/*"
                          className="hidden"
                        />
                      </div>
                    </div>

                    {/* Diamond 3: Underscrubs / Bottom-Left */}
                    <div className="border border-neutral-200 rounded-xl p-4 bg-white">
                      <label className="block text-xs font-semibold text-neutral-700 mb-2">
                        Collage Image 4 (Bottom-Left)
                      </label>
                      <div
                        onClick={() => missionInHouseRef.current?.click()}
                        className="relative group h-56 w-full rounded-xl border-2 border-dashed border-brand-light hover:border-[#1a175a] bg-white overflow-hidden cursor-pointer flex items-center justify-center transition-colors"
                      >
                        <img
                          src={missionInHousePreview ? (missionInHousePreview.startsWith('data:') ? missionInHousePreview : getImageUrl(missionInHousePreview)) : getImageUrl(DEFAULT_ABOUT_PHOTOS.missionInHouse)}
                          alt="Underscrubs Collage"
                          className="w-full h-full object-contain"
                        />
                        {missionInHousePreview && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setMissionInHouseFile(null);
                              setMissionInHousePreview('');
                              if (missionInHouseRef.current) missionInHouseRef.current.value = '';
                            }}
                            className="absolute top-2 right-2 bg-black/70 hover:bg-red-600 text-white p-1.5 rounded-full"
                            title="Reset to default"
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                        <input
                          type="file"
                          ref={missionInHouseRef}
                          onChange={(e) => processImagePicker(e, setMissionInHouseFile, setMissionInHousePreview, missionInHouseRef)}
                          accept="image/*"
                          className="hidden"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Core Values */}
                <div className="bg-white rounded-2xl border border-brand-light shadow-sm p-6 space-y-4">
                  <div className="border-b border-brand-light pb-3">
                    <h3 className="text-base font-semibold text-brand-text">What We Stand For (Core Values Pills)</h3>
                    <p className="text-xs text-brand-grey mt-0.5">
                      Pill badges displayed in the mission section.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2.5 p-4 rounded-xl bg-neutral-50/70 border border-brand-light min-h-[70px]">
                    {settings.values.map((val) => (
                      <span
                        key={val}
                        className="inline-flex items-center gap-1.5 bg-white border border-[#1a175a]/40 text-brand-text px-3 py-1.5 rounded-full text-xs font-medium shadow-xs"
                      >
                        <CheckCircle2 size={13} className="text-[#1a175a]" />
                        {val}
                        <button
                          type="button"
                          onClick={() => handleRemoveValue(val)}
                          className="text-neutral-400 hover:text-rose-500 ml-1"
                          title={`Remove ${val}`}
                        >
                          <X size={13} />
                        </button>
                      </span>
                    ))}
                  </div>

                  <div className="flex gap-2 max-w-md pt-1">
                    <input
                      id="core-value-input"
                      type="text"
                      value={newValue}
                      onChange={(e) => {
                        setNewValue(e.target.value);
                        if (valueInputError) setValueInputError('');
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddValue(e);
                        }
                      }}
                      className={`flex-1 border px-3 py-2 rounded-lg text-xs focus:outline-none focus:border-[#1a175a] transition-all duration-300 ${
                        valueInputError || highlightedKey === 'core-value-input'
                          ? 'border-rose-500 ring-2 ring-rose-400/40 bg-rose-50/40'
                          : 'border-brand-light bg-white'
                      }`}
                      placeholder="Add value (e.g. Ethical Sourcing)..."
                    />
                    <button
                      type="button"
                      onClick={handleAddValue}
                      className="px-4 py-2 bg-[#1a175a] text-white rounded-lg text-xs font-semibold hover:bg-[#120f40] transition-colors inline-flex items-center gap-1"
                    >
                      <Plus size={14} /> Add
                    </button>
                  </div>
                  {valueInputError && (
                    <p className="text-[11px] font-medium text-rose-600 mt-1">{valueInputError}</p>
                  )}
                </div>
              </motion.div>
            )}

            {/* ── BULK & INSTITUTIONS TAB ────────────────────────────────── */}
            {activeTab === 'bulk' && (
              <motion.div
                key="bulk"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                <p className="text-sm text-brand-grey">
                  These settings control the About page.{' '}
                  <a href="/settings?tab=Bulk+Order+Tiers" className="font-semibold text-indigo-800 underline">Edit the bulk order form and pricing</a>
                </p>
                {/* Left Dark Card Content */}
                <div className="bg-white rounded-2xl border border-brand-light shadow-sm p-6 space-y-4">
                  <div className="border-b border-brand-light pb-3">
                    <h3 className="text-base font-semibold text-brand-text">Ordering Uniforms Card</h3>
                    <p className="text-xs text-brand-grey mt-0.5">
                      The navy highlight card on the left of the Bulk &amp; Institutions section.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-brand-grey mb-1.5">Eyebrow</label>
                      <input
                        type="text"
                        maxLength={60}
                        value={settings.bulkSection?.eyebrow || ''}
                        onChange={(e) => setSettings((prev) => ({ ...prev, bulkSection: { ...prev.bulkSection, eyebrow: e.target.value } }))}
                        className="w-full border border-brand-light px-3.5 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#1a175a]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-brand-grey mb-1.5">Button Label</label>
                      <input
                        type="text"
                        maxLength={40}
                        value={settings.bulkSection?.button || ''}
                        onChange={(e) => setSettings((prev) => ({ ...prev, bulkSection: { ...prev.bulkSection, button: e.target.value } }))}
                        className="w-full border border-brand-light px-3.5 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#1a175a]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-brand-grey mb-1.5">Heading Line 1</label>
                      <input
                        type="text"
                        maxLength={50}
                        value={settings.bulkSection?.titleLine1 || ''}
                        onChange={(e) => setSettings((prev) => ({ ...prev, bulkSection: { ...prev.bulkSection, titleLine1: e.target.value } }))}
                        className="w-full border border-brand-light px-3.5 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#1a175a]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-brand-grey mb-1.5">Heading Line 2 (Accent)</label>
                      <input
                        type="text"
                        maxLength={50}
                        value={settings.bulkSection?.titleLine2 || ''}
                        onChange={(e) => setSettings((prev) => ({ ...prev, bulkSection: { ...prev.bulkSection, titleLine2: e.target.value } }))}
                        className="w-full border border-brand-light px-3.5 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#1a175a]"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs font-semibold text-brand-grey mb-1.5">Description</label>
                      <textarea
                        rows={2}
                        maxLength={240}
                        value={settings.bulkSection?.text || ''}
                        onChange={(e) => setSettings((prev) => ({ ...prev, bulkSection: { ...prev.bulkSection, text: e.target.value } }))}
                        className="w-full border border-brand-light px-3.5 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#1a175a]"
                      />
                    </div>
                  </div>
                </div>

                {/* 3-Step Timeline */}
                <div className="bg-white rounded-2xl border border-brand-light shadow-sm p-6 space-y-4">
                  <div className="border-b border-brand-light pb-3">
                    <h3 className="text-base font-semibold text-brand-text">3-Step Order Process</h3>
                    <p className="text-xs text-brand-grey mt-0.5">
                      Steps displayed to the right of the Bulk Order card.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {(settings.bulkSection?.steps || []).map((step, idx) => (
                      <div key={idx} className="border border-brand-light rounded-xl p-4 bg-neutral-50/50 space-y-3">
                        <span className="text-[11px] font-bold text-[#1a175a] uppercase tracking-wider">Step #{idx + 1}</span>
                        <div>
                          <label className="block text-[10px] font-semibold text-brand-grey mb-1">Step Title</label>
                          <input
                            type="text"
                            maxLength={50}
                            value={step.title || ''}
                            onChange={(e) => {
                              const next = [...(settings.bulkSection?.steps || [])];
                              next[idx] = { ...next[idx], title: e.target.value };
                              setSettings((prev) => ({ ...prev, bulkSection: { ...prev.bulkSection, steps: next } }));
                            }}
                            className="w-full border border-brand-light bg-white px-2.5 py-1.5 rounded-lg text-xs font-medium focus:outline-none focus:border-[#1a175a]"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-brand-grey mb-1">Description</label>
                          <textarea
                            rows={3}
                            maxLength={200}
                            value={step.text || ''}
                            onChange={(e) => {
                              const next = [...(settings.bulkSection?.steps || [])];
                              next[idx] = { ...next[idx], text: e.target.value };
                              setSettings((prev) => ({ ...prev, bulkSection: { ...prev.bulkSection, steps: next } }));
                            }}
                            className="w-full border border-brand-light bg-white px-2.5 py-1.5 rounded-lg text-xs focus:outline-none focus:border-[#1a175a]"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Who We Supply (Institutions) */}
                <div className="bg-white rounded-2xl border border-brand-light shadow-sm p-6 space-y-4">
                  <div className="flex items-center justify-between border-b border-brand-light pb-3">
                    <div>
                      <h3 className="text-base font-semibold text-brand-text">Who We Supply</h3>
                      <p className="text-xs text-brand-grey mt-0.5">
                        Institution cards displayed next to Bulk Pricing. (Edit Bulk Pricing percentages under Settings → Bulk Order Tiers.)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const newIdx = (institutionsData.items || []).length;
                        setInstitutionsData((prev) => ({
                          ...prev,
                          items: [...(prev.items || []), { title: '', sub: '', icon: 'hospital' }],
                        }));
                        scrollAndHighlight(`institution-box-${newIdx}`);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 bg-blue-50 text-[#1a175a] rounded-lg hover:bg-blue-100/70 transition-colors"
                    >
                      <Plus size={14} /> Add Institution
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {(institutionsData.items || []).map((inst, idx) => (
                      <div
                        key={idx}
                        id={`institution-box-${idx}`}
                        className={`border rounded-xl p-4 space-y-2.5 transition-all duration-300 ${
                          highlightedKey === `institution-box-${idx}`
                            ? 'border-[#1a175a] ring-2 ring-[#1a175a]/30 bg-blue-50/40'
                            : 'border-brand-light bg-neutral-50/50'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-[#1a175a] uppercase tracking-wider">
                            Institution #{idx + 1}
                          </span>
                          {(institutionsData.items || []).length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setInstitutionsData((prev) => ({
                                  ...prev,
                                  items: prev.items.filter((_, i) => i !== idx),
                                }))
                              }
                              className="text-neutral-400 hover:text-rose-500 p-1 transition-colors"
                              title="Delete institution"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-brand-grey mb-1">Title</label>
                          <input
                            type="text"
                            maxLength={60}
                            value={inst.title || ''}
                            onChange={(e) => {
                              const next = [...(institutionsData.items || [])];
                              next[idx] = { ...next[idx], title: e.target.value };
                              setInstitutionsData((prev) => ({ ...prev, items: next }));
                            }}
                            placeholder="e.g. Multi-Specialty Hospitals"
                            className="w-full border border-brand-light bg-white px-2.5 py-1.5 rounded-lg text-xs font-medium focus:outline-none focus:border-[#1a175a]"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-brand-grey mb-1">Subtitle</label>
                          <input
                            type="text"
                            maxLength={60}
                            value={inst.sub || ''}
                            onChange={(e) => {
                              const next = [...(institutionsData.items || [])];
                              next[idx] = { ...next[idx], sub: e.target.value };
                              setInstitutionsData((prev) => ({ ...prev, items: next }));
                            }}
                            placeholder="e.g. Surgical & ICU Scrubs"
                            className="w-full border border-brand-light bg-white px-2.5 py-1.5 rounded-lg text-xs focus:outline-none focus:border-[#1a175a]"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}

            {/* ── TAB 5: CONTACT & OFFICE ────────────────────────────────── */}
            {activeTab === 'contact' && (
              <motion.div
                key="contact"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                {/* CTA Ticket Box */}
                <div className="bg-white rounded-2xl border border-brand-light shadow-sm p-6 space-y-4">
                  <div className="border-b border-brand-light pb-3">
                    <h3 className="text-base font-semibold text-brand-text">Contact CTA Banner</h3>
                    <p className="text-xs text-brand-grey mt-0.5">
                      The bottom banner inviting wholesale and retail customers to get in touch.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-brand-grey mb-1.5">
                        Banner Eyebrow Badge
                      </label>
                      <input
                        type="text"
                        value={settings.contact.eyebrow}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            contact: { ...settings.contact, eyebrow: e.target.value },
                          })
                        }
                        className="w-full border border-brand-light px-3.5 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#1a175a]"
                        placeholder="Wholesale & Retail Inquiries"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-brand-grey mb-1.5">
                        Banner Heading Title
                      </label>
                      <input
                        type="text"
                        maxLength={90}
                        value={settings.contact.title}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            contact: { ...settings.contact, title: e.target.value },
                          })
                        }
                        className="w-full border border-brand-light px-3.5 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#1a175a]"
                        placeholder="Get in touch"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-brand-grey mb-1.5">
                        Button Label
                      </label>
                      <input
                        type="text"
                        value={settings.contact.button}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            contact: { ...settings.contact, button: e.target.value },
                          })
                        }
                        className="w-full border border-brand-light px-3.5 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#1a175a]"
                        placeholder="Contact us"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-brand-grey mb-1.5">
                        Button Link Target
                      </label>
                      <StorefrontLinkInput
                        value={settings.contact.to}
                        onChange={(val) =>
                          setSettings({
                            ...settings,
                            contact: { ...settings.contact, to: val },
                          })
                        }
                        className="px-3.5 py-2.5 rounded-lg text-sm"
                        placeholder="/contact"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-xs font-semibold text-brand-grey mb-1.5">
                        Subtext / Description
                      </label>
                      <textarea
                        rows={2}
                        maxLength={300}
                        value={settings.contact.text}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            contact: { ...settings.contact, text: e.target.value },
                          })
                        }
                        className="w-full border border-brand-light px-3.5 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#1a175a] leading-relaxed"
                        placeholder="Men's wear, kid's wear and ladies' wear, all in one place."
                      />
                    </div>
                  </div>
                </div>

                {/* Office & Location Details */}
                <div className="bg-white rounded-2xl border border-brand-light shadow-sm p-6 space-y-4">
                  <div className="border-b border-brand-light pb-3">
                    <h3 className="text-base font-semibold text-brand-text">Office Address & Contacts</h3>
                    <p className="text-xs text-brand-grey mt-0.5">
                      Physical manufacturing and distribution office location and contact lines.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="md:col-span-2">
                      <label className="block text-xs font-semibold text-brand-grey mb-1.5">
                        Office Card Label / Header
                      </label>
                      <input
                        type="text"
                        value={settings.office.label}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            office: { ...settings.office, label: e.target.value },
                          })
                        }
                        className="w-full border border-brand-light px-3.5 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#1a175a]"
                        placeholder="Manufacturing & Office"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-xs font-semibold text-brand-grey mb-1.5">
                        Address Lines (One line per row)
                      </label>
                      <textarea
                        rows={3}
                        value={
                          Array.isArray(settings.office.address)
                            ? settings.office.address.join('\n')
                            : settings.office.address
                        }
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            office: {
                              ...settings.office,
                              address: e.target.value.split('\n').filter(Boolean),
                            },
                          })
                        }
                        className="w-full border border-brand-light px-3.5 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#1a175a] font-mono text-xs leading-relaxed"
                        placeholder="6/154, 2nd Street, Radhithya Avenue,&#10;Checkpost, Kinathukadavu - Pollachi Main Road,&#10;Coimbatore - 642109"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-semibold text-brand-grey">
                          Official Direct Phone Line
                        </label>
                        <span
                          className={`text-[10px] font-semibold ${
                            (settings.office.phone || '').length === 10
                              ? 'text-emerald-600'
                              : 'text-amber-600'
                          }`}
                        >
                          {(settings.office.phone || '').length}/10 digits
                        </span>
                      </div>
                      <input
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        value={settings.office.phone}
                        onChange={(e) => {
                          const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 10);
                          setSettings({
                            ...settings,
                            office: { ...settings.office, phone: digitsOnly },
                          });
                        }}
                        className="w-full border border-brand-light px-3.5 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#1a175a]"
                        placeholder="9986044574"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-brand-grey mb-1.5">
                        Official Inquiries Email
                      </label>
                      <input
                        type="email"
                        value={settings.office.email}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            office: { ...settings.office, email: e.target.value },
                          })
                        }
                        className="w-full border border-brand-light px-3.5 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#1a175a]"
                        placeholder="info@anrhospitals.com"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-xs font-semibold text-brand-grey mb-1.5">
                        Google Maps Location Link
                      </label>
                      <input
                        type="text"
                        value={settings.office.mapsUrl}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            office: { ...settings.office, mapsUrl: e.target.value },
                          })
                        }
                        className="w-full border border-brand-light px-3.5 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#1a175a]"
                        placeholder="https://www.google.com/maps/..."
                      />
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {/* ── TAB 7: FAQS & SHIPPING PERKS ───────────────────────────── */}
            {activeTab === 'faqs' && (
              <motion.div
                key="faqs"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                {/* Section Header */}
                <div className="bg-white rounded-2xl border border-brand-light shadow-sm p-6 space-y-4">
                  <div className="border-b border-brand-light pb-3">
                    <h3 className="text-base font-semibold text-brand-text">Home Page &amp; FAQ Page Header</h3>
                    <p className="text-xs text-brand-grey mt-0.5">
                      Controls the FAQ section on the Home Page and the dedicated /faq page.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-brand-grey mb-1.5">Eyebrow Label</label>
                      <input
                        type="text"
                        value={faqSettings.eyebrow}
                        onChange={(e) => setFaqSettings((prev) => ({ ...prev, eyebrow: e.target.value }))}
                        className="w-full border border-brand-light px-3.5 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#1a175a]"
                        placeholder="Healthcare Procurement & Support"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-brand-grey mb-1.5">Section Title</label>
                      <input
                        type="text"
                        value={faqSettings.title}
                        onChange={(e) => setFaqSettings((prev) => ({ ...prev, title: e.target.value }))}
                        className="w-full border border-brand-light px-3.5 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#1a175a]"
                        placeholder="Frequently Asked Questions"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs font-semibold text-brand-grey mb-1.5">Subtitle</label>
                      <input
                        type="text"
                        value={faqSettings.subtitle}
                        onChange={(e) => setFaqSettings((prev) => ({ ...prev, subtitle: e.target.value }))}
                        className="w-full border border-brand-light px-3.5 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#1a175a]"
                        placeholder="Everything doctors, clinics, and hospital procurement teams need to know..."
                      />
                    </div>
                  </div>
                </div>

                {/* FAQ Items */}
                <div className="bg-white rounded-2xl border border-brand-light shadow-sm p-6 space-y-4">
                  <div className="border-b border-brand-light pb-3 flex items-center justify-between gap-4">
                    <div>
                      <h3 className="text-base font-semibold text-brand-text">Questions &amp; Answers ({faqSettings.items.length})</h3>
                      <p className="text-xs text-brand-grey mt-0.5">
                        Add, edit, or remove FAQ items displayed on the storefront.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const newIdx = faqSettings.items.length;
                        setFaqSettings((prev) => ({
                          ...prev,
                          items: [
                            ...prev.items,
                            { category: '', q: '', a: '' },
                          ],
                        }));
                        scrollAndHighlight(`faq-item-${newIdx}`);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1a175a] text-white text-xs font-semibold hover:bg-[#141247] transition-colors cursor-pointer shrink-0"
                    >
                      <Plus size={14} /> Add FAQ
                    </button>
                  </div>

                  <div className="space-y-4">
                    {faqSettings.items.map((item, idx) => (
                      <div
                        key={idx}
                        id={`faq-item-${idx}`}
                        className={`rounded-xl border p-4 space-y-3 transition-all duration-300 ${
                          highlightedKey === `faq-item-${idx}`
                            ? 'border-[#1a175a] ring-2 ring-[#1a175a]/30 bg-blue-50/40 shadow-sm'
                            : 'border-brand-light bg-neutral-50/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-xs font-bold text-[#1a175a] uppercase tracking-wider">FAQ #{idx + 1}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setFaqSettings((prev) => ({
                                ...prev,
                                items: prev.items.filter((_, i) => i !== idx),
                              }))
                            }
                            className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-700 cursor-pointer"
                          >
                            <Trash2 size={13} /> Remove
                          </button>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-brand-grey mb-1">Category</label>
                            <input
                              type="text"
                              value={item.category || ''}
                              onChange={(e) =>
                                setFaqSettings((prev) => ({
                                  ...prev,
                                  items: prev.items.map((it, i) => (i === idx ? { ...it, category: e.target.value } : it)),
                                }))
                              }
                              className="w-full border border-brand-light bg-white px-3 py-2 rounded-lg text-sm focus:outline-none focus:border-[#1a175a]"
                              placeholder="Products & Sizing"
                            />
                          </div>
                          <div className="md:col-span-2">
                            <label className="block text-[11px] font-semibold text-brand-grey mb-1">Question *</label>
                            <input
                              type="text"
                              value={item.q || ''}
                              onChange={(e) =>
                                setFaqSettings((prev) => ({
                                  ...prev,
                                  items: prev.items.map((it, i) => (i === idx ? { ...it, q: e.target.value } : it)),
                                }))
                              }
                              className="w-full border border-brand-light bg-white px-3 py-2 rounded-lg text-sm focus:outline-none focus:border-[#1a175a]"
                              placeholder="Enter question..."
                            />
                          </div>
                          <div className="md:col-span-3">
                            <label className="block text-[11px] font-semibold text-brand-grey mb-1">Answer *</label>
                            <textarea
                              rows={2}
                              value={item.a || ''}
                              onChange={(e) =>
                                setFaqSettings((prev) => ({
                                  ...prev,
                                  items: prev.items.map((it, i) => (i === idx ? { ...it, a: e.target.value } : it)),
                                }))
                              }
                              className="w-full border border-brand-light bg-white px-3 py-2 rounded-lg text-sm focus:outline-none focus:border-[#1a175a] leading-relaxed"
                              placeholder="Enter answer..."
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Shipping & Trust Perks */}
                <div className="bg-white rounded-2xl border border-brand-light shadow-sm p-6 space-y-4">
                  <div className="border-b border-brand-light pb-3 flex items-center justify-between gap-4">
                    <div>
                      <h3 className="text-base font-semibold text-brand-text">Shipping &amp; Trust Perks ({faqSettings.shippingPerks.length})</h3>
                      <p className="text-xs text-brand-grey mt-0.5">
                        Highlight cards shown alongside the FAQ section on the Home Page.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const newIdx = faqSettings.shippingPerks.length;
                        setFaqSettings((prev) => ({
                          ...prev,
                          shippingPerks: [...prev.shippingPerks, { title: '', description: '' }],
                        }));
                        scrollAndHighlight(`faq-perk-${newIdx}`);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#1a175a] text-[#1a175a] text-xs font-semibold hover:bg-[#1a175a] hover:text-white transition-colors cursor-pointer shrink-0"
                    >
                      <Plus size={14} /> Add Perk
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {faqSettings.shippingPerks.map((perk, idx) => (
                      <div
                        key={idx}
                        id={`faq-perk-${idx}`}
                        className={`rounded-xl border p-4 space-y-2.5 transition-all duration-300 ${
                          highlightedKey === `faq-perk-${idx}`
                            ? 'border-[#1a175a] ring-2 ring-[#1a175a]/30 bg-blue-50/40 shadow-sm'
                            : 'border-brand-light bg-neutral-50/50'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-[#1a175a]">Perk #{idx + 1}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setFaqSettings((prev) => ({
                                ...prev,
                                shippingPerks: prev.shippingPerks.filter((_, i) => i !== idx),
                              }))
                            }
                            className="text-xs font-semibold text-rose-600 hover:text-rose-700 cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                        <input
                          type="text"
                          value={perk.title || ''}
                          onChange={(e) =>
                            setFaqSettings((prev) => ({
                              ...prev,
                              shippingPerks: prev.shippingPerks.map((pk, i) => (i === idx ? { ...pk, title: e.target.value } : pk)),
                            }))
                          }
                          className="w-full border border-brand-light bg-white px-3 py-2 rounded-lg text-sm font-semibold focus:outline-none focus:border-[#1a175a]"
                          placeholder="Perk title (e.g. PAN INDIA)"
                        />
                        <textarea
                          rows={2}
                          value={perk.description || ''}
                          onChange={(e) =>
                            setFaqSettings((prev) => ({
                              ...prev,
                              shippingPerks: prev.shippingPerks.map((pk, i) => (i === idx ? { ...pk, description: e.target.value } : pk)),
                            }))
                          }
                          className="w-full border border-brand-light bg-white px-3 py-2 rounded-lg text-xs focus:outline-none focus:border-[#1a175a]"
                          placeholder="Short description..."
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Sticky Save Bar */}
          <div className="bg-white rounded-2xl border border-brand-light p-4 shadow-sm flex items-center justify-between sticky bottom-4 z-10">
            <div className="text-xs text-brand-grey flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              <span>All changes reflect immediately on the website upon saving.</span>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="btn-primary flex items-center gap-2 px-6 py-2.5 font-semibold text-sm shadow-md disabled:opacity-50"
              id="site-settings-save-btn"
            >
              {saving ? (
                <>
                  <RefreshCw className="animate-spin" size={16} />
                  {uploadProgress !== null && uploadProgress > 0 ? `Uploading ${uploadProgress}%` : 'Saving Site Settings...'}
                </>
              ) : (
                <>
                  <Save size={16} />
                  Save Site Settings
                </>
              )}
            </button>
          </div>
        </form>
        )}
      </div>
    </AdminLayout>
  );
};

export default SiteSettingsAdminPage;
