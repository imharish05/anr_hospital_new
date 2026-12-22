import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Star, ShieldCheck, Save, RefreshCw, X } from 'lucide-react';
import api from '../services/api';
import toast from 'react-hot-toast';
import StorefrontLinkInput from './StorefrontLinkInput';

export const DEFAULT_REVIEWS = [
  {
    id: 'anr-static-1',
    rating: 5,
    title: 'Built for 12-Hour OT Shifts',
    body: 'ANR Hospital Garments has supplied our surgical team for over four years. The breathable fabric and relaxed cut make a real difference during long operation theatre hours, with consistent stitching in every batch.',
    productName: 'ANR Classic Unisex 5-Pocket Scrub Suit',
    productHref: '/products/scrub-suits',
    reviewerName: 'Dr. Sandeep K.',
    role: 'Senior Consultant Surgeon · Bangalore',
    isVerifiedPurchase: true,
  },
  {
    id: 'anr-static-2',
    rating: 5,
    title: 'Tailored Fit & Zero Color Fade',
    body: 'The women’s contoured scrub fit and crisp computerized department embroidery look sharp on ward rounds. Even after repeated high-temperature hospital laundering, there is no shrinkage or color bleeding.',
    productName: 'Women’s Tailored Scrub Set & Lab Coat',
    productHref: '/products/aprons',
    reviewerName: 'Dr. Meenakshi S.',
    role: 'Chief Resident, OBGYN · Multi-Speciality Hospital',
    isVerifiedPurchase: true,
  },
  {
    id: 'anr-static-3',
    rating: 5,
    title: 'Reliable Direct Factory Supply',
    body: 'Sourcing directly from ANR’s Bangalore manufacturing unit ensures timely institutional dispatches and uniform fabric quality across departments—from soft patient gowns to durable ward pant and shirt sets.',
    productName: 'Patient Gowns & Ward Uniform Sets',
    productHref: '/products/patient-gown',
    reviewerName: 'Mr. Ramesh Babu',
    role: 'Materials & Procurement Head · Healthcare Network',
    isVerifiedPurchase: true,
  },
  {
    id: 'anr-static-4',
    rating: 5,
    title: 'Autoclave-Safe OT Linens & Scrubs',
    body: 'Our ICU and operation theatre nursing staff wear ANR garments daily. They hold their shape and colour even after 121°C autoclave sterilization cycles and commercial hospital washes.',
    productName: 'OT Sterile Scrubs & Surgical Gowns',
    productHref: '/products/scrub-suits',
    reviewerName: 'Sr. Kavitha Nair',
    role: 'OT Nursing Superintendent · Kochi',
    isVerifiedPurchase: true,
  },
  {
    id: 'anr-static-5',
    rating: 5,
    title: 'Crisp Crest & Name Embroidery',
    body: 'We ordered 60 customized doctor coats with our clinic crest and individual names. Every Tajima-stitched emblem was razor sharp, and delivery reached us right on schedule.',
    productName: 'Custom Embroidered Doctor Lab Coat',
    productHref: '/products/aprons',
    reviewerName: 'Dr. Arvind Menon',
    role: 'Medical Director · Dental & Maxillofacial Clinic',
    isVerifiedPurchase: true,
  },
];

export const DEFAULT_HEADER = {
  badge: 'Verified Clinician Feedback',
  title: 'Seen in ANR Hospital Garments',
  subtitle: 'Real feedback from doctors, surgeons, nurses, and healthcare teams wearing ANR clinical uniforms.',
};

const EMPTY_FORM = {
  reviewerName: '',
  role: '',
  rating: 5,
  title: '',
  body: '',
  productName: '',
  productHref: '/products',
  isVerifiedPurchase: true,
};

