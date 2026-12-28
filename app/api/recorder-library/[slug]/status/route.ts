import { respond } from '@/lib/recorder-library/http';
import { getVersionStatus, LibraryError } from '@/lib/recorder-library/store';

export const dynamic = 'force-dynamic';

/** EGDesk asks this before it runs a script from the library. */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  return respond(async () => {
    const version = Number(new URL(request.url).searchParams.get('version'));
    if (!Number.isInteger(version) || version < 1) throw new LibraryError(400, 'The version is missing.');
    return getVersionStatus((await params).slug, version);
  });
}
