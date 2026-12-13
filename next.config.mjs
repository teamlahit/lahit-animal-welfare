const mobileStaging = process.env.LAHIT_MOBILE_STAGING === '1';

if (process.env.VERCEL_GIT_COMMIT_REF === 'mobile-staging' || mobileStaging) {
  if (!mobileStaging) {
    throw new Error('Deploy mobile-staging from the dedicated LAHIT staging project.');
  }

  const stagingDatabase = /^mongodb(?:\+srv)?:\/\/[^/?#]+\/lahit_mobile_staging(?:\?|$)/;
  if (!stagingDatabase.test(process.env.MONGODB_URI ?? '')) {
    throw new Error('Mobile staging requires a connection URI for the lahit_mobile_staging database.');
  }

  const stagingUrl = new URL(process.env.NEXTAUTH_URL ?? '');
  const siteUrl = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? '');
  if (
    stagingUrl.protocol !== 'https:' ||
    stagingUrl.origin !== siteUrl.origin ||
    /(?:^|\.)lahitanimalwelfaregroup\.com$/i.test(stagingUrl.hostname)
  ) {
    throw new Error('Mobile staging requires matching NextAuth and site URLs on a separate HTTPS host.');
  }
}

/** @type {import('next').NextConfig} */
const immutableAssetHeaders = [
  { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
];
const bundledHeroAssets = ['v2', 'v3', 'v5', 'v6'].flatMap((version) => [
  '/images/rescue-hero-' + version + '.webp',
  '/images/responsive/rescue-hero-' + version + '-960.webp',
  '/images/responsive/rescue-hero-' + version + '-1600.webp',
]);

const nextConfig = {
  ...(process.env.LAHIT_MOBILE_LOCAL === '1' ? { distDir: '.next-mobile-local' } : {}),
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'res.cloudinary.com' },
      { protocol: 'https', hostname: 'images.unsplash.com' },
    ],
  },
  async headers() {
    const heroHeaders = bundledHeroAssets.map((source) => ({ source, headers: immutableAssetHeaders }));
    if (!mobileStaging) return heroHeaders;
    return [...heroHeaders, {
      source: '/api/mobile/v1/:path*',
      headers: [
        { key: 'Access-Control-Allow-Origin', value: 'http://localhost:8081' },
        { key: 'Access-Control-Allow-Methods', value: 'GET, POST, PUT, PATCH, OPTIONS' },
        { key: 'Access-Control-Allow-Headers', value: 'Accept, Authorization, Content-Type, Idempotency-Key' },
        { key: 'Access-Control-Max-Age', value: '600' },
        { key: 'Vary', value: 'Origin' },
      ],
    }, {
      source: '/:path*',
      headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
    }];
  },
  trailingSlash: true,
  reactStrictMode: false,
};

export default nextConfig;