const ClinicianReviewsManager = () => {
  const [header, setHeader] = useState(DEFAULT_HEADER);
  const [reviews, setReviews] = useState(DEFAULT_REVIEWS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    api
      .get('/site-settings/clinician_reviews')
      .then((res) => {
        if (!alive) return;
        const d = res.data?.data || {};
        setHeader({
          badge: d.badge || DEFAULT_HEADER.badge,
          title: d.title || DEFAULT_HEADER.title,
          subtitle: d.subtitle || DEFAULT_HEADER.subtitle,
        });
        if (Array.isArray(d.reviews) && d.reviews.length > 0) {
          setReviews(d.reviews);
        } else {
          setReviews(DEFAULT_REVIEWS);
        }
      })
      .catch(() => {
        if (alive) toast.error('Failed to load homepage clinician reviews.');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const persist = async (nextHeader, nextReviews, successMsg) => {
    setSaving(true);
    try {
      await api.put('/site-settings/clinician_reviews', {
        ...nextHeader,
        reviews: nextReviews,
      });
      toast.success(successMsg || 'Homepage clinician reviews saved.');
      return true;
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save changes.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const openAdd = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (rev) => {
    setEditingId(rev.id);
    setForm({
      reviewerName: rev.reviewerName || '',
      role: rev.role || '',
      rating: Number(rev.rating) || 5,
      title: rev.title || '',
      body: rev.body || '',
      productName: rev.productName || '',
      productHref: rev.productHref || '/products',
      isVerifiedPurchase: rev.isVerifiedPurchase !== false,
    });
    setModalOpen(true);
  };

  const handleSaveForm = async (e) => {
    e.preventDefault();
    if (!form.reviewerName.trim() || !form.title.trim() || !form.body.trim()) {
      toast.error('Reviewer name, headline, and review text are required.');
      return;
    }
    const cleanItem = {
      id: editingId || `clinician-${Date.now()}`,
      reviewerName: form.reviewerName.trim(),
      role: form.role.trim(),
      rating: Math.min(5, Math.max(1, Number(form.rating) || 5)),
      title: form.title.trim(),
      body: form.body.trim(),
      productName: form.productName.trim(),
      productHref: form.productHref.trim() || '/products',
      isVerifiedPurchase: Boolean(form.isVerifiedPurchase),
    };

    const nextReviews = editingId
      ? reviews.map((r) => (r.id === editingId ? cleanItem : r))
      : [cleanItem, ...reviews];

    const ok = await persist(
      header,
      nextReviews,
      editingId ? 'Review updated on homepage.' : 'New review added to homepage.'
    );
    if (ok) {
      setReviews(nextReviews);
      setModalOpen(false);
    }
  };

  const handleDelete = async (id) => {
    if (reviews.length <= 1) {
      toast.error('Keep at least 1 review in this section.');
      return;
    }
    const nextReviews = reviews.filter((r) => r.id !== id);
    const ok = await persist(header, nextReviews, 'Review removed.');
    if (ok) setReviews(nextReviews);
  };

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-neutral-200 p-12 text-center text-neutral-500">
        <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[#1a175a]" />
        <span className="text-xs font-medium">Loading homepage clinician reviews...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Section Heading Settings */}
      <div className="bg-white rounded-xl border border-neutral-200/80 shadow-sm p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-bold text-neutral-900">Section Header</h3>
            <p className="text-xs text-neutral-500">
              Controls the heading displayed above the &ldquo;Seen in ANR Hospital Garments&rdquo; carousel.
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => persist(header, reviews, 'Section header updated.')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1a175a] text-white text-xs font-semibold hover:bg-[#141247] disabled:opacity-50 cursor-pointer"
          >
            <Save size={14} />
            <span>Save Header</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-neutral-600 mb-1">Badge Text</label>
            <input
              type="text"
              value={header.badge}
              onChange={(e) => setHeader((p) => ({ ...p, badge: e.target.value }))}
              className="w-full px-3 py-2 text-xs border border-neutral-200 rounded-lg focus:outline-none focus:border-[#1a175a]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-600 mb-1">Section Title</label>
            <input
              type="text"
              value={header.title}
              onChange={(e) => setHeader((p) => ({ ...p, title: e.target.value }))}
              className="w-full px-3 py-2 text-xs border border-neutral-200 rounded-lg focus:outline-none focus:border-[#1a175a]"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-neutral-600 mb-1">Subtitle</label>
            <input
              type="text"
              value={header.subtitle}
              onChange={(e) => setHeader((p) => ({ ...p, subtitle: e.target.value }))}
              className="w-full px-3 py-2 text-xs border border-neutral-200 rounded-lg focus:outline-none focus:border-[#1a175a]"
            />
          </div>
        </div>
      </div>

      {/* Reviews List Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-neutral-900">
            Clinician Reviews ({reviews.length})
          </h3>
          <p className="text-xs text-neutral-500">
            Add, edit, or remove testimonials shown in the homepage carousel.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1a175a] text-white text-xs font-semibold hover:bg-[#141247] shadow-sm cursor-pointer"
        >
          <Plus size={14} />
          <span>Add Review</span>
        </button>
      </div>

      {/* Reviews Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {reviews.map((rev) => (
          <div
            key={rev.id}
            className="bg-white rounded-xl border border-neutral-200/80 shadow-sm p-5 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-0.5">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      size={13}
                      className={
                        s <= (Number(rev.rating) || 5)
                          ? 'fill-amber-400 text-amber-400'
                          : 'fill-neutral-200 text-neutral-200'
                      }
                    />
                  ))}
                </div>
                {rev.isVerifiedPurchase && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full">
                    <ShieldCheck size={11} />
                    Verified
                  </span>
                )}
              </div>

              <h4 className="text-sm font-bold text-neutral-900 mb-1">{rev.title}</h4>
              <p className="text-xs text-neutral-600 leading-relaxed line-clamp-4">{rev.body}</p>

              {rev.productName && (
                <div className="mt-3 text-[11px] text-neutral-500 bg-neutral-50 border border-neutral-100 rounded-lg px-2.5 py-1.5 truncate">
                  <span className="font-semibold text-neutral-700">Product: </span>
                  {rev.productName}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-neutral-100 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-bold text-neutral-900 truncate">{rev.reviewerName}</div>
                <div className="text-[11px] text-neutral-500 truncate">{rev.role}</div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => openEdit(rev)}
                  className="p-1.5 rounded-lg border border-neutral-200 text-neutral-600 hover:bg-neutral-100 hover:text-[#1a175a] cursor-pointer"
                  title="Edit review"
                >
                  <Pencil size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(rev.id)}
                  disabled={saving}
                  className="p-1.5 rounded-lg border border-neutral-200 text-red-600 hover:bg-red-50 cursor-pointer disabled:opacity-50"
                  title="Delete review"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-neutral-200 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-neutral-100">
              <h3 className="text-base font-bold text-neutral-900">
                {editingId ? 'Edit Clinician Review' : 'Add Clinician Review'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-neutral-500 hover:bg-neutral-100 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-neutral-600 mb-1">
                    Reviewer Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.reviewerName}
                    onChange={(e) => setForm((p) => ({ ...p, reviewerName: e.target.value }))}
                    placeholder="e.g. Dr. Sandeep K."
                    className="w-full px-3 py-2 text-xs border border-neutral-200 rounded-lg focus:outline-none focus:border-[#1a175a]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-600 mb-1">
                    Role & Location
                  </label>
                  <input
                    type="text"
                    value={form.role}
                    onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))}
                    placeholder="e.g. Consultant Surgeon · Bangalore"
                    className="w-full px-3 py-2 text-xs border border-neutral-200 rounded-lg focus:outline-none focus:border-[#1a175a]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-neutral-600 mb-1">
                    Review Headline *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                    placeholder="e.g. Built for 12-Hour OT Shifts"
                    className="w-full px-3 py-2 text-xs border border-neutral-200 rounded-lg focus:outline-none focus:border-[#1a175a]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-600 mb-1">
                    Rating (1–5)
                  </label>
                  <select
                    value={form.rating}
                    onChange={(e) => setForm((p) => ({ ...p, rating: Number(e.target.value) }))}
                    className="w-full px-3 py-2 text-xs border border-neutral-200 rounded-lg focus:outline-none focus:border-[#1a175a] bg-white"
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>
                        {n} Star{n > 1 ? 's' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-600 mb-1">
                  Review Feedback *
                </label>
                <textarea
                  rows={4}
                  required
                  value={form.body}
                  onChange={(e) => setForm((p) => ({ ...p, body: e.target.value }))}
                  placeholder="Write the clinician feedback..."
                  className="w-full px-3 py-2 text-xs border border-neutral-200 rounded-lg focus:outline-none focus:border-[#1a175a]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-neutral-600 mb-1">
                    Product Name
                  </label>
                  <input
                    type="text"
                    value={form.productName}
                    onChange={(e) => setForm((p) => ({ ...p, productName: e.target.value }))}
                    placeholder="e.g. ANR Classic Scrub Suit"
                    className="w-full px-3 py-2 text-xs border border-neutral-200 rounded-lg focus:outline-none focus:border-[#1a175a]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-600 mb-1">
                    Product Link
                  </label>
                  <StorefrontLinkInput
                    value={form.productHref}
                    onChange={(val) => setForm((p) => ({ ...p, productHref: val }))}
                    placeholder="/products/scrub-suits"
                    className="border-neutral-200 rounded-lg text-xs"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-neutral-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isVerifiedPurchase}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, isVerifiedPurchase: e.target.checked }))
                  }
                  className="rounded border-neutral-300 text-[#1a175a]"
                />
                <span>Show Verified badge on avatar</span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-neutral-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-neutral-200 text-xs font-semibold text-neutral-600 hover:bg-neutral-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-[#1a175a] text-white text-xs font-semibold hover:bg-[#141247] disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving...' : editingId ? 'Update Review' : 'Add Review'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ClinicianReviewsManager;
