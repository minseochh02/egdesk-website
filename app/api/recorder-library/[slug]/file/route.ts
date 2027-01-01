import { getScript, LibraryError } from '@/lib/recorder-library/store';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ slug: string }> };

const headers = { 'Cache-Control': 'no-store' };

function refuse(status: number, error: string, details: string[] = []) {
  return Response.json({ success: false, error, details }, { status, headers });
}

/** The exact script text that EGDesk saves, as a file the browser downloads. */
export async function GET(_request: Request, { params }: Context) {
  try {
    const entry = await getScript((await params).slug);
    if (!entry) return refuse(404, 'This script is no longer in the library.');
    return new Response(entry.body, {
      headers: {
        ...headers,
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="${entry.slug}.json"`,
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    if (error instanceof LibraryError) return refuse(error.status, error.message, error.details);
    console.error('[recorder-library]', error);
    return refuse(500, 'The library is not available right now.');
  }
}
