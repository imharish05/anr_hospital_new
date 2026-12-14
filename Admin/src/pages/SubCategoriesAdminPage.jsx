import { useEffect, useState, useRef, useCallback } from 'react';
import { useSelector } from 'react-redux';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Edit2, Trash2, X, Upload, RefreshCw } from 'lucide-react';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
  arrayMove,
} from '@dnd-kit/sortable';
import { restrictToVerticalAxis } from '@dnd-kit/modifiers';
import AdminLayout from '../components/AdminLayout';
import Switch from '../components/Switch';
import SortableRow from '../components/SortableRow';
import { PaginationTop, PaginationBottom } from '../components/Pagination';
import api from '../services/api';
import toast from 'react-hot-toast';
import { checkPermission } from '../utils/rbac';
import { getImageUrl } from '../utils/imageUrl';
import { safeBackdropProps } from '../utils/modalBackdrop';
import { useFormValidation, ERROR_INPUT_CLASS } from '../utils/formValidation';

const SubCategoriesAdminPage = () => {
  const { admin } = useSelector((s) => s.auth);
  const canAddSubCategory = checkPermission(admin, 'add_sub_category');
  const canEditSubCategory = checkPermission(admin, 'edit_sub_category');
  const canDeleteCategory = checkPermission(admin, 'delete_category');
  const canShowActions = canEditSubCategory || canDeleteCategory;
  const [parentCategories, setParentCategories] = useState([]);
  const [subCategories, setSubCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const [form, setForm] = useState({ categoryId: '', name: '', slug: '', isActive: true });
  const [imagePreview, setImagePreview] = useState(null);
  const [imageFile, setImageFile] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef(null);
  const [saving, setSaving] = useState(false);
  const { fieldErrors, clearFieldError, validateFields } = useFormValidation();
  const [uploadProgress, setUploadProgress] = useState(null);
  const [uploadError, setUploadError] = useState(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );
  const noSensors = useSensors();

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const categoriesRes = await api.get('/categories?all=true');
      setParentCategories(categoriesRes.data.categories || []);
      const query = `/subcategories?all=true&page=${page}&limit=${limit}${selectedCategory ? `&categoryId=${selectedCategory}` : ''}${search ? `&search=${encodeURIComponent(search)}` : ''}`;
      const subRes = await api.get(query);
      setSubCategories(subRes.data.subCategories || []);
      setTotal(subRes.data.total || 0);
      setTotalPages(subRes.data.totalPages || 1);
    } catch (err) {
      console.error(err);
      toast.error('Failed to load categories data.');
    } finally {
      setLoading(false);
    }
  }, [page, limit, search, selectedCategory]);

  useEffect(() => { loadData(); }, [loadData]);

  // Deleting the only row on the last page would otherwise show an empty table
  useEffect(() => {
    if (!loading && page > 1 && page > totalPages) {
      setPage(Math.max(1, totalPages));
    }
  }, [loading, page, totalPages]);

  // Menu order is set per parent category, and a search result is only part of the
  // list, so dragging is offered only for one category with no search active.
  const dragDisabled = !selectedCategory || search.trim() !== '';

  const handleDragEnd = async (event) => {
    const { active, over } = event;
    if (dragDisabled) return;
    if (!over || active.id === over.id) return;

    const oldIndex = subCategories.findIndex(s => s.id === active.id);
    const newIndex = subCategories.findIndex(s => s.id === over.id);
    const reordered = arrayMove(subCategories, oldIndex, newIndex);

    setSubCategories(reordered);

    try {
      await api.patch('/subcategories/reorder', {
        // Positions continue from the pages before this one
        items: reordered.map((s, idx) => ({ id: s.id, sortOrder: (page - 1) * limit + idx })),
      });
      toast.success('Order saved! Website menu updated.');
    } catch (err) {
      toast.error('Failed to save order');
      loadData();
    }
  };

  const openModal = (sub = null) => {
    loadData();
    setEditing(sub);
    setForm(sub ? {
      categoryId: String(sub.categoryId || ''),
      name: sub.name,
      slug: sub.slug || '',
      isActive: sub.isActive
    } : {
      categoryId: selectedCategory ? String(selectedCategory) : '',
      name: '',
      slug: '',
      isActive: true
    });
    setImagePreview(sub?.image || null);
    setImageFile(null);
    setUploadError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setModalOpen(true);
  };

  const handleNameChange = (e) => {
    const val = e.target.value;
    if (editing) {
      setForm(p => ({ ...p, name: val }));
    } else {
      const slugVal = val.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      setForm(p => ({ ...p, name: val, slug: slugVal }));
    }
  };

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    processFile(file);
  };

  const processFile = async (file) => {
    setUploadError(null);
    const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    const MAX_SIZE = 5 * 1024 * 1024; // 5MB

    if (!ALLOWED_TYPES.includes(file.type.toLowerCase())) {
      const msg = 'Invalid image format. Only JPEG, PNG, and WebP are allowed.';
      setUploadError(msg);
      toast.error(msg);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (file.size > MAX_SIZE) {
      const msg = `File size exceeds 5MB limit (${(file.size / (1024 * 1024)).toFixed(2)}MB). Please select an image under 5MB.`;
      setUploadError(msg);
      toast.error(msg);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    // Validate image dimensions (Square 1:1 aspect ratio, min 300x300 px)
    const dims = await new Promise((resolve) => {
      const img = new Image();
      img.src = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(img.src);
        resolve({ width: img.width, height: img.height });
      };
      img.onerror = () => {
        URL.revokeObjectURL(img.src);
        resolve(null);
      };
    });

    if (!dims) {
      const msg = 'Could not read image file. Please upload a valid image.';
      setUploadError(msg);
      toast.error(msg);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    const aspectRatio = dims.width / dims.height;
    if (aspectRatio < 0.95 || aspectRatio > 1.05) {
      const msg = `Invalid image dimensions! Sub-category image must be square (1:1 aspect ratio). Uploaded dimensions: ${dims.width}×${dims.height} px.`;
      setUploadError(msg);
      toast.error(msg);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (dims.width < 300 || dims.height < 300) {
      const msg = `Image resolution too small (${dims.width}×${dims.height} px). Minimum required resolution is 300×300 px.`;
      setUploadError(msg);
      toast.error(msg);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setImageFile(file);
    const reader = new FileReader();
    reader.onloadend = () => setImagePreview(reader.result);
    reader.readAsDataURL(file);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setUploadError(null);
    const isValid = validateFields([
      { key: 'categoryId', id: 'sub-parent', invalid: !form.categoryId, message: 'Please select a category.' },
      { key: 'name', id: 'sub-name', invalid: !form.name.trim(), message: 'Sub-category name is required.' },
      { key: 'slug', id: 'sub-slug', invalid: !form.slug.trim(), message: 'Slug is required.' },
    ]);
    if (!isValid) return;
    setSaving(true);
    setUploadProgress(0);

    try {
      const fd = new FormData();
      fd.append('name', form.name.trim());
      fd.append('slug', form.slug.trim());
      fd.append('isActive', String(form.isActive));
      fd.append('categoryId', form.categoryId);

      const file = imageFile || fileInputRef.current?.files?.[0];
      if (file) {
        if (file.size > 5 * 1024 * 1024) {
          const msg = 'Sub-category image size must not exceed 5MB.';
          setUploadError(msg);
          toast.error(msg);
          setSaving(false);
          setUploadProgress(null);
          return;
        }
        fd.append('image', file);
      }

      const config = {
        onUploadProgress: (pe) => {
          if (pe.total) {
            setUploadProgress(Math.round((pe.loaded / pe.total) * 100));
          }
        },
      };

      if (editing) {
        await api.put(`/subcategories/${editing.id}`, fd, config);
        toast.success('Sub-Category updated successfully.');
      } else {
        await api.post('/subcategories', fd, config);
        toast.success('Sub-Category created successfully.');
      }

      setModalOpen(false);
      loadData();
    } catch (err) {
      setUploadError(err.response?.data?.message || err.message || 'Failed to save sub-category');
    } finally {
      setSaving(false);
      setUploadProgress(null);
    }
  };

  const executeDelete = async (id) => {
    try {
      const deleteRes = await api.delete(`/subcategories/${id}`);
      toast.success(deleteRes.data.message || 'Sub-Category deleted successfully.');
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Failed to delete sub-category');
    }
  };

  const handleDelete = (id) => {
    toast((t) => (
      <div className="flex flex-col items-center text-center gap-2 p-1">
        <p className="text-sm font-semibold text-neutral-800">Confirm Deletion</p>
        <p className="text-xs text-neutral-600 max-w-sm">
          Are you sure you want to permanently delete this sub-category? This will delete all its linked products &amp; variants. This action cannot be undone.
        </p>
        <div className="flex justify-center items-center gap-3 mt-2 w-full">
          <button
            onClick={() => { toast.dismiss(t.id); executeDelete(id); }}
            className="px-3.5 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold uppercase tracking-wider transition-colors rounded shadow-sm"
          >
            Yes, Delete
          </button>
          <button
            onClick={() => toast.dismiss(t.id)}
            className="px-3.5 py-1.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 text-xs font-semibold uppercase tracking-wider transition-colors rounded border border-neutral-200"
          >
            Cancel
          </button>
        </div>
      </div>
    ), { duration: 6000, position: 'top-center', style: { minWidth: '350px' } });
  };

  const getParentName = (categoryId) => {
    const parent = parentCategories.find(p => p.id === categoryId);
    return parent ? parent.name : '—';
  };

  return (
    <AdminLayout title="Sub-Categories">
      <div className="flex justify-between items-center mb-6">
        <p className="text-sm text-brand-grey">
          {selectedCategory
            ? `Showing sub-categories for "${getParentName(Number(selectedCategory))}" · ${search.trim() ? 'Clear the search to reorder' : 'Drag rows to set menu order'}`
            : `${total} sub-categories · Filter by category below to reorder per menu`}
        </p>
        {canAddSubCategory && (
          <button onClick={() => openModal()} className="btn-primary flex items-center gap-2" id="add-subcat-btn" disabled={parentCategories.length === 0}>
            <Plus size={16} /> Add Sub-Category
          </button>
        )}
      </div>

      {parentCategories.length === 0 && !loading && (
        <div className="mb-6 p-4 bg-blue-50 border border-blue-200 text-[#1a175a] text-sm rounded-lg">
          Please add at least one Category before creating a sub-category.
        </div>
      )}

      
      {/* Category Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-4 scrollbar-none">
        <button
          type="button"
          onClick={() => { setSelectedCategory(''); setPage(1); }}
          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all shadow-2xs ${
            selectedCategory === ''
              ? 'bg-[#1a175a] text-white shadow-sm'
              : 'bg-white text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 border border-neutral-200'
          }`}
        >
          All Categories
        </button>
        {parentCategories.map(cat => (
          <button
            key={cat.id}
            type="button"
            onClick={() => { setSelectedCategory(String(cat.id)); setPage(1); }}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all shadow-2xs ${
              String(selectedCategory) === String(cat.id)
                ? 'bg-[#1a175a] text-white shadow-sm'
                : 'bg-white text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 border border-neutral-200'
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>
      <div className="bg-white rounded-xl shadow-sm overflow-hidden">
        <PaginationTop
          search={search}
          onSearchChange={(s) => { setSearch(s); setPage(1); }}
          searchPlaceholder="Search sub-categories..."
          currentPage={page}
          totalItems={total}
          limit={limit}
          onLimitChange={(l) => { setLimit(l); setPage(1); }}
        />
        {loading ? (
          <div className="p-6 space-y-3">
            {[...Array(6)].map((_, i) => <div key={i} className="skeleton h-12 w-full rounded-lg" />)}
          </div>
        ) : subCategories.length === 0 ? (
          <div className="p-12 text-center">
            <p className="font-playfair text-xl text-brand-grey">No sub-categories yet</p>
            {canAddSubCategory && (
              <button onClick={() => openModal()} className="btn-primary mt-4" id="add-first-subcat" disabled={parentCategories.length === 0}>Add First Sub-Category</button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <DndContext
              sensors={dragDisabled ? noSensors : sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
              modifiers={[restrictToVerticalAxis]}
            >
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-brand-light bg-brand-light/20 text-brand-grey text-xs font-semibold uppercase tracking-wider">
                    <th className="pl-3 pr-1 py-3 w-8"></th>
                    <th className="px-5 py-3 w-16">NO</th>
                    <th className="px-5 py-3 w-24">Image</th>
                    <th className="px-5 py-3">Category Name</th>
                    <th className="px-5 py-3">Sub-Category Name</th>
                    <th className="px-5 py-3 w-32">Status</th>
                    {canShowActions && <th className="px-5 py-3 w-28 text-right">Actions</th>}
                  </tr>
                </thead>
                <SortableContext
                  items={subCategories.map(s => s.id)}
                  strategy={verticalListSortingStrategy}
                >
                  <tbody className="divide-y divide-brand-light text-sm">
                    {subCategories.map((sub, idx) => (
                      <SortableRow key={sub.id} id={sub.id}>
                        <td className="px-5 py-4 font-medium text-brand-grey">{idx + 1}</td>
                        <td className="px-5 py-4">
                          <div className="w-12 h-12 rounded-lg bg-neutral-100 overflow-hidden border border-neutral-200 flex items-center justify-center shrink-0 shadow-xs">
                            {sub.image ? (
                              <img src={getImageUrl(sub.image)} alt={sub.name} className="w-full h-full object-cover" />
                            ) : (
                              <span className="text-brand-grey text-xs font-bold uppercase">{sub.name.substring(0, 2)}</span>
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-4 font-medium text-brand-text">{getParentName(sub.categoryId)}</td>
                        <td className="px-5 py-4">
                          <p className="font-semibold text-brand-text">{sub.name}</p>
                          <p className="text-xs text-brand-grey">/{sub.slug}</p>
                        </td>
                        <td className="px-5 py-4">
                          <span className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full ${
                            sub.isActive ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-gray-50 text-gray-500 border border-gray-200'
                          }`}>
                            {sub.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        {canShowActions && (
                          <td className="px-5 py-4 text-right">
                            <div className="flex justify-end gap-1.5">
                              {canEditSubCategory && (
                                <button onClick={() => openModal(sub)} className="p-2 text-brand-grey hover:text-[#1a175a] hover:bg-brand-light/30 rounded transition-colors" id={`edit-sub-${sub.id}`} title="Edit">
                                  <Edit2 size={14} />
                                </button>
                              )}
                              {canDeleteCategory && (
                                <button onClick={() => handleDelete(sub.id)} className="p-2 text-brand-grey hover:text-red-500 hover:bg-red-50 rounded transition-colors" id={`del-sub-${sub.id}`} title="Delete">
                                  <Trash2 size={14} />
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </SortableRow>
                    ))}
                  </tbody>
                </SortableContext>
              </table>
            </DndContext>
          </div>
        )}
        <PaginationBottom
          currentPage={page}
          totalPages={totalPages}
          totalItems={total}
          onPageChange={(p) => setPage(p)}
        />
      </div>

      <AnimatePresence>
        {modalOpen && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" {...safeBackdropProps(() => setModalOpen(false), !saving)}>
            <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }} className="bg-white rounded-xl w-full max-w-md shadow-xl overflow-hidden">
              <div className="flex items-center justify-between px-6 py-4 border-b border-brand-light">
                <h2 className="font-playfair text-lg font-semibold">{editing ? 'Edit Sub-Category' : 'Add Sub-Category'}</h2>
                <button onClick={() => !saving && setModalOpen(false)} className="p-1.5 hover:text-[#1a175a] focus-visible:outline-[#1a175a] transition-colors"><X size={18} /></button>
              </div>
              <form onSubmit={handleSave} noValidate className="p-6 space-y-4">
                {uploadError && (
                  <div className="text-xs text-red-500 bg-red-50 border border-red-200 p-3 rounded">{uploadError}</div>
                )}

                {/* Category Selector */}
                <div>
                  <label className="block text-xs font-medium text-brand-grey mb-1.5" htmlFor="sub-parent">Category *</label>
                  <select id="sub-parent" value={form.categoryId} onChange={e => { setForm(p => ({ ...p, categoryId: e.target.value })); clearFieldError('categoryId'); }} required className={`w-full border px-3 py-2 text-sm focus:outline-none focus:border-[#1a175a] transition-colors bg-white ${fieldErrors.categoryId ? ERROR_INPUT_CLASS : 'border-brand-light'}`}>
                    <option value="" disabled>Select category...</option>
                    {parentCategories.map(p => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                  {fieldErrors.categoryId && <p className="text-xs font-semibold text-red-600 mt-1">{fieldErrors.categoryId}</p>}
                </div>

                <div>
                  <label className="block text-xs font-medium text-brand-grey mb-1.5" htmlFor="sub-name">Sub-Category Name *</label>
                  <input id="sub-name" type="text" value={form.name} onChange={e => { handleNameChange(e); clearFieldError('name'); clearFieldError('slug'); }} required className={`w-full border px-3 py-2 text-sm focus:outline-none focus:border-[#1a175a] transition-colors ${fieldErrors.name ? ERROR_INPUT_CLASS : 'border-brand-light'}`} placeholder="e.g. Lehenga Sets" />
                  {fieldErrors.name && <p className="text-xs font-semibold text-red-600 mt-1">{fieldErrors.name}</p>}
                </div>

                <div>
                  <label className="block text-xs font-medium text-brand-grey mb-1.5" htmlFor="sub-slug">Slug *</label>
                  <input id="sub-slug" type="text" value={form.slug} onChange={e => { setForm(p => ({ ...p, slug: e.target.value })); clearFieldError('slug'); }} required className={`w-full border bg-neutral-50 px-3 py-2 text-sm focus:outline-none focus:border-[#1a175a] transition-colors ${fieldErrors.slug ? ERROR_INPUT_CLASS : 'border-brand-light'}`} placeholder="lehenga-sets" />
                  {fieldErrors.slug && <p className="text-xs font-semibold text-red-600 mt-1">{fieldErrors.slug}</p>}
                </div>

                {/* SubCategory Image upload zone */}
                <div>
                  <label className="block text-xs font-medium text-brand-grey mb-1.5">Sub-Category Image (Square 1:1 Aspect Ratio)</label>
                  <div
                    className={`border-2 border-dashed rounded-lg p-4 text-center transition-colors cursor-pointer ${
                      isDragging ? 'border-[#1a175a] bg-blue-50/50' : 'border-brand-light hover:border-[#1a175a]'
                    }`}
                    onClick={() => fileInputRef.current?.click()}
                    onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragging(false);
                      const file = e.dataTransfer.files?.[0];
                      if (file) processFile(file);
                    }}
                  >
                    {imagePreview ? (
                      <div className="relative inline-block">
                        <div className="w-32 h-32 rounded-lg border border-brand-light overflow-hidden bg-neutral-50 shadow-sm mx-auto">
                          <img src={getImageUrl(imagePreview)} alt="Sub-Category Preview" className="w-full h-full object-cover" />
                        </div>
                        <button type="button" onClick={(e) => { e.stopPropagation(); setImagePreview(null); setImageFile(null); if (fileInputRef.current) fileInputRef.current.value = ''; }} className="absolute -top-2 -right-2 bg-white p-1 rounded-full hover:bg-neutral-100 border border-brand-light shadow-md transition-colors">
                          <X size={14} className="text-brand-text" />
                        </button>
                      </div>
                    ) : (
                      <div className="py-4">
                        <Upload size={24} className="mx-auto text-brand-grey mb-1.5" />
                        <p className="text-xs text-brand-grey font-medium">Drag & drop image here, or click to upload</p>
                        <p className="text-[10px] text-brand-grey/70 mt-1 font-semibold">JPEG, PNG, WebP — max 5MB</p>
                        <p className="text-[10px] text-brand-grey/50 mt-0.5">Recommended resolution: 300×300 px (1:1 square)</p>
                      </div>
                    )}
                  </div>
                  <input ref={fileInputRef} type="file" accept="image/jpeg,image/jpg,image/png,image/webp" className="hidden" onChange={handleFileSelect} />
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <Switch checked={form.isActive} onChange={e => setForm(p => ({ ...p, isActive: typeof e === 'boolean' ? e : Boolean(e?.target?.checked) }))} id="sub-active" />
                  <label className="text-xs font-semibold text-brand-text cursor-pointer select-none" htmlFor="sub-active">Active (Visible in store)</label>
                </div>

                <div className="flex gap-3 pt-3 border-t border-brand-light">
                  <button type="button" onClick={() => setModalOpen(false)} disabled={saving} className="btn-outline flex-1" id="sub-cancel">Cancel</button>
                  <button type="submit" disabled={saving} className="btn-primary flex-1 flex items-center justify-center gap-2" id="sub-save">
                    {saving ? (
                      <>
                        <RefreshCw size={14} className="animate-spin" />
                        {uploadProgress !== null && uploadProgress > 0 ? `${uploadProgress}%` : (editing ? 'Updating...' : 'Saving...')}
                      </>
                    ) : (
                      editing ? 'Update Sub-Category' : 'Save Sub-Category'
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </AdminLayout>
  );
};

export default SubCategoriesAdminPage;
