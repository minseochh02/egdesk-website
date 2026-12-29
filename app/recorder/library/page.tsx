import type { Metadata } from 'next';
import LandingFooter from '@/app/components/landing/LandingFooter';
import LandingHeader from '@/app/components/landing/LandingHeader';
import '@/app/landing/landing.css';
import { listScripts, type LibrarySummary } from '@/lib/recorder-library/store';
import LibraryGrid from './LibraryGrid';
import './library.css';

export const dynamic = 'force-dynamic';

const title = '녹화 스크립트 라이브러리 | EGDesk';
const description = 'EGDesk 사용자가 공유한 브라우저·데스크톱 녹화 스크립트를 찾아 내 EGDesk에 추가하세요.';

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: '/recorder/library' },
  openGraph: { title, description, url: '/recorder/library', siteName: 'EGDesk', locale: 'ko_KR', type: 'website' },
};

export default async function RecorderLibraryPage() {
  let scripts: LibrarySummary[] | null = null;
  try {
    scripts = await listScripts();
  } catch {
    // The reason is already in the server log.
  }

  return (
    <div className="landing-page">
      <LandingHeader activeNav="recorder" />
      <section className="recorder-library">
        <div className="section-title-wrap">
          <h1 className="section-title">녹화 스크립트</h1>
          <p className="section-subtitle">
            웹사이트와 PC 프로그램에서 녹화한 작업을 내 EGDesk에 추가해 쓰세요. EGDesk의 Browser Recorder나 Desktop
            Recorder에서 Public library를 열면 추가하거나 공유할 수 있습니다.
          </p>
        </div>
        {scripts ? (
          <LibraryGrid scripts={scripts} />
        ) : (
          <p className="recorder-library__empty">지금은 목록을 불러올 수 없습니다. 잠시 후 다시 열어 주세요.</p>
        )}
      </section>
      <LandingFooter />
    </div>
  );
}
