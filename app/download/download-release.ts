import { NextResponse } from 'next/server';

const downloadableAssetPattern = /\.(dmg|exe|msi|pkg|zip|tar\.gz|apk)$/i;
const zipAssetPattern = /\.zip$/i;
const apkAssetPattern = /\.apk$/i;
const ignoredAssetPattern = /\.(blockmap|sha256|sig|yml|yaml|json)$/i;

type GitHubReleaseAsset = {
  name: string;
  browser_download_url: string;
};

type GitHubRelease = {
  assets?: GitHubReleaseAsset[];
  draft?: boolean;
  prerelease?: boolean;
};

type LatestReleaseConfig = {
  apiUrl: string;
  fallbackUrl: string;
};

function githubRequestHeaders(): HeadersInit {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'egdesk-website',
  };
  const token = process.env.GITHUB_TOKEN?.trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

type ReleaseAssetSelection = {
  preferApk?: boolean;
  /** Prefer a .zip portable build (e.g. EGDesk website download). Falls back to installer assets. */
  preferZip?: boolean;
  /** When set, match this release asset filename (case-insensitive) before any other APK. */
  apkAssetName?: string;
};

function selectDownloadAsset(
  assets: GitHubReleaseAsset[] = [],
  selection: ReleaseAssetSelection = {},
) {
  const { preferApk, preferZip, apkAssetName } = selection;
  if (preferZip) {
    const zipAsset = assets.find(
      (asset) =>
        zipAssetPattern.test(asset.name) &&
        !ignoredAssetPattern.test(asset.name) &&
        Boolean(asset.browser_download_url),
    );
    if (zipAsset) return zipAsset;
  }

  if (preferApk || apkAssetName) {
    if (apkAssetName) {
      const target = apkAssetName.toLowerCase();
      const namedApk = assets.find(
        (asset) =>
          asset.name?.toLowerCase() === target &&
          !ignoredAssetPattern.test(asset.name) &&
          Boolean(asset.browser_download_url),
      );
      if (namedApk) return namedApk;
    }

    const apkAsset = assets.find(
      (asset) =>
        apkAssetPattern.test(asset.name) &&
        !ignoredAssetPattern.test(asset.name) &&
        Boolean(asset.browser_download_url),
    );
    if (apkAsset) return apkAsset;
  }

  const installerAsset = assets.find(
    (asset) =>
      downloadableAssetPattern.test(asset.name) &&
      !apkAssetPattern.test(asset.name) &&
      !ignoredAssetPattern.test(asset.name) &&
      Boolean(asset.browser_download_url),
  );

  return installerAsset ?? assets.find((asset) => Boolean(asset.browser_download_url));
}

function downloadUrlFromRelease(
  release: GitHubRelease | null | undefined,
  selection: ReleaseAssetSelection = {},
): string | undefined {
  return selectDownloadAsset(release?.assets, selection)?.browser_download_url;
}

async function fetchGitHubJson<T>(url: string): Promise<T | null> {
  const response = await fetch(url, {
    headers: githubRequestHeaders(),
    cache: 'no-store',
  });
  if (!response.ok) return null;
  return (await response.json()) as T;
}

/** Prefer GitHub "latest", but fall back to the newest stable release that has a matching asset. */
async function resolveLatestInstallerDownloadUrl(
  apiLatestUrl: string,
  selection: ReleaseAssetSelection = {},
): Promise<string | null> {
  const latest = await fetchGitHubJson<GitHubRelease>(apiLatestUrl);
  const fromLatest = downloadUrlFromRelease(latest, selection);
  if (fromLatest) return fromLatest;

  const listUrl = apiLatestUrl.replace(/\/releases\/latest$/u, '/releases?per_page=30');
  const releases = await fetchGitHubJson<GitHubRelease[]>(listUrl);
  if (!Array.isArray(releases)) return null;

  for (const release of releases) {
    if (release.draft || release.prerelease) continue;
    const url = downloadUrlFromRelease(release, selection);
    if (url) return url;
  }

  return null;
}

type RedirectLatestReleaseOptions = LatestReleaseConfig & ReleaseAssetSelection;

export async function redirectToLatestReleaseAsset({
  apiUrl,
  fallbackUrl,
  preferApk,
  preferZip,
  apkAssetName,
}: RedirectLatestReleaseOptions) {
  try {
    const downloadUrl = await resolveLatestInstallerDownloadUrl(apiUrl, {
      preferApk,
      preferZip,
      apkAssetName,
    });
    return NextResponse.redirect(downloadUrl ?? fallbackUrl);
  } catch {
    return NextResponse.redirect(fallbackUrl);
  }
}
