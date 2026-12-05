'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  Check,
  Edit,
  FileText,
  Image as ImageIcon,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import Image from 'next/image';
import Button from '@/components/ui/Button';
import { uploadImage } from '@/lib/upload-image';
import { BLOG_CATEGORIES } from '@/lib/blog-categories';

const EMPTY_FORM = {
  title: '',
  excerpt: '',
  content: '',
  coverImage: '',
  author: 'LAHIT Team',
  category: 'Rescue Stories',
  tags: '',
  published: false,
  featured: false,
};

const LOCAL_COVER_OPTIONS = [
  { value: '/images/blog/snow-before-after.webp', label: 'Snow · before and after' },
  { value: '/images/blog/snow-recovery.webp', label: 'Snow · recovery update' },
  { value: '/images/blog/four-puppies.jpg', label: 'Four puppies · January 2025 rescue' },
  { value: '/images/blog/calf-rescue.jpg', label: 'Calf · cold-weather rescue' },
];

function formatDate(value) {
  if (!value) return 'Date not set';
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value));
}

function statusLabel(blog) {
  return blog.published ? 'Published' : 'Draft';
}

export default function AdminBlogs() {
  const [blogs, setBlogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingBlog, setEditingBlog] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [filter, setFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [imageErrors, setImageErrors] = useState({});
  const [message, setMessage] = useState({ type: '', text: '' });
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [togglingId, setTogglingId] = useState(null);
  const [uploadingCoverImage, setUploadingCoverImage] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const submitIntent = useRef('draft');
  const deleteDialogRef = useRef(null);
  const editorDialogRef = useRef(null);

  useEffect(() => {
    fetchBlogs();
  }, []);

  useEffect(() => {
    const dialog = deleteDialogRef.current;
    if (!dialog) return;
    if (deleteTarget && !dialog.open) dialog.showModal();
    if (!deleteTarget && dialog.open) dialog.close();
  }, [deleteTarget]);

  useEffect(() => {
    const dialog = editorDialogRef.current;
    if (!dialog) return;
    if (showForm && !dialog.open) dialog.showModal();
    if (!showForm && dialog.open) dialog.close();
  }, [showForm]);

  async function fetchBlogs() {
    try {
      const res = await fetch('/api/blogs?all=true', { cache: 'no-store' });
      const data = await res.json();
      if (data.success) setBlogs(data.data);
      else setMessage({ type: 'error', text: data.error || 'Could not load blog posts.' });
    } catch {
      setMessage({ type: 'error', text: 'Could not load blog posts. Refresh the page to try again.' });
    } finally {
      setLoading(false);
    }
  }

  function handleChange(event) {
    const { name, value, type, checked } = event.target;
    setFormData((current) => ({
      ...current,
      [name]: type === 'checkbox' ? checked : value,
    }));
  }

  function openNewPost() {
    setEditingBlog(null);
    setFormData(EMPTY_FORM);
    setMessage({ type: '', text: '' });
    submitIntent.current = 'draft';
    setShowForm(true);
  }

  function editBlog(blog) {
    setEditingBlog(blog);
    setFormData({
      ...EMPTY_FORM,
      title: blog.title || '',
      excerpt: blog.excerpt || '',
      content: blog.content || '',
      coverImage: blog.coverImage || '',
      author: blog.author || 'LAHIT Team',
      category: blog.category || 'General',
      tags: (blog.tags || []).join(', '),
      published: Boolean(blog.published),
      featured: Boolean(blog.featured),
    });
    setMessage({ type: '', text: '' });
    submitIntent.current = 'draft';
    setShowForm(true);
  }

  function closeForm() {
    if (editorDialogRef.current?.open) editorDialogRef.current.close();
    setShowForm(false);
    setEditingBlog(null);
    setFormData(EMPTY_FORM);
    submitIntent.current = 'draft';
    setUploadingCoverImage(false);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage({ type: '', text: '' });

    const published = submitIntent.current === 'publish';
    submitIntent.current = 'draft';
    const requiredFields = [
      ['title', 'title'],
      ['excerpt', 'short description'],
      ['content', 'story'],
    ];
    const missingFields = requiredFields
      .filter(([field]) => !String(formData[field] || '').trim())
      .map(([, label]) => label);

    if (published && missingFields.length) {
      setMessage({ type: 'error', text: 'Complete the ' + missingFields.join(', ') + ' before publishing.' });
      return;
    }

    const hasDraftContent = ['title', 'excerpt', 'content', 'coverImage', 'tags']
      .some((field) => String(formData[field] || '').trim());
    if (!published && !hasDraftContent) {
      setMessage({ type: 'error', text: 'Add a title, story, or image before saving a draft.' });
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        ...formData,
        published,
        tags: formData.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
      };
      const url = editingBlog ? '/api/blogs/' + editingBlog._id : '/api/blogs';
      const res = await fetch(url, {
        method: editingBlog ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!data.success) {
        setMessage({ type: 'error', text: data.error || 'Could not save this post.' });
        return;
      }

      await fetchBlogs();
      setMessage({
        type: 'success',
        text: published ? 'Post published.' : 'Draft saved. It is still private.',
      });
      closeForm();
    } catch {
      setMessage({ type: 'error', text: 'Could not save this post. Please try again.' });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCoverImageUpload(file) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setMessage({ type: 'error', text: 'Choose an image file for the cover.' });
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setMessage({ type: 'error', text: 'Cover images must be smaller than 8 MB.' });
      return;
    }

    setUploadingCoverImage(true);
    setMessage({ type: '', text: '' });
    try {
      const result = await uploadImage(file);
      setFormData((current) => ({ ...current, coverImage: result.url }));
      setMessage({ type: 'success', text: 'Cover image added.' });
    } catch (error) {
      setMessage({ type: 'error', text: error.message || 'Cover image upload failed.' });
    } finally {
      setUploadingCoverImage(false);
    }
  }

  async function uploadLocalCoverToCloudinary(source) {
    if (!source?.startsWith('/images/blog/')) return;

    setUploadingCoverImage(true);
    setMessage({ type: '', text: '' });
    try {
      const response = await fetch(source);
      if (!response.ok) throw new Error('Could not load this site photo.');
      const blob = await response.blob();
      const filename = source.split('/').pop() || 'blog-cover.jpg';
      const file = new File([blob], filename, { type: blob.type || 'image/jpeg' });
      const result = await uploadImage(file);
      setFormData((current) => ({ ...current, coverImage: result.url }));
      setMessage({ type: 'success', text: 'Cover uploaded to Cloudinary. Save the draft to keep the change.' });
    } catch (error) {
      setMessage({ type: 'error', text: error.message || 'Cover image upload failed.' });
    } finally {
      setUploadingCoverImage(false);
    }
  }

  async function togglePublish(blog) {
    const nextPublished = !blog.published;
    if (nextPublished && (!blog.title?.trim() || !blog.excerpt?.trim() || !blog.content?.trim())) {
      setMessage({ type: 'error', text: 'Add a title, short description, and story before publishing this post.' });
      editBlog(blog);
      return;
    }

    setTogglingId(blog._id);
    setMessage({ type: '', text: '' });
    const previousPublished = blog.published;
    setBlogs((current) => current.map((item) => item._id === blog._id ? { ...item, published: nextPublished } : item));

    try {
      const res = await fetch('/api/blogs/' + blog._id, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ published: nextPublished }),
      });
      const data = await res.json();
      if (!data.success) {
        setBlogs((current) => current.map((item) => item._id === blog._id ? { ...item, published: previousPublished } : item));
        setMessage({ type: 'error', text: data.error || 'Could not change this post’s status.' });
        return;
      }
      setMessage({
        type: 'success',
        text: nextPublished ? 'Post published.' : 'Post returned to drafts.',
      });
    } catch {
      setBlogs((current) => current.map((item) => item._id === blog._id ? { ...item, published: previousPublished } : item));
      setMessage({ type: 'error', text: 'Could not change this post’s status.' });
    } finally {
      setTogglingId(null);
    }
  }

  function requestDelete(blog) {
    setMessage({ type: '', text: '' });
    setDeleteTarget(blog);
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeletingId(deleteTarget._id);
    setMessage({ type: '', text: '' });
    try {
      const res = await fetch('/api/blogs/' + deleteTarget._id, { method: 'DELETE' });
      const data = await res.json();
      if (!data.success) {
        setMessage({ type: 'error', text: data.error || 'Could not delete this post.' });
        return;
      }
      setBlogs((current) => current.filter((blog) => blog._id !== deleteTarget._id));
      setDeleteTarget(null);
      setMessage({ type: 'success', text: 'Post deleted.' });
    } catch {
      setMessage({ type: 'error', text: 'Could not delete this post.' });
    } finally {
      setDeletingId(null);
    }
  }

  const categoryOptions = useMemo(() => (
    [...new Set([...BLOG_CATEGORIES, ...blogs.map((blog) => blog.category).filter(Boolean)])]
  ), [blogs]);

  const counts = useMemo(() => ({
    all: blogs.length,
    draft: blogs.filter((blog) => !blog.published).length,
    published: blogs.filter((blog) => blog.published).length,
    withCover: blogs.filter((blog) => Boolean(blog.coverImage)).length,
  }), [blogs]);

  const visibleBlogs = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return [...blogs]
      .filter((blog) => filter === 'all' || (filter === 'draft' ? !blog.published : blog.published))
      .filter((blog) => categoryFilter === 'all' || (blog.category || 'General') === categoryFilter)
      .filter((blog) => !query || [blog.title, blog.excerpt, blog.author, ...(blog.tags || [])]
        .some((value) => String(value || '').toLocaleLowerCase().includes(query)))
      .sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt));
  }, [blogs, categoryFilter, filter, search]);

  if (loading) {
    return (
      <div className="flex min-h-64 items-center justify-center">
        <div className="flex items-center gap-3 text-sm font-semibold text-primary/55">
          <span className="loading loading-spinner loading-sm text-primary" />
          Loading your story library…
        </div>
      </div>
    );
  }

  return (
    <div className="admin-blog-page">
      <header className="mb-7 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <span className="admin-eyebrow">Stories & updates</span>
          <h1 className="!mb-0 text-3xl font-black tracking-[-0.055em] text-primary sm:text-4xl">Blog library</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-primary/55">
            Share LAHIT’s work in a warm, personal voice. Drafts stay private until you publish them.
          </p>
        </div>
        <Button onClick={openNewPost} variant="primary" icon={FileText} className="shrink-0">
          Write a post
        </Button>
      </header>

      {message.text && (
        <div
          role={message.type === 'error' ? 'alert' : 'status'}
          className={'mb-5 flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm font-semibold ' + (
            message.type === 'success'
              ? 'border-emerald-700/10 bg-emerald-50 text-emerald-800'
              : 'border-red-700/10 bg-red-50 text-red-800'
          )}
        >
          {message.type === 'success' ? <Check className="mt-0.5 h-4 w-4 shrink-0" /> : <X className="mt-0.5 h-4 w-4 shrink-0" />}
          {message.text}
        </div>
      )}

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="admin-blog-stat">
          <span className="admin-blog-stat-icon"><BookOpen className="h-4 w-4" /></span>
          <span><strong>{counts.all}</strong><small>All posts</small></span>
        </div>
        <div className="admin-blog-stat">
          <span className="admin-blog-stat-icon admin-blog-stat-draft"><FileText className="h-4 w-4" /></span>
          <span><strong>{counts.draft}</strong><small>Private drafts</small></span>
        </div>
        <div className="admin-blog-stat">
          <span className="admin-blog-stat-icon admin-blog-stat-published"><Check className="h-4 w-4" /></span>
          <span><strong>{counts.published}</strong><small>Published</small></span>
        </div>
        <div className="admin-blog-stat">
          <span className="admin-blog-stat-icon admin-blog-stat-image"><ImageIcon className="h-4 w-4" /></span>
          <span><strong>{counts.withCover}</strong><small>With cover images</small></span>
        </div>
      </div>

      <dialog
        ref={editorDialogRef}
        className="admin-blog-editor-dialog"
        aria-labelledby="blog-editor-title"
        onClose={closeForm}
        onClick={(event) => { if (event.target === event.currentTarget) closeForm(); }}
      >
        {showForm && (
        <section className="admin-blog-editor" aria-labelledby="blog-editor-title">
          <div className="mb-6 flex items-start justify-between gap-4">
            <div>
              <span className="admin-eyebrow">{editingBlog ? 'Edit post' : 'New story'}</span>
              <h2 id="blog-editor-title" className="text-2xl font-black tracking-tight text-primary">
                {editingBlog ? 'Shape this story' : 'Write a blog post'}
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-primary/55">
                Write as LAHIT: tell readers what happened, what your team did, and what the community can take away.
              </p>
            </div>
            <button type="button" onClick={closeForm} className="admin-blog-close" aria-label="Close editor">
              <X className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="grid gap-6 xl:grid-cols-[minmax(0,1.45fr)_minmax(18rem,0.8fr)]">
              <div className="space-y-5">
                <label className="admin-blog-field">
                  <span>Post title</span>
                  <input
                    type="text"
                    name="title"
                    value={formData.title}
                    onChange={handleChange}
                    className="input input-bordered w-full"
                    placeholder="Give the story a clear, human title"
                  />
                </label>
                <label className="admin-blog-field">
                  <span>Short description <small>Shown on blog cards</small></span>
                  <textarea
                    name="excerpt"
                    value={formData.excerpt}
                    onChange={handleChange}
                    rows={3}
                    maxLength={240}
                    className="textarea textarea-bordered w-full resize-y"
                    placeholder="Invite someone into the story in one or two sentences."
                  />
                  <small className="self-end">{formData.excerpt.length}/240</small>
                </label>
                <label className="admin-blog-field">
                  <span>Story</span>
                  <textarea
                    name="content"
                    value={formData.content}
                    onChange={handleChange}
                    rows={16}
                    className="textarea textarea-bordered w-full resize-y leading-relaxed"
                    placeholder="Write in LAHIT’s voice. Use short paragraphs and keep the details grounded in what the team has shared."
                  />
                  <small>Plain text is displayed as paragraphs on the website.</small>
                </label>
              </div>

              <aside className="space-y-5">
                <div className="admin-blog-field">
                  <span>Cover image <small>Use a real LAHIT photo when available</small></span>
                  <div className="overflow-hidden rounded-2xl border border-primary/10 bg-primary/[0.025]">
                    <div className="relative aspect-[16/10] bg-primary/5">
                      {formData.coverImage ? (
                        <Image
                          src={formData.coverImage}
                          alt="Selected blog cover"
                          fill
                          unoptimized
                          className="object-cover"
                        />
                      ) : (
                        <div className="flex h-full flex-col items-center justify-center gap-2 text-primary/40">
                          <ImageIcon className="h-8 w-8" />
                          <span className="text-xs font-semibold">No cover image yet</span>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-3 p-3">
                      <label className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-full bg-primary px-4 text-xs font-bold text-white transition hover:bg-primary/85">
                        {uploadingCoverImage ? 'Uploading…' : formData.coverImage ? 'Replace image' : 'Add cover image'}
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={(event) => handleCoverImageUpload(event.target.files?.[0])}
                        />
                      </label>
                      {formData.coverImage && (
                        <button
                          type="button"
                          onClick={() => setFormData((current) => ({ ...current, coverImage: '' }))}
                          className="text-xs font-bold text-red-700 hover:underline"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                  {formData.coverImage.startsWith('/images/blog/') && (
                    <button
                      type="button"
                      onClick={() => uploadLocalCoverToCloudinary(formData.coverImage)}
                      disabled={uploadingCoverImage}
                      className="w-full rounded-full border border-primary/15 px-4 py-2 text-xs font-bold text-primary hover:bg-primary/5 disabled:opacity-50"
                    >
                      {uploadingCoverImage ? 'Uploading to Cloudinary…' : 'Move this cover to Cloudinary'}
                    </button>
                  )}
                  <select
                    value={LOCAL_COVER_OPTIONS.some((option) => option.value === formData.coverImage) ? formData.coverImage : ''}
                    onChange={(event) => uploadLocalCoverToCloudinary(event.target.value)}
                    className="select select-bordered w-full"
                    aria-label="Upload an existing LAHIT cover photo to Cloudinary"
                  >
                    <option value="">Upload an existing LAHIT photo to Cloudinary…</option>
                    {LOCAL_COVER_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                </div>

                <label className="admin-blog-field">
                  <span>Category</span>
                  <select
                    name="category"
                    value={formData.category}
                    onChange={handleChange}
                    className="select select-bordered w-full"
                  >
                    {[...new Set([...BLOG_CATEGORIES, ...blogs.map((blog) => blog.category).filter(Boolean)])].map((category) => (
                      <option key={category} value={category}>{category}</option>
                    ))}
                  </select>
                </label>
                <label className="admin-blog-field">
                  <span>Author</span>
                  <input
                    type="text"
                    name="author"
                    value={formData.author}
                    onChange={handleChange}
                    className="input input-bordered w-full"
                    placeholder="LAHIT Team"
                  />
                </label>
                <label className="admin-blog-field">
                  <span>Tags <small>Separate with commas</small></span>
                  <input
                    type="text"
                    name="tags"
                    value={formData.tags}
                    onChange={handleChange}
                    className="input input-bordered w-full"
                    placeholder="rescue, recovery, Uttarakhand"
                  />
                </label>
                <label className="admin-blog-featured">
                  <input
                    type="checkbox"
                    name="featured"
                    checked={formData.featured}
                    onChange={handleChange}
                    className="checkbox checkbox-secondary checkbox-sm"
                  />
                  <span><Sparkles className="h-4 w-4" /> Feature this post</span>
                </label>
              </aside>
            </div>

            <div className="admin-blog-editor-footer mt-7 flex flex-wrap items-center justify-between gap-4 border-t border-primary/10 pt-5">
              <p className="text-xs leading-relaxed text-primary/50">
                <strong className="text-primary/70">Save draft</strong> keeps the post private. Publishing makes it visible on the website.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" variant="primary" size="sm" loading={submitting} onClick={() => { submitIntent.current = 'draft'; }}>
                  Save draft
                </Button>
                <Button type="submit" variant="success" size="sm" loading={submitting} onClick={() => { submitIntent.current = 'publish'; }}>
                  Publish post
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={closeForm}>
                  Cancel
                </Button>
              </div>
            </div>
          </form>
        </section>
        )}
      </dialog>

      <section className="admin-blog-library" aria-label="Blog post library">
        <div className="mb-5 flex flex-col gap-4 border-b border-primary/10 pb-5 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <h2 className="text-xl font-black tracking-tight text-primary">Your posts</h2>
            <p className="mt-1 text-xs text-primary/50">{visibleBlogs.length} {visibleBlogs.length === 1 ? 'post' : 'posts'} shown</p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="admin-blog-search">
              <Search className="h-4 w-4 shrink-0 text-primary/35" />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search posts, tags, authors"
                aria-label="Search blog posts"
              />
            </label>
            <select
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
              className="select select-bordered min-h-11 w-full rounded-full bg-white sm:w-48"
              aria-label="Filter by category"
            >
              <option value="all">All categories</option>
              {categoryOptions.map((category) => <option key={category} value={category}>{category}</option>)}
            </select>
          </div>
        </div>

        <div className="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="Filter posts by status">
          {[
            ['all', 'All posts', counts.all],
            ['draft', 'Drafts', counts.draft],
            ['published', 'Published', counts.published],
          ].map(([value, label, count]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={filter === value}
              onClick={() => setFilter(value)}
              className={'admin-blog-filter ' + (filter === value ? 'admin-blog-filter-active' : '')}
            >
              {label}<span>{count}</span>
            </button>
          ))}
        </div>

        {visibleBlogs.length === 0 ? (
          <div className="admin-blog-empty">
            <span><BookOpen className="h-6 w-6" /></span>
            <h3>{blogs.length === 0 ? 'Your story library is ready.' : 'No posts match these filters.'}</h3>
            <p>{blogs.length === 0 ? 'Start with a real moment from LAHIT’s rescue or community work.' : 'Try another search or clear the filters.'}</p>
            {blogs.length === 0 ? (
              <Button onClick={openNewPost} variant="primary" size="sm">Write your first post</Button>
            ) : (
              <button type="button" onClick={() => { setFilter('all'); setCategoryFilter('all'); setSearch(''); }} className="text-sm font-bold text-primary underline underline-offset-4">
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {visibleBlogs.map((blog) => (
              <article key={blog._id} className="admin-blog-card group">
                <div className="relative aspect-[16/9] overflow-hidden bg-primary/5">
                  {blog.coverImage && !imageErrors[blog._id] ? (
                    <Image
                      src={blog.coverImage}
                      alt=""
                      fill
                      unoptimized
                      sizes="(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 33vw"
                      className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                      onError={() => setImageErrors((current) => ({ ...current, [blog._id]: true }))}
                    />
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center gap-2 text-primary/35">
                      <ImageIcon className="h-7 w-7" />
                      <span className="text-[0.68rem] font-bold">{blog.coverImage ? 'Cover could not load' : 'Cover image needed'}</span>
                    </div>
                  )}
                  <span className={'admin-blog-status ' + (blog.published ? 'admin-blog-status-published' : 'admin-blog-status-draft')}>
                    {statusLabel(blog)}
                  </span>
                  {blog.featured && <span className="admin-blog-featured-badge"><Sparkles className="h-3 w-3" /> Featured</span>}
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <div className="mb-3 flex flex-wrap items-center gap-2 text-[0.68rem] font-bold text-primary/45">
                    <span className="rounded-full border border-primary/15 px-2.5 py-1 text-primary/70">{blog.category || 'General'}</span>
                    <span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" />{formatDate(blog.updatedAt || blog.createdAt)}</span>
                  </div>
                  <h3 className="line-clamp-2 text-lg font-black leading-snug tracking-[-0.035em] text-primary">{blog.title || 'Untitled draft'}</h3>
                  <p className="mt-2 line-clamp-3 min-h-[3.75rem] text-sm leading-relaxed text-primary/58">
                    {blog.excerpt || 'Add a short description so readers know what this story is about.'}
                  </p>
                  <div className="mt-auto flex items-center justify-between gap-3 border-t border-primary/10 pt-4">
                    <span className="truncate text-xs font-semibold text-primary/45">{blog.author || 'LAHIT Team'}</span>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => editBlog(blog)}
                        className="admin-blog-icon-action"
                        aria-label={'Edit ' + (blog.title || 'draft')}
                        title="Edit post"
                      >
                        <Edit className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => togglePublish(blog)}
                        disabled={togglingId === blog._id}
                        className={'admin-blog-action ' + (blog.published ? 'admin-blog-unpublish' : 'admin-blog-publish')}
                      >
                        {togglingId === blog._id ? 'Saving…' : blog.published ? 'Unpublish' : 'Publish'}
                      </button>
                      <button
                        type="button"
                        onClick={() => requestDelete(blog)}
                        disabled={deletingId === blog._id}
                        className="admin-blog-icon-action admin-blog-delete-action"
                        aria-label={'Delete ' + (blog.title || 'draft')}
                        title="Delete post"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <dialog
        ref={deleteDialogRef}
        aria-labelledby="delete-blog-title"
        aria-describedby="delete-blog-description"
        onClose={() => setDeleteTarget(null)}
        onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
        className="blog-delete-dialog w-[calc(100%-1.5rem)] max-w-md overflow-hidden rounded-2xl border border-primary/10 bg-white p-0 text-primary shadow-2xl"
      >
        {deleteTarget && (
          <div>
            <div className="px-5 pb-4 pt-5 sm:px-6">
              <span className="text-xs font-extrabold uppercase tracking-[0.12em] text-red-700">Delete post</span>
              <h2 id="delete-blog-title" className="mt-2 text-xl font-black tracking-[-0.03em]">Delete this post?</h2>
              <p id="delete-blog-description" className="mt-3 break-words text-sm leading-relaxed text-primary/65">
                “{deleteTarget.title || 'Untitled draft'}” will be permanently removed.
              </p>
              {message.type === 'error' && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">{message.text}</p>}
            </div>
            <footer className="flex justify-end gap-2 border-t border-primary/10 bg-primary/[0.025] px-5 py-4 sm:px-6">
              <button type="button" autoFocus onClick={() => deleteDialogRef.current?.close()} className="inline-flex h-10 items-center rounded-lg px-4 text-sm font-semibold text-primary/65 hover:bg-primary/5">
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingId === deleteTarget._id}
                onClick={confirmDelete}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-red-700 px-4 text-sm font-bold text-white hover:bg-red-800 disabled:cursor-wait disabled:opacity-60"
              >
                <Trash2 className="h-4 w-4" />{deletingId === deleteTarget._id ? 'Deleting…' : 'Delete post'}
              </button>
            </footer>
          </div>
        )}
      </dialog>
    </div>
  );
}
