import { readJson, respond } from '@/lib/recorder-library/http';
import { getScript, LibraryError, requireUser, takeDownScript } from '@/lib/recorder-library/store';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ slug: string }> };

/** One script, with the exact text that EGDesk saves. */
export async function GET(_request: Request, { params }: Context) {
  return respond(async () => {
    const entry = await getScript((await params).slug);
    if (!entry) throw new LibraryError(404, 'This script is no longer in the library.');
    const { script, ...download } = entry;
    void script;
    return { entry: download };
  });
}

/** Takes a script down, or switches it off for everyone (`disable`, EGDesk's account only). */
export async function DELETE(request: Request, { params }: Context) {
  return respond(async () => {
    const user = await requireUser(request);
    return takeDownScript(user, (await params).slug, await readJson(request));
  });
}
