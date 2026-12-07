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
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'res.cloudinary.com' },
      { protocol: 'https', hostname: 'images.unsplash.com' },
    ],
  },
  async headers() {
    return bundledHeroAssets.map((source) => ({
      source,
      headers: immutableAssetHeaders,
    }));
  },
  trailingSlash: true,
  reactStrictMode: false,
};

export default nextConfig;
