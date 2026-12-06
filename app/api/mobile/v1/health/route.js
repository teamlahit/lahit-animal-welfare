export function GET() {
  return Response.json(
    { status: 'ok', apiVersion: 'v1' },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
