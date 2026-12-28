import { respond } from '@/lib/recorder-library/http';
import { isOfficialAccount, listOwnSlugs, requireUser } from '@/lib/recorder-library/store';

export const dynamic = 'force-dynamic';

/** What the signed-in person may do in the library. */
export async function GET(request: Request) {
  return respond(async () => {
    const user = await requireUser(request);
    return { official: isOfficialAccount(user), slugs: await listOwnSlugs(user) };
  });
}
