import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import connectDB from '@/lib/mongodb';
import Blog from '@/models/Blog';
import { normalizeBlogCategory } from '@/lib/blog-categories';
import { requireAdmin, unauthorizedResponse } from '@/lib/admin-api';
import { apiErrorResponse } from '@/lib/api-error';
import { PRIVATE_CACHE_CONTROL } from '@/lib/cache-headers';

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

export async function GET(request) {
  try {
    await connectDB();
    const { searchParams } = new URL(request.url);
    const includeAll = searchParams.get('all') === 'true';
    if (includeAll && !(await requireAdmin())) return unauthorizedResponse();
    const category = searchParams.get('category');
    const featured = searchParams.get('featured');
    const slug = searchParams.get('slug');
    
    let query = {};
    if (!includeAll) {
      query.published = true;
    }
    if (category) {
      const normalized = normalizeBlogCategory(category);
      query.category = normalized === 'Field Updates'
        ? { $in: [normalized, 'Rescue Stories'] }
        : normalized;
    }
    if (featured === 'true') {
      query.featured = true;
    }
    if (slug) {
      query.slug = slug;
    }
    
    const blogs = await Blog.find(query).sort({ createdAt: -1 }).lean();
    
    return NextResponse.json({ success: true, data: blogs.map((blog) => ({ ...blog, category: normalizeBlogCategory(blog.category) })) }, {
      headers: { 'Cache-Control': includeAll ? PRIVATE_CACHE_CONTROL : 'no-store, max-age=0' }
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request) {
  try {
    if (!(await requireAdmin())) return unauthorizedResponse();
    await connectDB();
    const body = await request.json();
    const title = String(body.title || '').trim();
    const published = body.published === true || body.published === 'true';
    const payload = {
      ...body,
      title,
      category: normalizeBlogCategory(body.category),
      published,
      slug: slugifyTitle(title) || `draft-${randomUUID()}`,
    };
    const missingFields = published ? missingBlogFields(payload) : [];
    if (missingFields.length) {
      return NextResponse.json({
        success: false,
        error: `Complete these fields before publishing: ${missingFields.join(', ')}.`,
      }, { status: 400 });
    }
    const blog = await new Blog(payload).save({ validateBeforeSave: false });
    return NextResponse.json({ success: true, data: blog }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
