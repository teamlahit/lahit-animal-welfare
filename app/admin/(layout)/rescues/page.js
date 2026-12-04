'use client';

import { useState, useEffect, useRef } from 'react';
import { CalendarDays, CheckCircle2, Edit, EyeOff, MapPin, PawPrint, Plus, Search, Trash2 } from 'lucide-react';
import Button from '@/components/ui/Button';
import Image from 'next/image';
import { uploadImage } from '@/lib/upload-image';
import styles from './rescues.module.css';

export default function AdminRescues() {
  const [rescues, setRescues] = useState([]);
  const [activeFilter, setActiveFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingRescue, setEditingRescue] = useState(null);
  const submitIntent = useRef('draft');
  const [formData, setFormData] = useState({
    name: '',
    type: '',
    location: '',
    beforeImage: '',
    afterImage: '',
    story: '',
    date: '',
    published: false
  });
  const [message, setMessage] = useState({ type: '', text: '' });
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [togglingId, setTogglingId] = useState(null);
  const [uploadingImage, setUploadingImage] = useState({ beforeImage: false, afterImage: false });

  useEffect(() => {
    fetchRescues();
  }, []);

  async function fetchRescues() {
    try {
      const res = await fetch('/api/rescues?all=true');
      const data = await res.json();
      if (data.success) {
        setRescues(data.data);
      }
    } catch (error) {
      console.error('Error fetching rescues:', error);
    } finally {
      setLoading(false);
    }
  }

  function handleChange(e) {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setMessage({ type: '', text: '' });

    const published = submitIntent.current === 'publish';
    submitIntent.current = 'draft';
    const requiredFields = [
      ['name', 'animal name'],
      ['type', 'animal type'],
      ['location', 'location'],
      ['date', 'date'],
      ['beforeImage', 'before image'],
      ['afterImage', 'after image'],
      ['story', 'story'],
    ];
    const missingFields = requiredFields
      .filter(([field]) => !String(formData[field] || '').trim())
      .map(([, label]) => label);

    if (published && missingFields.length) {
      setMessage({ type: 'error', text: `Complete these fields before publishing: ${missingFields.join(', ')}.` });
      return;
    }

    const hasDraftContent = ['name', 'location', 'date', 'beforeImage', 'afterImage', 'story']
      .some((field) => String(formData[field] || '').trim());
    if (!published && !hasDraftContent) {
      setMessage({ type: 'error', text: 'Add some story details before saving a draft.' });
      return;
    }

    setSubmitting(true);

    try {
      const url = editingRescue ? `/api/rescues/${editingRescue._id}` : '/api/rescues';
      const method = editingRescue ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...formData, published })
      });
      const data = await res.json();

      if (data.success) {
        setMessage({
          type: 'success',
          text: published
            ? (editingRescue ? 'Rescue story published.' : 'Rescue story published.')
            : 'Rescue story saved as a draft.',
        });
        fetchRescues();
        resetForm();
      } else {
        setMessage({ type: 'error', text: data.error || 'Failed to save rescue.' });
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Error saving rescue.' });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id) {
    if (!confirm('Are you sure you want to delete this rescue story?')) return;
    setDeletingId(id);

    try {
      const res = await fetch(`/api/rescues/${id}`, { method: 'DELETE' });
      const data = await res.json();
      
      if (data.success) {
        setMessage({ type: 'success', text: 'Rescue deleted successfully!' });
        fetchRescues();
      } else {
        setMessage({ type: 'error', text: 'Failed to delete rescue.' });
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Error deleting rescue.' });
    } finally {
      setDeletingId(null);
    }
  }

  async function togglePublish(rescue) {
    setTogglingId(rescue._id);
    const previousPublished = rescue.published;
    setRescues(prev => prev.map(r => 
      r._id === rescue._id ? { ...r, published: !rescue.published } : r
    ));

    try {
      const res = await fetch(`/api/rescues/${rescue._id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ published: !rescue.published })
      });
      const data = await res.json();
      
      if (!data.success) {
        setRescues(prev => prev.map(r => 
          r._id === rescue._id ? { ...r, published: previousPublished } : r
        ));
        setMessage({ type: 'error', text: data.error || 'Could not update the rescue story status.' });
      } else {
        setMessage({ type: 'success', text: !rescue.published ? 'Rescue story published.' : 'Rescue story saved as a draft.' });
      }
    } catch (error) {
      console.error('Error toggling publish:', error);
      setRescues(prev => prev.map(r => 
        r._id === rescue._id ? { ...r, published: previousPublished } : r
      ));
      setMessage({ type: 'error', text: 'Could not update the rescue story status.' });
    } finally {
      setTogglingId(null);
    }
  }

  function editRescue(rescue) {
    setEditingRescue(rescue);
    setFormData({
      name: rescue.name,
      type: rescue.type || '',
      location: rescue.location,
      beforeImage: rescue.beforeImage,
      afterImage: rescue.afterImage,
      story: rescue.story || '',
      date: rescue.date || '',
      published: rescue.published
    });
    setShowForm(true);
  }

  function resetForm() {
    setShowForm(false);
    setEditingRescue(null);
    setFormData({
      name: '',
      type: '',
      location: '',
      beforeImage: '',
      afterImage: '',
      story: '',
      date: '',
      published: false
    });
    submitIntent.current = 'draft';
    setUploadingImage({ beforeImage: false, afterImage: false });
  }

  async function handleImageUpload(fieldName, file) {
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setMessage({ type: 'error', text: 'Please choose an image file.' });
      return;
    }

    if (file.size > 8 * 1024 * 1024) {
      setMessage({ type: 'error', text: 'Image files must be smaller than 8 MB.' });
      return;
    }

    setUploadingImage(prev => ({ ...prev, [fieldName]: true }));
    setMessage({ type: '', text: '' });

    try {
      const result = await uploadImage(file);
      setFormData(prev => ({ ...prev, [fieldName]: result.url }));
      setMessage({ type: 'success', text: 'Image uploaded successfully.' });
    } catch (error) {
      setMessage({ type: 'error', text: error.message || 'Image upload failed.' });
    } finally {
      setUploadingImage(prev => ({ ...prev, [fieldName]: false }));
    }
  }

  const publishedCount = rescues.filter((rescue) => rescue.published).length;
  const draftCount = rescues.length - publishedCount;
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleRescues = rescues.filter((rescue) => {
    const matchesFilter = activeFilter === 'all' || (activeFilter === 'drafts' ? !rescue.published : rescue.published);
    const matchesSearch = !normalizedQuery || [rescue.name, rescue.type, rescue.location, rescue.date, rescue.story]
      .some((value) => String(value || '').toLowerCase().includes(normalizedQuery));
    return matchesFilter && matchesSearch;
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-primary">Loading...</div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <div>
          <span className={styles.eyebrow}>RESCUE STORIES</span>
          <h1>Your story library</h1>
          <p>Keep each animal’s rescue and recovery journey in one place.</p>
        </div>
        <div className={styles.headerActions}>
          <div className={styles.storyCounts} aria-label={`${rescues.length} total ${rescues.length === 1 ? 'story' : 'stories'}, ${draftCount} ${draftCount === 1 ? 'draft' : 'drafts'}, ${publishedCount} published`}>
            <strong>{rescues.length}</strong>
            <span>{rescues.length === 1 ? 'story' : 'stories'}</span>
            <i aria-hidden="true" />
            <span>{draftCount} {draftCount === 1 ? 'draft' : 'drafts'}</span>
            <i aria-hidden="true" />
            <span>{publishedCount} published</span>
          </div>
          <Button onClick={() => { resetForm(); setShowForm(true); }} variant="primary">
            <Plus className="mr-1 h-4 w-4" /> Add story
          </Button>
        </div>
      </header>

      {message.text && (
        <div className={`alert mb-6 ${message.type === 'success' ? 'alert-success' : 'alert-error'}`}>
          <span>{message.text}</span>
        </div>
      )}

      {showForm && (
        <div className={`card bg-base-100 shadow-sm mb-8 ${styles.formPanel}`}>
          <div className="card-body">
            <h2 className="card-title text-primary">
              {editingRescue ? 'Edit Rescue Story' : 'Add New Rescue Story'}
            </h2>
            <p className={styles.formDescription}>Save incomplete work privately as a draft. Name, type, location, date, both images, and story are required to publish.</p>
            <form onSubmit={handleSubmit}>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-primary mb-2">Animal Name</label>
                  <input
                    type="text"
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    className="input input-bordered w-full"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-primary mb-2">Animal Type</label>
                  <select
                    name="type"
                    value={formData.type}
                    onChange={handleChange}
                    className="select select-bordered w-full"
                  >
                    <option value="">Choose animal type</option>
                    <option value="Dog">Dog</option>
                    <option value="Cat">Cat</option>
                    <option value="Cow">Cow</option>
                    <option value="Bird">Bird</option>
                    <option value="Monkey">Monkey</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-primary mb-2">Location</label>
                  <input
                    type="text"
                    name="location"
                    value={formData.location}
                    onChange={handleChange}
                    className="input input-bordered w-full"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-primary mb-2">Date</label>
                  <input
                    type="text"
                    name="date"
                    value={formData.date}
                    onChange={handleChange}
                    placeholder="e.g., January 2024"
                    className="input input-bordered w-full"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-primary mb-2">Before Image</label>
                  <div className="rounded-xl border border-base-300 bg-base-200/40 p-3">
                    {formData.beforeImage ? (
                      <div className="relative h-36 w-full overflow-hidden rounded-lg mb-3">
                        <Image src={formData.beforeImage} alt="Before rescue preview" fill unoptimized className="object-cover" />
                      </div>
                    ) : (
                      <div className="flex h-36 w-full items-center justify-center rounded-lg border border-dashed border-base-300 text-sm text-primary/60 mb-3">
                        No before image selected
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-3">
                      <label className="btn btn-sm btn-primary cursor-pointer">
                        {uploadingImage.beforeImage ? 'Uploading...' : 'Upload image'}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(event) => handleImageUpload('beforeImage', event.target.files?.[0])}
                        />
                      </label>

                      {formData.beforeImage && (
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost text-error"
                          onClick={() => setFormData(prev => ({ ...prev, beforeImage: '' }))}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-primary mb-2">After Image</label>
                  <div className="rounded-xl border border-base-300 bg-base-200/40 p-3">
                    {formData.afterImage ? (
                      <div className="relative h-36 w-full overflow-hidden rounded-lg mb-3">
                        <Image src={formData.afterImage} alt="After rescue preview" fill unoptimized className="object-cover" />
                      </div>
                    ) : (
                      <div className="flex h-36 w-full items-center justify-center rounded-lg border border-dashed border-base-300 text-sm text-primary/60 mb-3">
                        No after image selected
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-3">
                      <label className="btn btn-sm btn-primary cursor-pointer">
                        {uploadingImage.afterImage ? 'Uploading...' : 'Upload image'}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(event) => handleImageUpload('afterImage', event.target.files?.[0])}
                        />
                      </label>

                      {formData.afterImage && (
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost text-error"
                          onClick={() => setFormData(prev => ({ ...prev, afterImage: '' }))}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>
                
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-primary mb-2">Story</label>
                  <textarea
                    name="story"
                    value={formData.story}
                    onChange={handleChange}
                    rows={6}
                    className="textarea textarea-bordered w-full"
                  />
                </div>
              </div>
              
              <div className="mt-8 flex flex-wrap gap-3">
                <Button
                  type="submit"
                  variant="primary"
                  loading={submitting}
                  onClick={() => { submitIntent.current = 'draft'; }}
                >
                  Save draft
                </Button>
                <Button
                  type="submit"
                  variant="success"
                  loading={submitting}
                  onClick={() => { submitIntent.current = 'publish'; }}
                >
                  Publish story
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={resetForm}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <section className={styles.library} aria-label="Rescue story library">
        <div className={styles.libraryToolbar}>
          <div className={styles.filters} role="tablist" aria-label="Filter rescue stories">
            {[
              ['all', 'All stories', rescues.length],
              ['drafts', 'Drafts', draftCount],
              ['published', 'Published', publishedCount],
            ].map(([filter, label, count]) => (
              <button
                key={filter}
                type="button"
                role="tab"
                aria-selected={activeFilter === filter}
                className={`${styles.filterButton} ${activeFilter === filter ? styles.filterButtonActive : ''}`}
                onClick={() => setActiveFilter(filter)}
              >
                {label}<span>{count}</span>
              </button>
            ))}
          </div>
          <label className={styles.searchBox}>
            <Search aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search stories"
              aria-label="Search rescue stories"
            />
          </label>
        </div>

        {visibleRescues.length === 0 ? (
          <div className={styles.emptyState}>
            <span className={styles.emptyIcon}><PawPrint aria-hidden="true" /></span>
            <h2>{rescues.length === 0 ? 'Your story library is ready' : 'No stories match this view'}</h2>
            <p>{rescues.length === 0 ? 'Add a rescue story to start documenting an animal’s recovery.' : 'Try a different filter or search term.'}</p>
            {rescues.length === 0 && (
              <Button onClick={() => { resetForm(); setShowForm(true); }} variant="primary">
                <Plus className="mr-1 h-4 w-4" /> Add your first story
              </Button>
            )}
          </div>
        ) : (
          <div className={styles.storyList}>
            {visibleRescues.map((rescue) => (
              <article key={rescue._id} className={styles.storyCard}>
                <div className={styles.photoPair}>
                  <div className={styles.photoTile}>
                    {rescue.beforeImage ? (
                      <Image src={rescue.beforeImage} alt={`${rescue.name || 'Rescue'} before treatment`} fill unoptimized className={styles.photo} />
                    ) : <PawPrint aria-hidden="true" />}
                    <span>Before</span>
                  </div>
                  <div className={styles.photoTile}>
                    {rescue.afterImage ? (
                      <Image src={rescue.afterImage} alt={`${rescue.name || 'Rescue'} during recovery`} fill unoptimized className={styles.photo} />
                    ) : <PawPrint aria-hidden="true" />}
                    <span>Recovery</span>
                  </div>
                </div>

                <div className={styles.storyInfo}>
                  <div className={styles.storyLabels}>
                    <span className={`${styles.statusBadge} ${rescue.published ? styles.statusPublished : styles.statusDraft}`}>
                      <i aria-hidden="true" />{rescue.published ? 'Published' : 'Draft'}
                    </span>
                    {rescue.type && <span className={styles.typeBadge}>{rescue.type}</span>}
                  </div>
                  <h2>{rescue.name || 'Untitled rescue story'}</h2>
                  <p className={styles.storyExcerpt}>{rescue.story || 'Add the rescue and recovery details to complete this story.'}</p>
                  <div className={styles.storyMetadata}>
                    {rescue.location && <span><MapPin aria-hidden="true" />{rescue.location}</span>}
                    {rescue.date && <span><CalendarDays aria-hidden="true" />{rescue.date}</span>}
                  </div>
                </div>

                <div className={styles.storyActions}>
                  <button type="button" onClick={() => editRescue(rescue)} className={styles.editButton}>
                    <Edit aria-hidden="true" />Edit story
                  </button>
                  <button
                    type="button"
                    onClick={() => togglePublish(rescue)}
                    disabled={togglingId === rescue._id}
                    className={rescue.published ? styles.unpublishButton : styles.publishButton}
                  >
                    {rescue.published ? <EyeOff aria-hidden="true" /> : <CheckCircle2 aria-hidden="true" />}
                    {togglingId === rescue._id ? 'Updating…' : rescue.published ? 'Unpublish' : 'Publish story'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(rescue._id)}
                    disabled={deletingId === rescue._id}
                    className={styles.deleteButton}
                    aria-label={`Delete ${rescue.name || 'rescue story'}`}
                  >
                    {deletingId === rescue._id ? '…' : <Trash2 aria-hidden="true" />}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
