import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Settings from '@/models/Settings';
import { siteAssets } from '@/lib/site-assets';

export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
  const { path = [] } = await params;
  const sourceUrl = `/${path.join('/')}`;
  if (!siteAssets.some((asset) => asset.url === sourceUrl)) {
    return NextResponse.json({ success: false, error: 'Site image not found.' }, { status: 404 });
  }

  const width = new URL(request.url).searchParams.get('width');
  let fallback = sourceUrl;
  if (sourceUrl === '/lahit.png' && width === '96') {
    fallback = '/images/responsive/lahit-logo.webp';
  } else if (/^\/images\/rescue-hero-v[2356]\.webp$/.test(sourceUrl) && ['960', '1600'].includes(width)) {
    const filename = sourceUrl.split('/').at(-1).replace('.webp', '');
    fallback = `/images/responsive/${filename}-${width}.webp`;
  }

  try {
    await connectDB();
    const settings = await Settings.findOne().select('siteAssetOverrides').lean();
    const replacement = settings?.siteAssetOverrides?.find((asset) => asset.sourceUrl === sourceUrl)?.replacementUrl;
    const response = NextResponse.redirect(new URL(replacement || fallback, request.url));
    response.headers.set('Cache-Control', 'no-store');
    return response;
  } catch {
    return NextResponse.redirect(new URL(fallback, request.url));
  }
}
