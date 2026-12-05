import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import connectDB from '@/lib/mongodb';
import Blog from '@/models/Blog';
import { normalizeBlogCategory } from '@/lib/blog-categories';
import { requireAdmin, unauthorizedResponse } from '@/lib/admin-api';
import { apiErrorResponse } from '@/lib/api-error';

export const dynamic = 'force-dynamic';

const REQUIRED_BLOG_FIELDS = {
  title: 'title',
  excerpt: 'excerpt',
  content: 'content',
};

function missingBlogFields(blog) {
  return Object.entries(REQUIRED_BLOG_FIELDS)
    .filter(([field]) => !String(blog[field] || '').trim())
    .map(([, label]) => label);
}

function slugifyTitle(title) {
  return String(title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

export async function GET(request, { params }) {
  try {
    if (!(await requireAdmin())) return unauthorizedResponse();
    await connectDB();
    const { id } = await params;
    const blog = await Blog.findById(id).lean();
    if (!blog) {
      return NextResponse.json({ success: false, error: 'Blog not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true, data: { ...blog, category: normalizeBlogCategory(blog.category) } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PUT(request, { params }) {
  try {
    if (!(await requireAdmin())) return unauthorizedResponse();
    await connectDB();
    const { id } = await params;
    const body = await request.json();
    const existingBlog = await Blog.findById(id).lean();
    if (!existingBlog) {
      return NextResponse.json({ success: false, error: 'Blog not found' }, { status: 404 });
    }

    const updates = { ...body, updatedAt: new Date() };
    if (body.category !== undefined) {
      updates.category = normalizeBlogCategory(body.category);
    }
    if (body.title !== undefined) {
      updates.title = String(body.title || '').trim();
      if (updates.title) {
        updates.slug = slugifyTitle(updates.title) || `draft-${randomUUID()}`;
      }
    }
    if (body.published !== undefined) {
      updates.published = body.published === true || body.published === 'true';
    }

    const nextBlog = { ...existingBlog, ...updates };
    if (nextBlog.published) {
      const missingFields = missingBlogFields(nextBlog);
      if (missingFields.length) {
        return NextResponse.json({
          success: false,
          error: `Complete these fields before publishing: ${missingFields.join(', ')}.`,
        }, { status: 400 });
      }
    }

    const blog = await Blog.findByIdAndUpdate(id, updates, { returnDocument: 'after', runValidators: false });
    return NextResponse.json({ success: true, data: { ...blog.toObject(), category: normalizeBlogCategory(blog.category) } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function DELETE(request, { params }) {
  try {
    if (!(await requireAdmin())) return unauthorizedResponse();
    await connectDB();
    const { id } = await params;
    const blog = await Blog.findByIdAndDelete(id);
    if (!blog) {
      return NextResponse.json({ success: false, error: 'Blog not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true, data: {} });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
