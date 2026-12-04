'use client';

import { useState, useEffect, useRef } from 'react';
import { Trash2, Edit, FileText } from 'lucide-react';
import Image from 'next/image';
import Button from '@/components/ui/Button';
import { uploadImage } from '@/lib/upload-image';
import { BLOG_CATEGORIES } from '@/lib/blog-categories';

export default function AdminBlogs() {
  const [blogs, setBlogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingBlog, setEditingBlog] = useState(null);
  const submitIntent = useRef('draft');
  const [formData, setFormData] = useState({
    title: '',
    excerpt: '',
    content: '',
    coverImage: '',
    author: 'Admin',
    category: 'General',
    tags: '',
    published: false,
    featured: false
  });
  const [message, setMessage] = useState({ type: '', text: '' });
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [togglingId, setTogglingId] = useState(null);
  const [uploadingCoverImage, setUploadingCoverImage] = useState(false);

  useEffect(() => {
    fetchBlogs();
  }, []);

  async function fetchBlogs() {
    try {
      const res = await fetch('/api/blogs?all=true');
      const data = await res.json();
      if (data.success) {
        setBlogs(data.data);
      }
    } catch (error) {
      console.error('Error fetching blogs:', error);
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
      ['title', 'title'],
      ['excerpt', 'excerpt'],
      ['content', 'content'],
    ];
    const missingFields = requiredFields
      .filter(([field]) => !String(formData[field] || '').trim())
      .map(([, label]) => label);

    if (published && missingFields.length) {
      setMessage({ type: 'error', text: `Complete these fields before publishing: ${missingFields.join(', ')}.` });
      return;
    }

    const hasDraftContent = ['title', 'excerpt', 'content', 'coverImage', 'tags']
      .some((field) => String(formData[field] || '').trim());
    if (!published && !hasDraftContent) {
      setMessage({ type: 'error', text: 'Add some post details before saving a draft.' });
      return;
    }

    setSubmitting(true);

    try {
      const payload = {
        ...formData,
        published,
        tags: formData.tags.split(',').map(t => t.trim()).filter(Boolean)
      };

      const url = editingBlog ? `/api/blogs/${editingBlog._id}` : '/api/blogs';
      const method = editingBlog ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();

      if (data.success) {
        setMessage({ type: 'success', text: published ? 'Blog post published.' : 'Blog post saved as a draft.' });
        fetchBlogs();
        resetForm();
      } else {
        setMessage({ type: 'error', text: data.error || 'Failed to save blog.' });
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Error saving blog.' });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id) {
    if (!confirm('Are you sure you want to delete this blog post?')) return;
    setDeletingId(id);

    try {
      const res = await fetch(`/api/blogs/${id}`, { method: 'DELETE' });
      const data = await res.json();
      
      if (data.success) {
        setMessage({ type: 'success', text: 'Blog deleted successfully!' });
        fetchBlogs();
      } else {
        setMessage({ type: 'error', text: 'Failed to delete blog.' });
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Error deleting blog.' });
    } finally {
      setDeletingId(null);
    }
  }

  async function togglePublish(blog) {
    setTogglingId(blog._id);
    const previousPublished = blog.published;
    setBlogs(prev => prev.map(b => 
      b._id === blog._id ? { ...b, published: !blog.published } : b
    ));

    try {
      const res = await fetch(`/api/blogs/${blog._id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ published: !blog.published })
      });
      const data = await res.json();
      
      if (!data.success) {
        setBlogs(prev => prev.map(b => 
          b._id === blog._id ? { ...b, published: previousPublished } : b
        ));
        setMessage({ type: 'error', text: data.error || 'Could not update the blog post status.' });
      } else {
        setMessage({ type: 'success', text: !blog.published ? 'Blog post published.' : 'Blog post saved as a draft.' });
      }
    } catch (error) {
      console.error('Error toggling publish:', error);
      setBlogs(prev => prev.map(b => 
        b._id === blog._id ? { ...b, published: previousPublished } : b
      ));
      setMessage({ type: 'error', text: 'Could not update the blog post status.' });
    } finally {
      setTogglingId(null);
    }
  }

  function editBlog(blog) {
    setEditingBlog(blog);
    setFormData({
      title: blog.title,
      excerpt: blog.excerpt,
      content: blog.content,
      coverImage: blog.coverImage || '',
      author: blog.author || 'Admin',
      category: blog.category || 'General',
      tags: (blog.tags || []).join(', '),
      published: blog.published,
      featured: blog.featured || false
    });
    setShowForm(true);
  }

  function resetForm() {
    setShowForm(false);
    setEditingBlog(null);
    setFormData({
      title: '',
      excerpt: '',
      content: '',
      coverImage: '',
      author: 'Admin',
      category: 'General',
      tags: '',
      published: false,
      featured: false
    });
    submitIntent.current = 'draft';
    setUploadingCoverImage(false);
  }

  async function handleCoverImageUpload(file) {
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setMessage({ type: 'error', text: 'Please choose an image file.' });
      return;
    }

    if (file.size > 8 * 1024 * 1024) {
      setMessage({ type: 'error', text: 'Image files must be smaller than 8 MB.' });
      return;
    }

    setUploadingCoverImage(true);
    setMessage({ type: '', text: '' });

    try {
      const result = await uploadImage(file);
      setFormData(prev => ({ ...prev, coverImage: result.url }));
      setMessage({ type: 'success', text: 'Cover image uploaded successfully.' });
    } catch (error) {
      setMessage({ type: 'error', text: error.message || 'Image upload failed.' });
    } finally {
      setUploadingCoverImage(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-primary">Loading...</div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-8 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <h1 className="text-3xl font-bold text-primary">Blog Posts</h1>
        <Button 
          onClick={() => { resetForm(); setShowForm(true); }}
          variant="primary"
          icon={FileText}
        >
          + Add New Post
        </Button>
      </div>

      {message.text && (
        <div className={`mb-6 p-4 rounded-xl ${
          message.type === 'success' 
            ? 'bg-success/10 text-success-content' 
            : 'bg-error/10 text-error-content'
        }`}>
          {message.text}
        </div>
      )}

      {showForm && (
        <div className="card bg-base-100 shadow-sm mb-8">
          <div className="card-body">
            <h2 className="card-title text-primary">
              {editingBlog ? 'Edit Blog Post' : 'Add New Blog Post'}
            </h2>
            <p className="text-sm text-primary/60">Save work privately as a draft. Title, excerpt, and content are required to publish.</p>
            <form onSubmit={handleSubmit}>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-primary mb-2">Title</label>
                  <input
                    type="text"
                    name="title"
                    value={formData.title}
                    onChange={handleChange}
                    className="input input-bordered w-full"
                    placeholder="Enter blog title"
                  />
                </div>
                
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-primary mb-2">Excerpt</label>
                  <textarea
                    name="excerpt"
                    value={formData.excerpt}
                    onChange={handleChange}
                    rows={2}
                    className="textarea textarea-bordered w-full"
                    placeholder="Short summary of the post"
                  />
                </div>
                
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-primary mb-2">Content</label>
                  <textarea
                    name="content"
                    value={formData.content}
                    onChange={handleChange}
                    rows={8}
                    className="textarea textarea-bordered w-full"
                    placeholder="Full blog content (HTML supported)"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-primary mb-2">Cover Image</label>
                  <div className="rounded-xl border border-base-300 bg-base-200/40 p-3">
                    {formData.coverImage ? (
                      <div className="relative h-40 w-full overflow-hidden rounded-lg mb-3">
                        <Image src={formData.coverImage} alt="Blog cover preview" fill unoptimized className="object-cover" />
                      </div>
                    ) : (
                      <div className="flex h-40 w-full items-center justify-center rounded-lg border border-dashed border-base-300 text-sm text-primary/60 mb-3">
                        No cover image selected
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-3">
                      <label className="btn btn-sm btn-primary cursor-pointer">
                        {uploadingCoverImage ? 'Uploading...' : 'Upload image'}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(event) => handleCoverImageUpload(event.target.files?.[0])}
                        />
                      </label>

                      {formData.coverImage && (
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost text-error"
                          onClick={() => setFormData(prev => ({ ...prev, coverImage: '' }))}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-primary mb-2">Category</label>
                  <input
                    name="category"
                    value={formData.category}
                    onChange={handleChange}
                    list="blog-category-options"
                    className="input input-bordered w-full"
                    placeholder="Choose or create a category"
                  />
                  <datalist id="blog-category-options">
                    {[...new Set([...BLOG_CATEGORIES, ...blogs.map((blog) => blog.category).filter(Boolean)])].map((category) => (
                      <option key={category} value={category} />
                    ))}
                  </datalist>
                  <p className="mt-1 text-xs text-primary/55">Choose an existing category or type a new one.</p>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-primary mb-2">Tags (comma-separated)</label>
                  <input
                    type="text"
                    name="tags"
                    value={formData.tags}
                    onChange={handleChange}
                    className="input input-bordered w-full"
                    placeholder="rescue, dog, deharadun"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-primary mb-2">Author</label>
                  <input
                    type="text"
                    name="author"
                    value={formData.author}
                    onChange={handleChange}
                    className="input input-bordered w-full"
                  />
                </div>
              </div>
              
              <div className="flex gap-3 mt-6">
                <label className="label cursor-pointer">
                  <input
                    type="checkbox"
                    name="featured"
                    checked={formData.featured}
                    onChange={handleChange}
                    className="checkbox checkbox-secondary"
                  />
                  <span className="label-text ml-2">Featured</span>
                </label>
              </div>
              
              <div className="mt-6 flex flex-wrap gap-3">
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
                  Publish post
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

      <div className="card bg-base-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="table">
            <thead className="bg-base-200">
              <tr>
                <th className="text-primary">Title</th>
                <th className="text-primary">Category</th>
                <th className="text-primary">Author</th>
                <th className="text-primary">Featured</th>
                <th className="text-primary">Status</th>
                <th className="text-primary">Date</th>
                <th className="text-right text-primary">Actions</th>
              </tr>
            </thead>
            <tbody>
              {blogs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center text-primary/60 py-8">
                    No blog posts yet. Save a draft or publish your first post.
                  </td>
                </tr>
              ) : (
                blogs.map((blog) => (
                  <tr key={blog._id} className="hover:bg-base-200/50">
                    <td>
                      <div>
                        <p className="font-medium text-primary">{blog.title}</p>
                        <p className="text-xs text-primary/60 line-clamp-1">{blog.excerpt}</p>
                      </div>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <span className="badge badge-primary badge-outline" style={{ display: 'inline-flex', width: 'max-content', whiteSpace: 'nowrap' }}>{blog.category}</span>
                    </td>
                    <td className="text-primary/70">{blog.author}</td>
                    <td>
                      {blog.featured ? (
                        <span className="badge badge-secondary">Featured</span>
                      ) : (
                        <span className="text-primary/40">-</span>
                      )}
                    </td>
                    <td>
                      <div className="flex flex-col items-start gap-1.5">
                        <span className={`badge ${blog.published ? 'badge-success' : 'badge-ghost'}`}>
                          {blog.published ? 'Published' : 'Draft'}
                        </span>
                        <button
                          onClick={() => togglePublish(blog)}
                          disabled={togglingId === blog._id}
                          className="btn btn-xs btn-ghost"
                          aria-label={blog.published ? `Unpublish ${blog.title}` : `Publish ${blog.title || 'draft'}`}
                        >
                          {togglingId === blog._id ? 'Updating…' : blog.published ? 'Unpublish' : 'Publish'}
                        </button>
                      </div>
                    </td>
                    <td className="text-primary/70 text-sm">
                      {new Date(blog.createdAt).toLocaleDateString()}
                    </td>
                    <td>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => editBlog(blog)}
                          className="btn btn-sm btn-ghost text-primary"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(blog._id)}
                          disabled={deletingId === blog._id}
                          className="btn btn-sm btn-ghost text-error"
                        >
                          {deletingId === blog._id ? '...' : <Trash2 className="w-4 h-4" />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
