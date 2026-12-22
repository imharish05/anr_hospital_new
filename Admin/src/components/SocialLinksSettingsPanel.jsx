import { useState, useEffect } from 'react';
import {
  Plus,
  Trash2,
  Upload,
  Save,
  Check,
  RefreshCw,
  ExternalLink,
  Link2,
  X,
} from 'lucide-react';
import api from '../services/api';
import toast from 'react-hot-toast';

const PRESET_ICONS = {
  instagram: (
    <svg viewBox="0 0 24 24" className="w-full h-full">
      <defs>
        <radialGradient id="adminIgGrad" cx="30%" cy="107%" r="150%">
          <stop offset="0%" stopColor="#fdf497" />
          <stop offset="5%" stopColor="#fdf497" />
          <stop offset="45%" stopColor="#fd5949" />
          <stop offset="60%" stopColor="#d6249f" />
          <stop offset="90%" stopColor="#285AEB" />
        </radialGradient>
      </defs>
      <circle cx="12" cy="12" r="12" fill="url(#adminIgGrad)" />
      <rect x="6" y="6" width="12" height="12" rx="3.5" fill="none" stroke="#fff" strokeWidth="1.6" />
      <circle cx="12" cy="12" r="2.8" fill="none" stroke="#fff" strokeWidth="1.6" />
      <circle cx="15.5" cy="8.5" r="0.8" fill="#fff" />
    </svg>
  ),
  facebook: (
    <svg viewBox="0 0 24 24" className="w-full h-full">
      <circle cx="12" cy="12" r="12" fill="#1877F2" />
      <path d="M13.5 19v-6.2h2.1l.3-2.4h-2.4V8.8c0-.7.2-1.2 1.2-1.2h1.3V5.4c-.2 0-1-.1-1.9-.1-1.9 0-3.2 1.1-3.2 3.3v1.8H8.8v2.4h2.1V19h2.6z" fill="#fff" />
    </svg>
  ),
  youtube: (
    <svg viewBox="0 0 24 24" className="w-full h-full">
      <circle cx="12" cy="12" r="12" fill="#FF0000" />
      <path d="M17.8 9.2a1.5 1.5 0 0 0-1.1-1.1C15.7 7.8 12 7.8 12 7.8s-3.7 0-4.7.3a1.5 1.5 0 0 0-1.1 1.1c-.3 1-.3 2.8-.3 2.8s0 1.8.3 2.8a1.5 1.5 0 0 0 1.1 1.1c1 .3 4.7.3 4.7.3s3.7 0 4.7-.3a1.5 1.5 0 0 0 1.1-1.1c.3-1 .3-2.8.3-2.8s0-1.8-.3-2.8z" fill="#fff" />
      <polygon points="10.6,13.9 14.3,12 10.6,10.1" fill="#FF0000" />
    </svg>
  ),
  whatsapp: (
    <svg viewBox="0 0 24 24" className="w-full h-full">
      <circle cx="12" cy="12" r="12" fill="#25D366" />
      <path
        d="M12.04 5.5a6.45 6.45 0 0 0-5.57 9.7l-.92 3.35 3.43-.9a6.46 6.46 0 0 0 3.06.78h.01a6.46 6.46 0 0 0 6.45-6.46A6.46 6.46 0 0 0 12.04 5.5zm0 11.84h-.01a5.36 5.36 0 0 1-2.73-.75l-.2-.12-2.03.53.54-1.98-.13-.2a5.37 5.37 0 0 1 4.56-8.22 5.37 5.37 0 0 1 5.37 5.37 5.38 5.38 0 0 1-5.37 5.37zm2.94-4.02c-.16-.08-.95-.47-1.1-.52-.15-.05-.26-.08-.36.08-.11.16-.42.52-.51.63-.09.11-.19.12-.35.04-.16-.08-.68-.25-1.3-.8-.48-.43-.8-.96-.9-1.12-.09-.16-.01-.25.07-.33.07-.07.16-.19.24-.28.08-.09.11-.16.16-.27.05-.11.03-.2-.01-.28-.04-.08-.36-.87-.5-1.2-.13-.31-.26-.27-.36-.27h-.31c-.11 0-.28.04-.43.2-.15.16-.56.55-.56 1.34 0 .79.58 1.55.66 1.66.08.11 1.13 1.73 2.74 2.42.38.16.68.26.91.33.38.12.73.1 1.01.06.31-.05.95-.39 1.08-.76.13-.38.13-.7.09-.76-.04-.07-.15-.11-.31-.19z"
        fill="#fff"
      />
    </svg>
  ),
};

