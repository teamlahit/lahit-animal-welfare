'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import { Check, CircleAlert, Globe2, Images, Landmark, MapPin, Share2 } from 'lucide-react';
import Button from '@/components/ui/Button';
import { uploadImage } from '@/lib/upload-image';
import { siteAssetUrl } from '@/lib/site-assets';
import { PUBLIC_ADDRESS, PUBLIC_CONTACT_EMAIL } from '@/lib/site';

const defaultHeroImages = [
  { url: '/images/rescue-hero-v2.webp', alt: 'A LAHIT volunteer caring for a rescued dog in Uttarakhand', label: 'Rescue care' },
  { url: '/images/rescue-hero-v3.webp', alt: 'Volunteers caring for rescued dogs in Uttarakhand', label: 'Volunteer care' },
  { url: '/images/rescue-hero-v5.webp', alt: 'A veterinarian examining a rescued dog during a clinic check-up', label: 'Veterinary check-up' },
  { url: '/images/rescue-hero-v6.webp', alt: 'Veterinary staff providing medical treatment to a rescued animal', label: 'Animal treatment' },
];

function isInstagramUrl(value = '') {
  try {
    return new URL(value).hostname.replace('www.', '') === 'instagram.com';
  } catch {
    return false;
  }
}

function isLikelyImageSource(value = '') {
  if (value.startsWith('data:image/')) return true;
  try {
    const host = new URL(value).hostname.replace('www.', '');
    return !['instagram.com', 'facebook.com', 'youtube.com'].includes(host);
  } catch {
    return false;
  }
}

const donationIconOptions = [
  { value: 'Heart', label: 'Heart' },
  { value: 'Utensils', label: 'Meals' },
  { value: 'Syringe', label: 'Vaccination' },
  { value: 'HeartPulse', label: 'Medical care' },
  { value: 'Ambulance', label: 'Rescue' },
  { value: 'PawPrint', label: 'Animal care' },
  { value: 'HeartHandshake', label: 'Support' },
];

function normalizeSettings(data, currentHeroImages = defaultHeroImages) {
  return {
    ...data,
    contactEmail: data.contactEmail || PUBLIC_CONTACT_EMAIL,
    address: data.address || PUBLIC_ADDRESS,
    heroImages: Array.isArray(data.heroImages) ? data.heroImages : currentHeroImages.map(({ url, alt }) => ({ url, alt })),
    donationTiers: data.donationTiers || [],
    instagramPosts: (data.instagramPosts || []).map((post) => isInstagramUrl(post.image)
      ? { ...post, postUrl: post.postUrl || post.image, image: '' }
      : post),
    rescueLocations: data.rescueLocations || [],
    volunteerActivities: data.volunteerActivities || [],
  };
}

function settingsSnapshot(value) {
  return JSON.stringify(value);
}

