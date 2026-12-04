'use client';

import { useState, useEffect, useRef } from 'react';
import { Trash2, Edit, Image as ImageIcon, Search, Upload, X, RotateCcw } from 'lucide-react';
import Button from '@/components/ui/Button';
import Image from 'next/image';
import { uploadImage } from '@/lib/upload-image';
import { siteAssets, siteAssetUrl } from '@/lib/site-assets';

export default function AdminMedia() {
  const [media, setMedia] = useState([]);
  const [builtInMedia, setBuiltInMedia] = useState(siteAssets.map((item) => ({ ...item, _id: `built-in:${item.url}`, sourceUrl: item.url, type: 'image', isBuiltIn: true })));
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingMedia, setEditingMedia] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [libraryView, setLibraryView] = useState('all');
  const formDialogRef = useRef(null);
  const [formData, setFormData] = useState({
    filename: '',
    url: '',
    type: 'image',
    category: 'hero',
    alt: '',
    caption: '',
    uploadedBy: 'Admin'
  });
  const [message, setMessage] = useState({ type: '', text: '' });
  const [submitting, setSubmitting] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    fetchMedia();
  }, []);

  useEffect(() => {
    const dialog = formDialogRef.current;
    if (!dialog) return;
    if (showForm && !dialog.open) dialog.showModal();
    if (!showForm && dialog.open) dialog.close();
  }, [showForm]);

  async function fetchMedia() {
    try {
      const [res, settingsRes] = await Promise.all([fetch('/api/media'), fetch('/api/media/site-assets')]);
      const [data, settingsData] = await Promise.all([res.json(), settingsRes.json()]);
      if (data.success) setMedia(data.data);
      const overrides = settingsData.success ? settingsData.data : [];
      setBuiltInMedia(siteAssets.map((asset) => {
        const override = overrides.find((item) => item.sourceUrl === asset.url);
        return {
          ...asset,
          ...override,
          _id: `built-in:${asset.url}`,
          sourceUrl: asset.url,
          url: siteAssetUrl(asset.url),
          replacementUrl: override?.replacementUrl || '',
          isOverridden: Boolean(override?.replacementUrl),
          type: 'image',
          isBuiltIn: true,
        };
      }));
    } catch (error) {
      console.error('Error fetching media:', error);
      setMessage({ type: 'error', text: 'Could not load the media library. Try refreshing the page.' });
    } finally {
      setLoading(false);
    }
  }

  function handleChange(e) {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!formData.url) {
      setMessage({ type: 'error', text: 'Please upload an image.' });
      return;
    }
    setMessage({ type: '', text: '' });
    setSubmitting(true);

    try {
      const url = editingMedia?.isBuiltIn ? '/api/media/site-assets' : editingMedia ? `/api/media/${editingMedia._id}` : '/api/media';
      const method = editingMedia ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingMedia?.isBuiltIn
          ? { sourceUrl: editingMedia.sourceUrl, replacementUrl: formData.url }
          : formData)
      });
      const data = await res.json();

      if (data.success) {
        setMessage({ type: 'success', text: editingMedia?.isBuiltIn ? 'Site image replaced successfully.' : editingMedia ? 'Media updated successfully!' : 'Media added successfully!' });
        fetchMedia();
        resetForm();
      } else {
        setMessage({ type: 'error', text: data.error || 'Failed to save media.' });
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Error saving media.' });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleImageUpload(file) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setMessage({ type: 'error', text: 'Please choose an image file.' });
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setMessage({ type: 'error', text: 'Image files must be smaller than 8 MB.' });
      return;
    }

    setUploadingImage(true);
    setMessage({ type: '', text: '' });
    try {
      const result = await uploadImage(file);
      setFormData(prev => ({ ...prev, url: result.url, filename: file.name }));
      setMessage({ type: 'success', text: 'Image uploaded successfully.' });
    } catch (error) {
      setMessage({ type: 'error', text: error.message || 'Image upload failed.' });
    } finally {
      setUploadingImage(false);
    }
  }

  async function handleDelete(id) {
    if (!confirm('Are you sure you want to delete this media?')) return;
    setDeletingId(id);

    try {
      const res = await fetch(`/api/media/${id}`, { method: 'DELETE' });
      const data = await res.json();
      
      if (data.success) {
        setMessage({ type: 'success', text: 'Media deleted successfully!' });
        fetchMedia();
      } else {
        setMessage({ type: 'error', text: 'Failed to delete media.' });
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Error deleting media.' });
    } finally {
      setDeletingId(null);
    }
  }

  async function restoreSiteAsset(item) {
    setDeletingId(item._id);
    try {
      const res = await fetch('/api/media/site-assets', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceUrl: item.sourceUrl, replacementUrl: '' }),
      });
      const data = await res.json();
      if (data.success) {
        await fetchMedia();
        setMessage({ type: 'success', text: `${item.filename} restored to its built-in image.` });
      } else {
        setMessage({ type: 'error', text: data.error || 'Could not restore the original image.' });
      }
    } catch {
      setMessage({ type: 'error', text: 'Could not restore the original image.' });
    } finally {
      setDeletingId(null);
    }
  }

  function editMedia(item) {
    setMessage({ type: '', text: '' });
    setEditingMedia(item);
    setFormData({
      filename: item.filename,
      url: item.isBuiltIn ? '' : item.url,
      type: 'image',
      category: item.category,
      alt: item.alt || '',
      caption: item.caption || '',
      uploadedBy: item.uploadedBy || 'Admin'
    });
    setShowForm(true);
  }

  function resetForm() {
    setShowForm(false);
    setEditingMedia(null);
    setFormData({
      filename: '',
      url: '',
      type: 'image',
      category: 'hero',
      alt: '',
      caption: '',
      uploadedBy: 'Admin'
    });
  }

  const allMedia = [...builtInMedia, ...media];
  const filteredMedia = allMedia.filter(item => {
    if (libraryView === 'site' && !item.isBuiltIn) return false;
    if (libraryView === 'uploads' && item.isBuiltIn) return false;
    const matchesSearch = item.filename.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (item.caption || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (item.alt || '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = !filterCategory || item.category === filterCategory;
    return matchesSearch && matchesCategory;
  });

  if (loading) {
    return (
      <div className="space-y-6" aria-label="Loading media library">
        <div className="h-12 w-56 animate-pulse rounded-lg bg-primary/10" />
        <div className="h-24 animate-pulse rounded-xl bg-primary/5" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => <div key={index} className="aspect-[4/3] animate-pulse rounded-xl bg-primary/5" />)}
        </div>
      </div>
    );
  }

  const categories = {
    hero: 'Homepage hero',
    volunteer: 'Volunteer section',
    rescue: 'Rescue stories',
    animal: 'Animal profiles',
    event: 'Events',
    general: 'General site image',
    blog: 'Blog',
  };
  const libraryViews = [
    { id: 'all', label: 'All images', count: allMedia.length },
    { id: 'site', label: 'Site images', count: builtInMedia.length },
    { id: 'uploads', label: 'Uploads', count: media.length },
  ];
  const hasFilters = searchQuery || filterCategory;

  return (
    <div className="space-y-6">
      <header className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-3xl font-black tracking-[-0.055em] text-primary sm:text-4xl">Media library</h1>
          <p className="mt-1 text-sm text-primary/55">Find and manage images used across the site.</p>
        </div>
        <Button
          onClick={() => { setMessage({ type: '', text: '' }); resetForm(); setShowForm(true); }}
          variant="primary"
          icon={Upload}
        >
          Upload image
        </Button>
      </header>

      {libraryView !== 'uploads' && (
        <div className="flex items-start gap-3 rounded-xl border border-primary/10 bg-[#f8f6f0] px-4 py-3 text-sm text-primary/70">
          <ImageIcon className="mt-0.5 h-4 w-4 shrink-0 text-primary/55" />
          <p>Site images can be replaced here and restored to their built-in version at any time. Homepage carousel slides are managed in Settings → Homepage Hero.</p>
        </div>
      )}

      {message.text && !showForm && (
        <div
          role={message.type === 'error' ? 'alert' : 'status'}
          className={`rounded-xl px-4 py-3 text-sm ${message.type === 'success' ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'}`}
        >
          {message.text}
        </div>
      )}

      <section className="space-y-4 rounded-xl border border-primary/10 bg-white p-4 sm:p-5" aria-label="Search and filter media">
        <div className="flex flex-col gap-3 sm:flex-row">
          <label className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-primary/40" />
            <input
              type="search"
              placeholder="Search by filename or description"
              className="input input-bordered h-11 w-full rounded-lg bg-white pl-10 text-sm"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              aria-label="Search media"
            />
          </label>
          <label className="sm:w-56">
            <span className="sr-only">Filter by category</span>
            <select
              className="select select-bordered h-11 w-full rounded-lg bg-white text-sm"
              value={filterCategory}
              onChange={(event) => setFilterCategory(event.target.value)}
            >
              <option value="">All categories</option>
              {Object.entries(categories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>

        <div className="flex flex-col gap-3 border-t border-primary/10 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2" aria-label="Media type">
            {libraryViews.map((view) => (
              <button
                key={view.id}
                type="button"
                aria-pressed={libraryView === view.id}
                onClick={() => setLibraryView(view.id)}
                className={`inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-semibold transition-colors ${libraryView === view.id ? 'bg-primary text-white' : 'bg-primary/5 text-primary/65 hover:bg-primary/10 hover:text-primary'}`}
              >
                {view.label}
                <span className={`text-xs ${libraryView === view.id ? 'text-white/70' : 'text-primary/40'}`}>{view.count}</span>
              </button>
            ))}
          </div>
          <p className="text-sm text-primary/50" aria-live="polite">Showing {filteredMedia.length} of {allMedia.length} images</p>
        </div>
      </section>

      {filteredMedia.length === 0 ? (
        <div className="flex min-h-64 flex-col items-center justify-center rounded-xl border border-dashed border-primary/15 bg-white px-6 text-center">
          <ImageIcon className="h-8 w-8 text-primary/30" />
          <h2 className="mt-3 text-base font-bold text-primary">{hasFilters ? 'No matching images' : libraryView === 'uploads' ? 'No uploaded images yet' : 'No images found'}</h2>
          <p className="mt-1 max-w-sm text-sm text-primary/55">{hasFilters ? 'Try a different search or category.' : 'Upload an image to add it to the library.'}</p>
          {hasFilters ? (
            <button type="button" onClick={() => { setSearchQuery(''); setFilterCategory(''); }} className="mt-4 text-sm font-bold text-primary underline underline-offset-4">Clear filters</button>
          ) : libraryView === 'uploads' ? (
            <Button onClick={() => { setMessage({ type: '', text: '' }); resetForm(); setShowForm(true); }} className="mt-4" size="sm" icon={Upload}>Upload image</Button>
          ) : null}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredMedia.map((item) => (
            <article key={item._id} className="overflow-hidden rounded-xl border border-primary/10 bg-white shadow-sm transition-shadow hover:shadow-md">
              <div className="group relative aspect-[4/3] overflow-hidden bg-[#f1f3ee]">
                {item.type === 'image' ? (
                  <Image src={item.url} alt={item.alt || item.filename} fill unoptimized className="object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                ) : (
                  <div className="flex h-full items-center justify-center"><ImageIcon className="h-10 w-10 text-primary/35" /></div>
                )}
                <span className="absolute left-3 top-3 rounded-md bg-white/95 px-2 py-1 text-[11px] font-bold text-primary shadow-sm">
                  {item.isBuiltIn ? 'Site image' : 'Upload'}
                </span>
                {item.isBuiltIn && item.isOverridden && (
                  <span className="absolute right-3 top-3 rounded-md bg-emerald-700 px-2 py-1 text-[11px] font-bold text-white shadow-sm">Replacement active</span>
                )}
              </div>

              <div className="p-4">
                <h2 className="truncate text-sm font-bold text-primary" title={item.filename}>{item.filename}</h2>
                <div className="mt-1 flex min-h-5 items-center justify-between gap-2">
                  <p className="truncate text-xs text-primary/55">{categories[item.category] || 'General site image'}</p>
                  {item.isBuiltIn && <span className="shrink-0 text-[11px] font-medium text-primary/40">{item.isOverridden ? 'Custom image' : 'Original'}</span>}
                </div>
                {(item.caption || item.alt) && <p className="mt-2 line-clamp-2 min-h-9 text-xs leading-relaxed text-primary/60">{item.caption || item.alt}</p>}

                {item.isBuiltIn ? (
                  <div className="mt-4 flex gap-2 border-t border-primary/10 pt-3">
                    <button type="button" onClick={() => editMedia(item)} className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-bold text-white hover:bg-[#164a36]" aria-label={`Replace ${item.filename}`}>
                      <Upload className="h-3.5 w-3.5" /> Replace
                    </button>
                    {item.isOverridden && (
                      <button type="button" onClick={() => restoreSiteAsset(item)} disabled={deletingId === item._id} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-primary/15 px-3 text-xs font-semibold text-primary/75 hover:bg-primary/5 disabled:opacity-50" aria-label={`Restore built-in image for ${item.filename}`}>
                        <RotateCcw className="h-3.5 w-3.5" /> Restore
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="mt-4 flex gap-2 border-t border-primary/10 pt-3">
                    <button type="button" onClick={() => editMedia(item)} className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-primary/15 text-xs font-semibold text-primary hover:bg-primary/5" aria-label={`Edit ${item.filename}`}>
                      <Edit className="h-3.5 w-3.5" /> Edit
                    </button>
                    <button type="button" onClick={() => handleDelete(item._id)} disabled={deletingId === item._id} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50" aria-label={`Delete ${item.filename}`}>
                      <Trash2 className="h-3.5 w-3.5" /> {deletingId === item._id ? 'Deleting…' : 'Delete'}
                    </button>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <dialog
        ref={formDialogRef}
        aria-labelledby="media-form-title"
        onClose={() => setShowForm(false)}
        onClick={(event) => { if (event.target === event.currentTarget) setShowForm(false); }}
        className="admin-media-dialog max-h-[90dvh] w-[calc(100vw_-_1.5rem)] max-w-xl overflow-hidden rounded-2xl border border-primary/10 bg-white p-0 text-primary shadow-2xl"
      >
        {showForm && (
          <div className="flex max-h-[90dvh] flex-col">
            <header className="flex items-start justify-between gap-4 border-b border-primary/10 px-5 py-4 sm:px-6">
              <div>
                <h2 id="media-form-title" className="text-xl font-black tracking-[-0.03em]">
                  {editingMedia?.isBuiltIn ? 'Replace site image' : editingMedia ? 'Edit image' : 'Upload image'}
                </h2>
                <p className="mt-1 text-sm text-primary/55">
                  {editingMedia?.isBuiltIn ? 'This replacement appears wherever the site uses this image.' : editingMedia ? 'Update the image details in your library.' : 'Add an image to the media library.'}
                </p>
              </div>
              <button type="button" autoFocus onClick={resetForm} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/5 text-primary/65 hover:bg-primary/10 hover:text-primary" aria-label="Close media form">
                <X className="h-4 w-4" />
              </button>
            </header>

            <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
              <div className="overflow-y-auto px-5 py-5 sm:px-6">
                {message.text && (
                  <div role={message.type === 'error' ? 'alert' : 'status'} className={`mb-4 rounded-lg px-3 py-2.5 text-sm ${message.type === 'success' ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'}`}>
                    {message.text}
                  </div>
                )}

                {editingMedia?.isBuiltIn ? (
                  <div className="mb-4 rounded-lg bg-primary/5 px-3 py-2.5 text-sm text-primary/75">
                    <span className="font-semibold">Site image:</span> {editingMedia.filename}
                  </div>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block text-sm font-semibold text-primary">
                      Filename
                      <input type="text" name="filename" value={formData.filename} onChange={handleChange} required className="input input-bordered mt-1.5 h-11 w-full rounded-lg bg-white text-sm font-normal" placeholder="animal-photo.jpg" />
                    </label>
                    <label className="block text-sm font-semibold text-primary">
                      Category
                      <select name="category" value={formData.category} onChange={handleChange} className="select select-bordered mt-1.5 h-11 w-full rounded-lg bg-white text-sm font-normal">
                        {Object.entries(categories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </select>
                    </label>
                  </div>
                )}

                <div className="mt-4">
                  <span className="block text-sm font-semibold text-primary">Image</span>
                  <div className="mt-1.5 rounded-xl border border-primary/10 bg-[#f8f6f0] p-3">
                    {formData.url || editingMedia?.isBuiltIn ? (
                      <div className="relative aspect-video overflow-hidden rounded-lg bg-primary/5">
                        <Image src={formData.url || editingMedia.url} alt={formData.alt || formData.filename || 'Media preview'} fill unoptimized className="object-contain" />
                      </div>
                    ) : (
                      <div className="flex aspect-video flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-primary/20 text-sm text-primary/45">
                        <ImageIcon className="h-8 w-8" />
                        Choose an image to preview it here
                      </div>
                    )}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-primary/50">JPG, PNG, WebP or GIF · under 8 MB</p>
                      <label htmlFor="media-image-file" className={`inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-primary/20 bg-white px-3 text-xs font-bold text-primary hover:bg-primary/5 ${uploadingImage ? 'pointer-events-none opacity-50' : ''}`}>
                        <Upload className="h-3.5 w-3.5" />
                        {uploadingImage ? 'Uploading…' : formData.url ? 'Choose another' : editingMedia?.isBuiltIn ? 'Upload replacement' : 'Choose image'}
                      </label>
                      <input id="media-image-file" type="file" accept="image/*" className="sr-only" disabled={uploadingImage} onChange={(event) => handleImageUpload(event.target.files?.[0])} />
                    </div>
                  </div>
                </div>

                {!editingMedia?.isBuiltIn && (
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <label className="block text-sm font-semibold text-primary">
                      Alt text <span className="font-normal text-primary/45">(optional)</span>
                      <input type="text" name="alt" value={formData.alt} onChange={handleChange} className="input input-bordered mt-1.5 h-11 w-full rounded-lg bg-white text-sm font-normal" placeholder="Describe the image" />
                    </label>
                    <label className="block text-sm font-semibold text-primary">
                      Caption <span className="font-normal text-primary/45">(optional)</span>
                      <input type="text" name="caption" value={formData.caption} onChange={handleChange} className="input input-bordered mt-1.5 h-11 w-full rounded-lg bg-white text-sm font-normal" placeholder="Add a short caption" />
                    </label>
                  </div>
                )}
              </div>

              <footer className="flex flex-wrap justify-end gap-2 border-t border-primary/10 px-5 py-4 sm:px-6">
                <Button type="button" variant="ghost" size="sm" onClick={resetForm}>Cancel</Button>
                <Button type="submit" variant="primary" size="sm" icon={Upload} loading={submitting} disabled={uploadingImage}>
                  {editingMedia?.isBuiltIn ? 'Replace site image' : editingMedia ? 'Save changes' : 'Add to library'}
                </Button>
              </footer>
            </form>
          </div>
        )}
      </dialog>
    </div>
  );
}
