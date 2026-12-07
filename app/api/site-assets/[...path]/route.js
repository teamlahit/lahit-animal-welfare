import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Settings from '@/models/Settings';
import { siteAssets } from '@/lib/site-assets';
import { PUBLIC_CACHE_CONTROL } from '@/lib/cache-headers';

export const dynamic = 'force-dynamic';

function redirectToAsset(request, target) {
  const response = NextResponse.redirect(new URL(target, request.url));
  response.headers.set('Cache-Control', PUBLIC_CACHE_CONTROL);
  return response;
}

export async function GET(request, { params }) {
  const { path = [] } = await params;
  const sourceUrl = '/' + path.join('/');
  if (!siteAssets.some((asset) => asset.url === sourceUrl)) {
    return NextResponse.json({ success: false, error: 'Site image not found.' }, { status: 404 });
  }

  const width = new URL(request.url).searchParams.get('width');
  let fallback = sourceUrl;
  if (sourceUrl === '/lahit.png' && width === '96') {
    fallback = '/images/responsive/lahit-logo.webp';
  } else if (/^\/images\/rescue-hero-v[2356]\.webp$/.test(sourceUrl) && ['960', '1600'].includes(width)) {
    const filename = sourceUrl.split('/').at(-1).replace('.webp', '');
    fallback = '/images/responsive/' + filename + '-' + width + '.webp';
  }

  try {
    await connectDB();
    const settings = await Settings.findOne().select('siteAssetOverrides').lean();
    const replacement = settings?.siteAssetOverrides?.find((asset) => asset.sourceUrl === sourceUrl)?.replacementUrl;
    return redirectToAsset(request, replacement || fallback);
  } catch {
    return redirectToAsset(request, fallback);
  }
}