const buildWhatsappUrl = (raw) => {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${normalized}`;
};

const getMediaUrl = (url) => {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) return url;
  const base = (api.defaults?.baseURL || '').replace(/\/api\/?$/, '');
  return `${base}${url.startsWith('/') ? '' : '/'}${url}`;
};

const emptyDraft = () => ({
  id: `social_${Date.now().toString(36)}`,
  label: '',
  type: 'link',
  url: '',
  whatsappNumber: '',
  iconType: 'upload',
  iconKey: '',
  iconUrl: '',
  enabled: true,
});

const SocialLinksSettingsPanel = () => {
  const [links, setLinks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [uploadingId, setUploadingId] = useState(null);

  // Add-link modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [draft, setDraft] = useState(emptyDraft);
  const [draftUploading, setDraftUploading] = useState(false);

  useEffect(() => {
    let active = true;
    const fetchLinks = async () => {
      setLoading(true);
      try {
        const res = await api.get('/site-settings/social_links');
        if (active && res.data?.success && Array.isArray(res.data?.data?.links)) {
          setLinks(res.data.data.links);
        }
      } catch {
        toast.error('Failed to load social links');
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchLinks();
    return () => {
      active = false;
    };
  }, []);

  const updateItem = (id, patch) => {
    setSaved(false);
    setLinks((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const next = { ...item, ...patch };
        if (next.type === 'whatsapp') {
          next.url = buildWhatsappUrl(next.whatsappNumber);
        }
        return next;
      })
    );
  };

  const handleDelete = (id) => {
    setSaved(false);
    setLinks((prev) => prev.filter((item) => item.id !== id));
  };

  const uploadIconFile = async (file) => {
    const formData = new FormData();
    formData.append('icon', file);
    const res = await api.post('/site-settings/social-links/upload-icon', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    if (res.data?.success && res.data?.url) {
      return res.data.url;
    }
    throw new Error(res.data?.message || 'Upload failed');
  };

  const handleIconUpload = async (id, file) => {
    if (!file) return;
    setUploadingId(id);
    try {
      const url = await uploadIconFile(file);
      updateItem(id, { iconType: 'upload', iconUrl: url });
      toast.success('Icon uploaded');
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Could not upload icon');
    } finally {
      setUploadingId(null);
    }
  };

  const handleDraftIconUpload = async (file) => {
    if (!file) return;
    setDraftUploading(true);
    try {
      const url = await uploadIconFile(file);
      setDraft((prev) => ({ ...prev, iconType: 'upload', iconUrl: url }));
      toast.success('Icon uploaded');
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Could not upload icon');
    } finally {
      setDraftUploading(false);
    }
  };

  const openAddModal = () => {
    setDraft(emptyDraft());
    setModalOpen(true);
  };

  const handleAddFromModal = (e) => {
    e.preventDefault();
    const label = String(draft.label || '').trim();
    if (!label) {
      toast.error('Please enter a label');
      return;
    }
    const isWhatsapp = /whatsapp/i.test(label);
    const rawValue = String(draft.url || '').trim();
    if (!rawValue) {
      toast.error(isWhatsapp ? 'Please enter a WhatsApp number' : 'Please enter a link URL');
      return;
    }
    const newItem = {
      ...draft,
      id: `social_${Date.now().toString(36)}`,
      label,
      type: isWhatsapp ? 'whatsapp' : 'link',
      whatsappNumber: isWhatsapp ? rawValue : '',
      url: isWhatsapp ? buildWhatsappUrl(rawValue) : rawValue,
    };
    setLinks((prev) => [...prev, newItem]);
    setSaved(false);
    setModalOpen(false);
    toast.success(`Added ${label}`);
  };

  const handleSave = async () => {
    for (const item of links) {
      if (!String(item.label || '').trim()) {
        toast.error('Please enter a label for every social link');
        return;
      }
      if (item.type === 'whatsapp') {
        if (!buildWhatsappUrl(item.whatsappNumber)) {
          toast.error(`Please enter a valid WhatsApp number for "${item.label}"`);
          return;
        }
      } else if (!String(item.url || '').trim()) {
        toast.error(`Please enter a link URL for "${item.label}"`);
        return;
      }
    }

    setSaving(true);
    try {
      const payload = {
        links: links.map((item) => ({
          ...item,
          label: item.label.trim(),
          url: item.type === 'whatsapp' ? buildWhatsappUrl(item.whatsappNumber) : item.url.trim(),
        })),
      };
      const res = await api.put('/site-settings/social_links', payload);
      if (res.data?.success) {
        setSaved(true);
        toast.success('Social links saved');
        setTimeout(() => setSaved(false), 3000);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save social links');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12 text-xs text-neutral-500">
        <RefreshCw className="w-4 h-4 animate-spin mr-2" />
        Loading social links...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-100 pb-4">
        <div>
          <h2 className="text-base font-bold text-neutral-900">Social Links</h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Manage social media links &amp; icons shown in the storefront floating bar and footer.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1a175a] text-white text-xs font-semibold hover:bg-[#282479] transition-colors self-start sm:self-auto"
        >
          <Plus size={14} />
          Add Social Link
        </button>
      </div>

      {links.length === 0 ? (
        <div className="rounded-xl border border-dashed border-neutral-300 bg-neutral-50 p-8 text-center">
          <p className="text-xs text-neutral-500 mb-3">No social links configured yet.</p>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1a175a] text-white text-xs font-semibold hover:bg-[#282479]"
          >
            <Plus size={14} />
            Add your first social link
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {links.map((item) => {
            const presetSvg = item.iconType === 'preset' ? PRESET_ICONS[item.iconKey] : null;
            const uploadedSrc = item.iconUrl ? getMediaUrl(item.iconUrl) : '';
            const isWhatsapp = item.type === 'whatsapp';

            return (
              <div
                key={item.id}
                className="rounded-xl border border-neutral-200 bg-white p-4 shadow-sm space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-full bg-neutral-100 text-neutral-700 flex items-center justify-center overflow-hidden border border-neutral-200 shrink-0">
                      {item.iconType === 'upload' && uploadedSrc ? (
                        <img src={uploadedSrc} alt={item.label || 'Icon'} className="w-full h-full object-cover" />
                      ) : presetSvg ? (
                        presetSvg
                      ) : (
                        <Link2 size={18} />
                      )}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-neutral-900">
                        {item.label || 'Social Link'}
                      </p>
                      <p className="text-[11px] text-neutral-400">
                        {isWhatsapp ? 'WhatsApp (Auto-generated link)' : 'Social URL'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-neutral-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={item.enabled !== false}
                        onChange={(e) => updateItem(item.id, { enabled: e.target.checked })}
                        className="rounded border-neutral-300 text-[#1a175a] focus:ring-[#1a175a]"
                      />
                      Show on site
                    </label>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="p-1.5 rounded-lg text-neutral-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                      title="Delete social link"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-800 mb-1.5">
                      Label
                    </label>
                    <input
                      type="text"
                      value={item.label}
                      onChange={(e) => updateItem(item.id, { label: e.target.value })}
                      placeholder="e.g. Instagram, WhatsApp, LinkedIn"
                      className="w-full border border-neutral-300 rounded-lg p-2.5 text-xs text-neutral-900 focus:border-[#1a175a] focus:outline-none bg-white"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-neutral-800 mb-1.5">
                      {isWhatsapp ? 'WhatsApp Number' : 'Link URL'}
                    </label>
                    {isWhatsapp ? (
                      <div>
                        <input
                          type="text"
                          value={item.whatsappNumber || ''}
                          onChange={(e) => updateItem(item.id, { whatsappNumber: e.target.value })}
                          placeholder="Enter phone number (e.g. 9986044574)"
                          className="w-full border border-neutral-300 rounded-lg p-2.5 text-xs text-neutral-900 focus:border-[#1a175a] focus:outline-none bg-white"
                        />
                        {item.whatsappNumber && (
                          <p className="text-[11px] text-emerald-700 mt-1 flex items-center gap-1">
                            <ExternalLink size={11} />
                            Auto-generated: <span className="font-mono">{buildWhatsappUrl(item.whatsappNumber)}</span>
                          </p>
                        )}
                      </div>
                    ) : (
                      <input
                        type="url"
                        value={item.url || ''}
                        onChange={(e) => updateItem(item.id, { url: e.target.value })}
                        placeholder="https://..."
                        className="w-full border border-neutral-300 rounded-lg p-2.5 text-xs text-neutral-900 focus:border-[#1a175a] focus:outline-none bg-white"
                      />
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-neutral-100">
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer transition-colors">
                      <Upload size={13} />
                      {uploadingId === item.id ? 'Uploading...' : 'Upload Icon'}
                      <input
                        type="file"
                        accept=".png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml"
                        className="hidden"
                        disabled={uploadingId === item.id}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleIconUpload(item.id, file);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {item.iconKey && PRESET_ICONS[item.iconKey] && item.iconType === 'upload' && (
                      <button
                        type="button"
                        onClick={() => updateItem(item.id, { iconType: 'preset' })}
                        className="text-[11px] font-medium text-[#1a175a] hover:underline"
                      >
                        Use built-in {item.iconKey} icon
                      </button>
                    )}
                  </div>
                  <span className="text-[11px] text-neutral-400">
                    PNG, JPG, WEBP, or SVG (max 2 MB)
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="bg-white rounded-2xl border border-brand-light p-4 shadow-sm flex flex-wrap items-center justify-between gap-3 sticky bottom-4 z-10">
        <div className="text-xs text-brand-grey flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          <span>
            {saved ? 'All changes saved' : 'All changes reflect immediately on the website upon saving.'}
          </span>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="btn-primary flex items-center gap-2 px-6 py-2.5 font-semibold text-sm shadow-md disabled:opacity-50"
        >
          {saving ? <RefreshCw size={15} className="animate-spin" /> : <Save size={15} />}
          {saving ? 'Saving...' : 'Save Social Links'}
        </button>
      </div>

      {/* Add Social Link Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-neutral-200 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-100">
              <h3 className="text-sm font-bold text-neutral-900">Add Social Media Link</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleAddFromModal} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-800 mb-1.5">
                  Label
                </label>
                <input
                  type="text"
                  value={draft.label}
                  onChange={(e) => setDraft((prev) => ({ ...prev, label: e.target.value }))}
                  placeholder="e.g. LinkedIn, X, Threads, WhatsApp"
                  autoFocus
                  className="w-full border border-neutral-300 rounded-lg p-2.5 text-xs text-neutral-900 focus:border-[#1a175a] focus:outline-none bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-800 mb-1.5">
                  {/whatsapp/i.test(draft.label) ? 'WhatsApp Number' : 'Link URL'}
                </label>
                <input
                  type={/whatsapp/i.test(draft.label) ? 'text' : 'url'}
                  value={draft.url}
                  onChange={(e) => setDraft((prev) => ({ ...prev, url: e.target.value }))}
                  placeholder={/whatsapp/i.test(draft.label) ? 'e.g. 9986044574' : 'https://...'}
                  className="w-full border border-neutral-300 rounded-lg p-2.5 text-xs text-neutral-900 focus:border-[#1a175a] focus:outline-none bg-white"
                />
                {/whatsapp/i.test(draft.label) && draft.url && (
                  <p className="text-[11px] text-emerald-700 mt-1 flex items-center gap-1">
                    <ExternalLink size={11} />
                    Auto-generated: <span className="font-mono">{buildWhatsappUrl(draft.url)}</span>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-800 mb-1.5">
                  Icon
                </label>
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-full bg-neutral-100 text-neutral-700 flex items-center justify-center overflow-hidden border border-neutral-200 shrink-0">
                    {draft.iconUrl ? (
                      <img src={getMediaUrl(draft.iconUrl)} alt="Preview" className="w-full h-full object-cover" />
                    ) : (
                      <Link2 size={18} />
                    )}
                  </div>
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-300 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer transition-colors">
                    <Upload size={13} />
                    {draftUploading ? 'Uploading...' : draft.iconUrl ? 'Change Icon' : 'Upload Icon'}
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml"
                      className="hidden"
                      disabled={draftUploading}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleDraftIconUpload(file);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
                <p className="text-[11px] text-neutral-400 mt-1.5">PNG, JPG, WEBP, or SVG (max 2 MB)</p>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-neutral-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.enabled}
                  onChange={(e) => setDraft((prev) => ({ ...prev, enabled: e.target.checked }))}
                  className="rounded border-neutral-300 text-[#1a175a] focus:ring-[#1a175a]"
                />
                Show on site
              </label>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-neutral-300 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={draftUploading}
                  className="px-4 py-2 rounded-lg bg-[#1a175a] text-white text-xs font-semibold hover:bg-[#282479] disabled:opacity-60"
                >
                  Add Link
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default SocialLinksSettingsPanel;
