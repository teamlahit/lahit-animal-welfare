import mongoose from 'mongoose';

const BlogSchema = new mongoose.Schema({
  title: {
    type: String,
    default: '',
  },
  slug: {
    type: String,
    unique: true,
    lowercase: true,
  },
  excerpt: {
    type: String,
    default: '',
  },
  content: {
    type: String,
    default: '',
  },
  coverImage: {
    type: String,
    default: '',
  },
  author: {
    type: String,
    default: 'Admin',
  },
  category: {
    type: String,
    default: 'General',
    trim: true,
  },
  tags: [{
    type: String,
  }],
  published: {
    type: Boolean,
    default: false,
  },
  featured: {
    type: Boolean,
    default: false,
  },
  views: {
    type: Number,
    default: 0,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

BlogSchema.pre('save', function() {
  if (!this.slug && this.title) {
    this.slug = this.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || `draft-${this._id}`;
  } else if (!this.slug) {
    this.slug = `draft-${this._id}`;
  }
  this.updatedAt = new Date();
});

BlogSchema.index({ published: 1, createdAt: -1 });
BlogSchema.index({ published: 1, category: 1, createdAt: -1 });
BlogSchema.index({ published: 1, featured: 1, createdAt: -1 });

const cachedBlogSchema = mongoose.models.Blog?.schema;
if (cachedBlogSchema && (
  cachedBlogSchema.path('title')?.isRequired ||
  cachedBlogSchema.path('excerpt')?.isRequired ||
  cachedBlogSchema.path('content')?.isRequired ||
  cachedBlogSchema.path('published')?.defaultValue !== false
)) {
  delete mongoose.models.Blog;
}

export default mongoose.models.Blog || mongoose.model('Blog', BlogSchema);
