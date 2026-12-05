export const BLOG_CATEGORIES = [
  'Field Updates',
  'Medical Updates',
  'Feeding Drives',
  'Adoption',
  'Volunteer Events',
  'General',
];

export function normalizeBlogCategory(category) {
  const name = String(category || '').trim();
  return name === 'Rescue Stories' ? 'Field Updates' : name || 'General';
}
