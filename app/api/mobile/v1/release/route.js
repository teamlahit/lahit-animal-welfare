import android from '@/lib/android-release.json';

export function GET() {
  return Response.json({ version: android.version, build: android.build }, {
    headers: { 'Cache-Control': 'public, max-age=300' },
  });
}