export default function AdminSettings() {
  const [settings, setSettings] = useState({
    siteName: '',
    siteDescription: '',
    contactEmail: '',
    contactPhone: '',
    address: PUBLIC_ADDRESS,
    facebook: '',
    instagram: '',
    youtube: '',
    maintenanceMode: false,
    upiId: '',
    bankAccountName: '',
    bankAccountNumber: '',
    bankIfscCode: '',
    bankName: '',
    bankBranch: '',
    donationTiers: [],
    instagramPosts: [],
    rescueLocations: [],
    volunteerActivities: [],
    heroImages: defaultHeroImages.map(({ url, alt }) => ({ url, alt }))
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });
  const [activeTab, setActiveTab] = useState('site');
  const [savedSnapshot, setSavedSnapshot] = useState('');
  const [mediaOptions, setMediaOptions] = useState([]);
  const [selectedHeroAsset, setSelectedHeroAsset] = useState('');
  const [uploadingHeroImage, setUploadingHeroImage] = useState(false);

  const isDirty = savedSnapshot !== '' && settingsSnapshot(settings) !== savedSnapshot;

  useEffect(() => {
    fetchSettings();
    fetch('/api/media').then((res) => res.json()).then((data) => {
      if (data.success) setMediaOptions(data.data.filter((item) => item.type === 'image'));
    }).catch(() => {});
  }, []);

  async function fetchSettings() {
    try {
      const res = await fetch('/api/settings');
      const data = await res.json();
      if (data.success) {
        let currentHeroImages = defaultHeroImages;
        try {
          const homepageResponse = await fetch('/api/media/homepage');
          const homepageData = await homepageResponse.json();
          if (homepageData.success && homepageData.data.hero.length > 0) currentHeroImages = homepageData.data.hero;
        } catch {}
        const normalizedSettings = normalizeSettings(data.data, currentHeroImages);
        setSettings(normalizedSettings);
        setSavedSnapshot(settingsSnapshot(normalizedSettings));
      }
    } catch (error) {
      console.error('Error fetching settings:', error);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!isDirty) return undefined;

    const handleBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };

    const handleInternalNavigation = (event) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!link || link.target === '_blank' || link.hasAttribute('download')) return;

      const destination = new URL(link.href, window.location.href);
      if (destination.origin !== window.location.origin || destination.pathname === window.location.pathname) return;
      if (saving) {
        event.preventDefault();
        return;
      }

      const leave = window.confirm('You have unsaved settings. Leave without saving?');
      if (!leave) {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('click', handleInternalNavigation, true);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('click', handleInternalNavigation, true);
    };
  }, [isDirty, saving]);

  async function handleSubmit(e) {
    e.preventDefault();
    const incompleteTier = (settings.donationTiers || []).find((tier) => (
      !Number.isFinite(Number(tier.amount))
      || Number(tier.amount) <= 0
      || !tier.title?.trim()
      || !tier.description?.trim()
      || !tier.impact?.trim()
    ));
    if (incompleteTier) {
      setActiveTab('donation');
      setMessage({ type: 'error', text: 'Complete each donation tier’s amount, title, description, and impact before saving.' });
      return;
    }
    const incompletePost = (settings.instagramPosts || []).find((post) => !isLikelyImageSource(post.image));
    if (incompletePost) {
      setActiveTab('social');
      setMessage({ type: 'error', text: 'Each homepage Instagram card needs a display image. Upload one to continue.' });
      return;
    }
    setSaving(true);
    setMessage({ type: '', text: '' });

    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...settings,
          instagramPosts: (settings.instagramPosts || []).map(({ id, image, caption, postUrl }) => ({ id, image, caption, postUrl })),
        })
      });
      const data = await res.json();
      
      if (data.success) {
        const normalizedSettings = normalizeSettings(data.data || settings);
        setSettings(normalizedSettings);
        setSavedSnapshot(settingsSnapshot(normalizedSettings));
        setMessage({ type: 'success', text: 'Settings saved successfully!' });
      } else {
        setMessage({ type: 'error', text: data.error || 'Failed to save settings.' });
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Error saving settings.' });
    } finally {
      setSaving(false);
    }
  }

  function handleChange(e) {
    const { name, value, type, checked } = e.target;
    setSettings(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  }

  function handleDonationTierChange(index, field, value) {
    const newTiers = [...settings.donationTiers];
    newTiers[index] = { ...newTiers[index], [field]: field === 'amount' ? (value === '' ? '' : Number(value)) : value };
    setSettings(prev => ({ ...prev, donationTiers: newTiers }));
  }

  function handleInstagramPostChange(index, field, value) {
    const newPosts = [...settings.instagramPosts];
    newPosts[index] = { ...newPosts[index], [field]: value };
    setSettings(prev => ({ ...prev, instagramPosts: newPosts }));
  }

  function addDonationTier() {
    const newTier = {
      id: Date.now(),
      amount: '',
      title: '',
      description: '',
      icon: 'Heart',
      impact: ''
    };
    setSettings(prev => ({ ...prev, donationTiers: [...prev.donationTiers, newTier] }));
  }

  function removeDonationTier(index) {
    const newTiers = settings.donationTiers.filter((_, i) => i !== index);
    setSettings(prev => ({ ...prev, donationTiers: newTiers }));
  }

  function addHeroImage(url, alt = '') {
    if (!url || settings.heroImages.some((image) => image.url === url)) return;
    if (settings.heroImages.length >= 8) {
      setMessage({ type: 'error', text: 'The homepage carousel supports up to 8 images.' });
      return;
    }
    setSettings((current) => ({ ...current, heroImages: [...current.heroImages, { url, alt }] }));
  }

  function removeHeroImage(index) {
    setSettings((current) => ({ ...current, heroImages: current.heroImages.filter((_, itemIndex) => itemIndex !== index) }));
  }

  function moveHeroImage(index, offset) {
    const next = [...settings.heroImages];
    const target = index + offset;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setSettings((current) => ({ ...current, heroImages: next }));
  }

  async function handleHeroImageUpload(file) {
    if (!file) return;
    if (settings.heroImages.length >= 8) {
      setMessage({ type: 'error', text: 'The homepage carousel supports up to 8 images.' });
      return;
    }
    if (!file.type.startsWith('image/') || file.size > 8 * 1024 * 1024) {
      setMessage({ type: 'error', text: 'Choose an image smaller than 8 MB.' });
      return;
    }
    setUploadingHeroImage(true);
    try {
      const uploaded = await uploadImage(file);
      const alt = file.name.replace(/\.[^.]+$/, '');
      const response = await fetch('/api/media', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: file.name, url: uploaded.url, type: 'image', category: 'hero', alt, caption: '', uploadedBy: 'Admin' }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Image uploaded but could not be added to the media library.');
      setMediaOptions((current) => [...current, result.data]);
      addHeroImage(uploaded.url, alt);
      setMessage({ type: 'success', text: 'Image uploaded and added to the carousel. Save changes to publish it.' });
    } catch (error) {
      setMessage({ type: 'error', text: error.message || 'Image upload failed.' });
    } finally {
      setUploadingHeroImage(false);
    }
  }

  function discardChanges() {
    if (!savedSnapshot) return;
    setSettings(JSON.parse(savedSnapshot));
    setMessage({ type: 'success', text: 'Unsaved changes were discarded.' });
  }

  function addInstagramPost() {
    if ((settings.instagramPosts || []).length >= 9) {
      setMessage({ type: 'error', text: 'The homepage supports up to 9 Instagram cards.' });
      return;
    }
    const newPost = {
      id: Date.now(),
      image: '',
      caption: '',
      postUrl: '',
    };
    setSettings(prev => ({ ...prev, instagramPosts: [...prev.instagramPosts, newPost] }));
  }

  function removeInstagramPost(index) {
    const newPosts = settings.instagramPosts.filter((_, i) => i !== index);
    setSettings(prev => ({ ...prev, instagramPosts: newPosts }));
  }

  function handleInstagramImageUpload(index, file) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setMessage({ type: 'error', text: 'Please choose an image file.' });
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setMessage({ type: 'error', text: 'Display images must be smaller than 8 MB.' });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const sourceImage = new window.Image();
      sourceImage.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 540;
        canvas.height = 960;
        const aspectRatio = canvas.width / canvas.height;
        const cropWidth = Math.min(sourceImage.width, sourceImage.height * aspectRatio);
        const cropHeight = cropWidth / aspectRatio;
        const sourceX = (sourceImage.width - cropWidth) / 2;
        const sourceY = (sourceImage.height - cropHeight) / 2;
        canvas.getContext('2d').drawImage(
          sourceImage, sourceX, sourceY, cropWidth, cropHeight, 0, 0, canvas.width, canvas.height,
        );
        handleInstagramPostChange(index, 'image', canvas.toDataURL('image/webp', 0.82));
      };
      sourceImage.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function handleLocationChange(index, field, value) {
    const locations = [...(settings.rescueLocations || [])];
    const parsedValue = field === 'animalsHelped'
      ? Number(value)
      : field === 'latitude' || field === 'longitude'
        ? Number(value)
        : value;
    const location = { ...locations[index] };
    if (field === 'latitude') location.coordinates = [parsedValue, location.coordinates?.[1] || 0];
    else if (field === 'longitude') location.coordinates = [location.coordinates?.[0] || 0, parsedValue];
    else location[field] = parsedValue;
    locations[index] = location;
    setSettings((current) => ({ ...current, rescueLocations: locations }));
  }

  function addLocation() {
    const location = { id: Date.now(), name: 'New rescue point', coordinates: [30.3165, 78.0322], address: '', animalsHelped: 0 };
    setSettings((current) => ({ ...current, rescueLocations: [...(current.rescueLocations || []), location] }));
  }

  function removeLocation(index) {
    setSettings((current) => ({ ...current, rescueLocations: current.rescueLocations.filter((_, itemIndex) => itemIndex !== index) }));
  }

  function updateActivity(index, value) {
    const activities = [...(settings.volunteerActivities || [])];
    activities[index] = value;
    setSettings((current) => ({ ...current, volunteerActivities: activities }));
  }

  function addActivity() {
    setSettings((current) => ({ ...current, volunteerActivities: [...(current.volunteerActivities || []), 'New volunteer activity'] }));
  }

  function removeActivity(index) {
    setSettings((current) => ({ ...current, volunteerActivities: current.volunteerActivities.filter((_, itemIndex) => itemIndex !== index) }));
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-primary">Loading...</div>
      </div>
    );
  }

  const tabs = [
    { id: 'site', label: 'Site info', description: 'Name and contact details', icon: Globe2 },
    { id: 'hero', label: 'Homepage', description: 'Hero images and order', icon: Images },
    { id: 'donation', label: 'Donations', description: 'Bank details and tiers', icon: Landmark },
    { id: 'social', label: 'Social media', description: 'Links and homepage cards', icon: Share2 },
    { id: 'programs', label: 'Programs', description: 'Activities and locations', icon: MapPin }
  ];

  function handleTabKeyDown(event, index) {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const nextIndex = event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? tabs.length - 1
        : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    const nextTab = tabs[nextIndex];
    setActiveTab(nextTab.id);
    document.getElementById(`settings-tab-${nextTab.id}`)?.focus();
  }

  return (
    <div className="mx-auto max-w-[1440px]">
      <header className="mb-7 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-2 text-[0.68rem] font-black uppercase tracking-[0.2em] text-secondary">Website configuration</p>
          <h1 className="text-3xl font-black tracking-[-0.04em] text-primary sm:text-4xl">Settings</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-primary/60">Manage the details visitors see, the ways they can support LAHIT, and the content shown on your public website.</p>
        </div>
        <div className={`flex w-fit items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-bold ${isDirty ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`} role="status" aria-live="polite">
          {isDirty ? <CircleAlert size={15} /> : <Check size={15} />}
          {isDirty ? 'Unsaved changes' : 'Everything is up to date'}
        </div>
      </header>
      
      {message.text && (
        <div className={`alert mb-6 ${message.type === 'success' ? 'alert-success' : 'alert-error'}`} role={message.type === 'error' ? 'alert' : 'status'}>
          <span>{message.text}</span>
        </div>
      )}

      <div className="mb-5 rounded-2xl border border-primary/10 bg-base-100 p-2 shadow-sm" role="tablist" aria-label="Site settings sections">
        <div className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-5">
        {tabs.map((tab, index) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
          <button
            key={tab.id}
            id={`settings-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-controls={isActive ? `settings-panel-${tab.id}` : undefined}
            tabIndex={isActive ? 0 : -1}
            onKeyDown={(event) => handleTabKeyDown(event, index)}
            onClick={() => setActiveTab(tab.id)}
            className={`group flex min-h-[68px] min-w-0 items-center gap-2 rounded-xl px-2.5 text-left transition-colors sm:gap-3 sm:px-3 ${isActive ? 'bg-primary text-primary-content shadow-sm' : 'text-primary/65 hover:bg-primary/[0.05] hover:text-primary'}`}
          >
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${isActive ? 'bg-white/10 text-accent' : 'bg-primary/[0.05] text-primary/65 group-hover:text-primary'}`}><Icon size={17} strokeWidth={2} /></span>
            <span className="min-w-0">
              <span className="block text-sm font-bold">{tab.label}</span>
              <span className={`mt-0.5 hidden text-[0.68rem] leading-4 sm:block ${isActive ? 'text-white/60' : 'text-primary/45'}`}>{tab.description}</span>
            </span>
          </button>
          );
        })}
        </div>
      </div>
      
      <form onSubmit={handleSubmit} className="overflow-hidden rounded-3xl border border-primary/[0.08] bg-base-100 shadow-[0_18px_60px_rgba(13,58,41,0.07)]">
        <div className={`p-5 sm:p-7 lg:p-9 ${isDirty ? 'pb-28 sm:pb-24' : ''}`} role="tabpanel" id={`settings-panel-${activeTab}`} aria-labelledby={`settings-tab-${activeTab}`} tabIndex={0}>
        {activeTab === 'site' && (
            <div>
              <div className="mb-7 border-b border-primary/10 pb-5">
                <p className="text-[0.65rem] font-black uppercase tracking-[0.18em] text-secondary">Public identity</p>
                <h2 className="mt-1 text-xl font-black tracking-[-0.025em] text-primary">Site information</h2>
                <p className="mt-1 text-sm text-primary/55">These details help visitors identify and contact your organisation.</p>
              </div>
              <div className="grid grid-cols-1 gap-x-6 gap-y-5 md:grid-cols-2">
                <div>
                  <label htmlFor="site-name" className="mb-2 block text-sm font-bold text-primary">Site name</label>
                  <input
                    id="site-name"
                    type="text"
                    name="siteName"
                    value={settings.siteName || ''}
                    onChange={handleChange}
                    placeholder="Your organisation name"
                    className="input input-bordered h-12 w-full bg-base-100 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
                  />
                </div>
                
                <div>
                  <label htmlFor="contact-email" className="mb-2 block text-sm font-bold text-primary">Contact email</label>
                  <input
                    id="contact-email"
                    type="email"
                    name="contactEmail"
                    value={settings.contactEmail || ''}
                    onChange={handleChange}
                    placeholder="name@example.org"
                    className="input input-bordered h-12 w-full bg-base-100 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
                  />
                </div>
                
                <div>
                  <label htmlFor="contact-phone" className="mb-2 block text-sm font-bold text-primary">Contact phone</label>
                  <input
                    id="contact-phone"
                    type="tel"
                    name="contactPhone"
                    value={settings.contactPhone || ''}
                    onChange={handleChange}
                    placeholder="+91 98765 43210"
                    className="input input-bordered h-12 w-full bg-base-100 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
                  />
                </div>
                
                <div>
                  <label htmlFor="site-address" className="mb-2 block text-sm font-bold text-primary">Address</label>
                  <input
                    id="site-address"
                    type="text"
                    name="address"
                    value={settings.address || ''}
                    onChange={handleChange}
                    placeholder="City, state"
                    className="input input-bordered h-12 w-full bg-base-100 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
                  />
                </div>
                
                <div className="md:col-span-2">
                  <label htmlFor="site-description" className="mb-2 block text-sm font-bold text-primary">Short description</label>
                  <textarea
                    id="site-description"
                    name="siteDescription"
                    value={settings.siteDescription || ''}
                    onChange={handleChange}
                    rows={4}
                    placeholder="A short introduction to your work and mission."
                    className="textarea textarea-bordered min-h-28 w-full bg-base-100 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
                  />
                  <p className="mt-1.5 text-xs text-primary/45">Keep this concise. It may be used in public site descriptions and search previews.</p>
                </div>

                <div className="md:col-span-2">
                  <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-primary/10 bg-primary/[0.025] p-4 transition-colors hover:bg-primary/[0.045] sm:p-5">
                    <input
                      type="checkbox"
                      name="maintenanceMode"
                      checked={settings.maintenanceMode || false}
                      onChange={handleChange}
                      className="checkbox checkbox-primary mt-0.5"
                    />
                    <span className="text-primary"><strong className="block text-sm">Maintenance mode</strong><small className="mt-1 block max-w-2xl text-xs leading-5 font-normal text-primary/55">Temporarily replaces public pages with a notice while keeping the admin panel available.</small></span>
                  </label>
                </div>
              </div>
            </div>
        )}

          {activeTab === 'hero' && (
            <div>
              <h2 className="text-xl font-bold text-primary mb-2">Homepage hero carousel</h2>
              <p className="mb-5 text-sm text-primary/60">Choose the images shown behind the homepage headline. The order below is the display order. Changes go live after you save.</p>
              <div className="mb-6 flex flex-col gap-3 sm:flex-row">
                <select value={selectedHeroAsset} onChange={(event) => setSelectedHeroAsset(event.target.value)} className="select select-bordered w-full sm:max-w-lg">
                  <option value="">Choose an image from the media library</option>
                  {[...defaultHeroImages.map((image) => ({ ...image, label: image.label })), ...mediaOptions.map((image) => ({ ...image, label: image.filename }))].map((image) => (
                    <option key={image.url} value={image.url} disabled={settings.heroImages.some((selected) => selected.url === image.url)}>
                      {image.label}{settings.heroImages.some((selected) => selected.url === image.url) ? ' (already added)' : ''}
                    </option>
                  ))}
                </select>
                <button type="button" className="btn btn-outline" disabled={!selectedHeroAsset || settings.heroImages.length >= 8} onClick={() => {
                  const image = [...defaultHeroImages, ...mediaOptions].find((item) => item.url === selectedHeroAsset);
                  if (image) addHeroImage(image.url, image.alt || image.filename || 'LAHIT animal rescue');
                  setSelectedHeroAsset('');
                }}>Add selected image</button>
                <label className={`btn btn-primary ${uploadingHeroImage || settings.heroImages.length >= 8 ? 'btn-disabled' : ''}`}>
                  {uploadingHeroImage ? 'Uploading…' : 'Upload new image'}
                  <input type="file" accept="image/*" className="sr-only" disabled={uploadingHeroImage || settings.heroImages.length >= 8} onChange={(event) => handleHeroImageUpload(event.target.files?.[0])} />
                </label>
              </div>
              {settings.heroImages.length === 0 ? (
                <div className="rounded-xl border border-dashed border-base-300 p-8 text-center text-sm text-primary/60">No images selected. Add an image to show a background behind the homepage headline.</div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {settings.heroImages.map((image, index) => (
                    <div key={`${image.url}-${index}`} className="overflow-hidden rounded-xl border border-base-300 bg-base-100">
                      <div className="relative h-40 bg-base-200">
                        <Image src={siteAssetUrl(image.url)} alt={image.alt || `Homepage hero image ${index + 1}`} fill unoptimized className="object-cover" />
                        <span className="badge badge-primary absolute left-3 top-3">Slide {index + 1}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 p-3">
                        <span className="truncate text-xs text-primary/55">{image.alt || image.url.split('/').pop()}</span>
                        <div className="flex shrink-0 gap-1">
                          <button type="button" className="btn btn-xs btn-ghost" aria-label={`Move slide ${index + 1} earlier`} disabled={index === 0} onClick={() => moveHeroImage(index, -1)}>↑</button>
                          <button type="button" className="btn btn-xs btn-ghost" aria-label={`Move slide ${index + 1} later`} disabled={index === settings.heroImages.length - 1} onClick={() => moveHeroImage(index, 1)}>↓</button>
                          <button type="button" className="btn btn-xs btn-error" onClick={() => removeHeroImage(index)}>Remove</button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <p className="mt-4 text-xs text-primary/50">Up to 8 images. Uploads are added to the media library and carousel; removing a slide does not delete its image file.</p>
            </div>
          )}

          {activeTab === 'donation' && (
            <div>
              <h2 className="text-xl font-bold text-primary mb-4">Payment Details</h2>
              {settings.upiId === 'lahit@upi' && <div className="alert alert-warning mb-5"><span>The UPI ID is still a placeholder and is hidden on the public website. Replace it before accepting UPI donations.</span></div>}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                <div>
                  <label className="block text-sm font-medium text-primary mb-2">UPI ID</label>
                  <input
                    type="text"
                    name="upiId"
                    value={settings.upiId || ''}
                    onChange={handleChange}
                    className="input input-bordered w-full"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-primary mb-2">Bank Account Name</label>
                  <input
                    type="text"
                    name="bankAccountName"
                    value={settings.bankAccountName || ''}
                    onChange={handleChange}
                    className="input input-bordered w-full"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-primary mb-2">Account Number</label>
                  <input
                    type="text"
                    name="bankAccountNumber"
                    value={settings.bankAccountNumber || ''}
                    onChange={handleChange}
                    className="input input-bordered w-full"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-primary mb-2">IFSC Code</label>
                  <input
                    type="text"
                    name="bankIfscCode"
                    value={settings.bankIfscCode || ''}
                    onChange={handleChange}
                    className="input input-bordered w-full"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-primary mb-2">Bank Name</label>
                  <input
                    type="text"
                    name="bankName"
                    value={settings.bankName || ''}
                    onChange={handleChange}
                    className="input input-bordered w-full"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-primary mb-2">Branch</label>
                  <input
                    type="text"
                    name="bankBranch"
                    value={settings.bankBranch || ''}
                    onChange={handleChange}
                    className="input input-bordered w-full"
                  />
                </div>
              </div>

              <div className="mb-5 rounded-2xl border border-primary/10 bg-primary/[0.03] p-4">
                <h2 className="text-xl font-bold text-primary">Donation tiers</h2>
                <p className="mt-1 text-sm leading-relaxed text-primary/60">These cards appear on the public donation section. Add a clear amount and message donors can understand at a glance.</p>
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-primary/60">
                  <span><strong className="text-primary">Required:</strong> amount, title, description, impact</span>
                  <span><strong className="text-primary">Optional:</strong> icon (Heart is used if unchanged)</span>
                </div>
              </div>
              <div className="space-y-4 mb-4">
                {(settings.donationTiers || []).map((tier, index) => (
                  <div key={tier.id || index} className="rounded-2xl border border-primary/10 bg-base-200 p-4 sm:p-5">
                    <div className="mb-4 flex items-start justify-between gap-4">
                      <div>
                        <p className="text-xs font-black uppercase tracking-[0.14em] text-secondary">Tier {index + 1}</p>
                        <h3 className="mt-1 text-lg font-bold text-primary">{tier.title || 'Untitled donation tier'}</h3>
                      </div>
                      <button type="button" onClick={() => removeDonationTier(index)} className="btn btn-sm btn-error">Remove</button>
                    </div>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <label className="form-control">
                        <span className="mb-1.5 text-sm font-bold text-primary">Amount <span className="text-error">*</span></span>
                        <input type="number" min="1" value={tier.amount} onChange={(e) => handleDonationTierChange(index, 'amount', e.target.value)} placeholder="Example: 500" className="input input-bordered w-full" required />
                        <span className="mt-1 text-xs text-primary/45">Use whole Indian rupees.</span>
                      </label>
                      <label className="form-control">
                        <span className="mb-1.5 text-sm font-bold text-primary">Tier title <span className="text-error">*</span></span>
                        <input type="text" value={tier.title || ''} onChange={(e) => handleDonationTierChange(index, 'title', e.target.value)} placeholder="Example: Food & Care" className="input input-bordered w-full" required />
                        <span className="mt-1 text-xs text-primary/45">Short name shown above the description.</span>
                      </label>
                      <label className="form-control">
                        <span className="mb-1.5 text-sm font-bold text-primary">Icon <span className="font-normal text-primary/45">(optional)</span></span>
                        <select value={tier.icon || 'Heart'} onChange={(e) => handleDonationTierChange(index, 'icon', e.target.value)} className="select select-bordered w-full">
                          {donationIconOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                        </select>
                        <span className="mt-1 text-xs text-primary/45">Visual cue for the public card.</span>
                      </label>
                      <label className="form-control">
                        <span className="mb-1.5 text-sm font-bold text-primary">Short description <span className="text-error">*</span></span>
                        <input type="text" value={tier.description || ''} onChange={(e) => handleDonationTierChange(index, 'description', e.target.value)} placeholder="Example: Provides food and clean water" className="input input-bordered w-full" required />
                        <span className="mt-1 text-xs text-primary/45">Explain what this donation supports.</span>
                      </label>
                      <label className="form-control md:col-span-2">
                        <span className="mb-1.5 text-sm font-bold text-primary">Impact statement <span className="text-error">*</span></span>
                        <input type="text" value={tier.impact || ''} onChange={(e) => handleDonationTierChange(index, 'impact', e.target.value)} placeholder="Example: Supports daily care for rescued animals" className="input input-bordered w-full" required />
                        <span className="mt-1 text-xs text-primary/45">The result donors should associate with this amount.</span>
                      </label>
                    </div>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={addDonationTier}
                className="btn btn-primary"
              >
                + Add Tier
              </button>
            </div>
          )}

          {activeTab === 'social' && (
            <div>
              <h2 className="text-xl font-bold text-primary mb-4">Social Media Links</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
                <div>
                  <label className="block text-sm font-medium text-primary mb-2">Facebook</label>
                  <input
                    type="text"
                    name="facebook"
                    value={settings.facebook || ''}
                    onChange={handleChange}
                    placeholder="https://facebook.com/..."
                    className="input input-bordered w-full"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-primary mb-2">Instagram</label>
                  <input
                    type="text"
                    name="instagram"
                    value={settings.instagram || ''}
                    onChange={handleChange}
                    placeholder="https://instagram.com/..."
                    className="input input-bordered w-full"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-primary mb-2">YouTube</label>
                  <input
                    type="text"
                    name="youtube"
                    value={settings.youtube || ''}
                    onChange={handleChange}
                    placeholder="https://youtube.com/..."
                    className="input input-bordered w-full"
                  />
                </div>
              </div>

              <div className="mb-6 border-t border-primary/10 pt-8">
                <h2 className="text-xl font-bold text-primary">Homepage Instagram Cards</h2>
                <p className="mt-2 max-w-3xl text-sm leading-relaxed text-primary/55">
                  Your Instagram profile link above only controls the “Follow us” button. Each homepage card also needs its own display image. Upload an image from your computer, then optionally add the exact Instagram post link.
                </p>
              </div>
              <div className="space-y-5 mb-5">
                {(settings.instagramPosts || []).map((post, index) => (
                  <div key={post.id || index} className="rounded-3xl border border-primary/10 bg-base-200 p-5 sm:p-6">
                    <div className="mb-5 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-xs font-black uppercase tracking-[0.14em] text-secondary">Homepage card {index + 1}</p>
                        <p className="mt-1 text-xs text-primary/45">Likes and comment counters are not entered manually.</p>
                      </div>
                      <button type="button" onClick={() => removeInstagramPost(index)} className="btn btn-sm btn-error">Remove</button>
                    </div>

                    <div className="grid gap-6 lg:grid-cols-[180px_1fr]">
                      <div>
                        <p className="mb-2 text-sm font-bold text-primary">Display image <span className="text-error">*</span></p>
                        <div className="relative aspect-[9/16] overflow-hidden rounded-2xl border border-primary/10 bg-white">
                          {isLikelyImageSource(post.image) ? (
                            <Image src={post.image} alt={post.caption || `Instagram card ${index + 1}`} fill unoptimized className="object-cover" />
                          ) : (
                            <div className="flex h-full flex-col items-center justify-center px-4 text-center text-xs font-semibold text-primary/38">
                              No display image selected
                            </div>
                          )}
                        </div>
                        <label className="mt-3 flex min-h-10 cursor-pointer items-center justify-center rounded-full bg-primary px-4 text-xs font-bold text-white hover:bg-[#164a36]">
                          Upload image
                          <input type="file" accept="image/*" className="sr-only" onChange={(event) => handleInstagramImageUpload(index, event.target.files?.[0])} />
                        </label>
                        <p className="mt-2 text-[0.68rem] leading-relaxed text-primary/45">Automatically cropped to a 9:16 portrait.</p>
                      </div>

                      <div className="grid content-start gap-4">
                        <label>
                          <span className="mb-2 block text-sm font-bold text-primary">Caption</span>
                          <textarea value={post.caption || ''} onChange={(event) => handleInstagramPostChange(index, 'caption', event.target.value)} rows={3} placeholder="Example: Bruno is ready for adoption 🐾" className="textarea textarea-bordered w-full" />
                          <span className="mt-1.5 block text-xs text-primary/45">Shown over the image on the homepage.</span>
                        </label>
                        <label>
                          <span className="mb-2 block text-sm font-bold text-primary">Instagram post link <span className="font-normal text-primary/45">(optional)</span></span>
                          <input type="url" value={post.postUrl || ''} onChange={(event) => handleInstagramPostChange(index, 'postUrl', event.target.value)} placeholder="https://www.instagram.com/p/POST_ID/" className="input input-bordered w-full" />
                          <span className="mt-1.5 block text-xs text-primary/45">Used when someone clicks this card. This is not the display image.</span>
                        </label>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={addInstagramPost}
                className="btn btn-primary"
              >
                + Add homepage card
              </button>
            </div>
          )}

          {activeTab === 'programs' && (
            <div>
              <h2 className="text-xl font-bold text-primary mb-2">Volunteer Activities</h2>
              <p className="text-sm text-primary/55 mb-5">These options appear in the public volunteer section.</p>
              <div className="space-y-3 mb-4">
                {(settings.volunteerActivities || []).map((activity, index) => (
                  <div key={index} className="flex gap-3">
                    <input value={activity} onChange={(event) => updateActivity(index, event.target.value)} className="input input-bordered flex-1" />
                    <button type="button" onClick={() => removeActivity(index)} className="btn btn-error btn-sm self-center">Remove</button>
                  </div>
                ))}
              </div>
              <button type="button" onClick={addActivity} className="btn btn-primary btn-sm">+ Add activity</button>

              <h2 className="text-xl font-bold text-primary mt-10 mb-2">Rescue Locations</h2>
              <p className="text-sm text-primary/55 mb-5">Saved locations power the public rescue map.</p>
              <div className="space-y-4 mb-4">
                {(settings.rescueLocations || []).map((location, index) => (
                  <div key={location.id || index} className="rounded-2xl border border-primary/10 bg-base-200 p-4">
                    <div className="grid gap-4 md:grid-cols-2">
                      <input value={location.name || ''} onChange={(event) => handleLocationChange(index, 'name', event.target.value)} placeholder="Location name" className="input input-bordered" />
                      <input value={location.address || ''} onChange={(event) => handleLocationChange(index, 'address', event.target.value)} placeholder="Address" className="input input-bordered" />
                      <input type="number" step="any" value={location.coordinates?.[0] || 0} onChange={(event) => handleLocationChange(index, 'latitude', event.target.value)} placeholder="Latitude" className="input input-bordered" />
                      <input type="number" step="any" value={location.coordinates?.[1] || 0} onChange={(event) => handleLocationChange(index, 'longitude', event.target.value)} placeholder="Longitude" className="input input-bordered" />
                      <input type="number" value={location.animalsHelped || 0} onChange={(event) => handleLocationChange(index, 'animalsHelped', event.target.value)} placeholder="Animals helped" className="input input-bordered" />
                    </div>
                    <button type="button" onClick={() => removeLocation(index)} className="btn btn-error btn-sm mt-4">Remove location</button>
                  </div>
                ))}
              </div>
              <button type="button" onClick={addLocation} className="btn btn-primary btn-sm">+ Add location</button>
            </div>
          )}
          
          {isDirty && (
            <div className="fixed bottom-0 left-0 right-0 z-40 flex flex-col gap-3 border-t border-primary/10 bg-base-100/95 px-5 py-3 shadow-[0_-10px_30px_rgba(13,58,41,0.08)] backdrop-blur-xl sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:left-[280px] lg:px-10">
              <div className="flex items-center gap-2 text-xs font-semibold text-primary/55" role="status" aria-live="polite">
                <CircleAlert className="shrink-0 text-amber-600" size={16} />
                <span>Your edits are kept here until you save.</span>
              </div>
              <div className="flex items-center gap-2 sm:gap-3">
                <button type="button" onClick={discardChanges} disabled={saving} className="min-h-11 rounded-full px-4 text-sm font-bold text-primary/65 transition-colors hover:bg-primary/5 hover:text-primary disabled:opacity-40">
                  Discard
                </button>
                <Button type="submit" variant="primary" size="sm" loading={saving} className="min-h-11 px-5">
                  {saving ? 'Saving changes…' : 'Save changes'}
                </Button>
              </div>
            </div>
          )}
        </div>
      </form>
    </div>
  );
}
