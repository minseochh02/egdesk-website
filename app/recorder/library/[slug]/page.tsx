import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import LandingFooter from '@/app/components/landing/LandingFooter';
import LandingHeader from '@/app/components/landing/LandingHeader';
import '@/app/landing/landing.css';
import {
  describeStep,
  isMoneyApp,
  isMoneySite,
  type LibraryBlank,
  type LibraryStep,
} from '@/lib/recorder-library/library-script';
import { getScript } from '@/lib/recorder-library/store';
import { effectLabels, finalStepLabel, kindLabel } from '../labels';
import '../library.css';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ slug: string }> };

const loadScript = cache(getScript);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const entry = await loadScript((await params).slug).catch(() => null);
  if (!entry) return { title: '스크립트를 찾을 수 없습니다 | EGDesk', robots: { index: false } };
  const url = `/recorder/library/${entry.slug}`;
  return {
    title: `${entry.title} | EGDesk 스크립트`,
    description: entry.description,
    alternates: { canonical: url },
    openGraph: { title: entry.title, description: entry.description, url, siteName: 'EGDesk', locale: 'ko_KR' },
  };
}

function StepList({ steps, blanks }: { steps: LibraryStep[]; blanks: LibraryBlank[] }) {
  return (
    <ol>
      {steps.map((step, index) => (
        <li key={index}>
          {describeStep(step, blanks, 'ko')}
          {step.confirm ? <span className="is-final"> (실행 전 확인: {finalStepLabel(step.confirm)})</span> : null}
          {step.steps?.length ? <StepList steps={step.steps} blanks={blanks} /> : null}
        </li>
      ))}
    </ol>
  );
}

export default async function RecorderScriptPage({ params }: Props) {
  const entry = await loadScript((await params).slug);
  if (!entry) notFound();
  const { script } = entry;
  const effects = effectLabels(entry.effects);
  const { desktop } = entry.effects;
  const date = new Date(entry.createdAt).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul' });

  return (
    <div className="landing-page">
      <LandingHeader activeNav="recorder" />
      <section className="recorder-library recorder-library--script">
        <Link href="/recorder/library" className="recorder-library__back">
          ← 전체 스크립트
        </Link>
        <h1 className="section-title">{entry.title}</h1>
        <p className="recorder-library__source">
          {entry.official ? <strong>EGDesk 공식</strong> : entry.authorName} · 버전 {entry.version} · {date}
          <span className="recorder-library__kind">{kindLabel(entry.effects)}</span>
        </p>
        <p className="recorder-library__lead">{entry.description}</p>
        <p className="recorder-library__actions">
          <a
            href={`/api/recorder-library/${entry.slug}/file`}
            className="btn-secondary btn-download"
            download={`${entry.slug}.json`}
          >
            스크립트 파일 받기
          </a>
        </p>

        {entry.official ? null : (
          <p className="recorder-library__warning">
            EGDesk가 확인하지 않은 스크립트입니다. 로그인된 내 계정으로 실행되므로, 아래 {desktop ? '프로그램과' : '사이트와'}
            단계를 보고 믿을 수 있을 때만 추가하세요.
            {entry.sites.some(isMoneySite) ? ' 금융·세금·결제 사이트를 사용합니다. 특히 주의하세요.' : ''}
            {desktop?.apps.some(isMoneyApp) ? ' 금융·세금·결제·회계 프로그램을 사용합니다. 특히 주의하세요.' : ''}
          </p>
        )}

        <div className="recorder-library__block">
          <h2>EGDesk에 추가하기</h2>
          <ol>
            <li>
              {desktop
                ? `${desktop.platform === 'mac' ? 'Mac' : 'Windows PC'}의 EGDesk에서 Desktop Recorder를 엽니다.`
                : 'EGDesk에서 Browser Recorder를 엽니다.'}
            </li>
            <li>Public library를 누르고 “{entry.title}”을(를) 찾습니다.</li>
            <li>Add를 누르고 필요한 내용을 입력합니다.</li>
          </ol>
          <p>스크립트 파일은 위에서 받을 수 있습니다. EGDesk가 저장하는 JSON과 같습니다.</p>
        </div>

        <div className="recorder-library__block">
          <h2>{desktop ? '사용하는 프로그램' : '사용하는 사이트'}</h2>
          <ul>
            {(desktop?.apps ?? entry.sites).map((place) => (
              <li key={place}>{place}</li>
            ))}
          </ul>
          <p>
            {desktop
              ? `다른 프로그램이 앞에 나오면 EGDesk가 실행을 멈춥니다. ${desktop.platform === 'mac' ? 'Mac' : 'Windows'}에서만 실행됩니다.`
              : '다른 사이트로 이동하면 EGDesk가 실행을 멈춥니다.'}
          </p>
        </div>

        <div className="recorder-library__block">
          <h2>하는 일</h2>
          {effects.length > 0 ? (
            <ul>
              {effects.map((effect) => (
                <li key={effect.text} className={effect.final ? 'is-final' : undefined}>
                  {effect.text}
                  {effect.final ? ' (실행 전에 확인을 받습니다)' : ''}
                </li>
              ))}
            </ul>
          ) : (
            <p>화면을 열고 이동합니다. 게시, 전송, 삭제, 결제 단계는 찾지 못했습니다.</p>
          )}
          {desktop?.unnamedClicks ? (
            <p className="is-final">
              일부 클릭에는 버튼 이름이 없어 EGDesk가 전송·삭제·결제 단계를 알아보지 못할 수 있습니다. 처음 실행할 때는 화면을
              지켜보세요.
            </p>
          ) : null}
        </div>

        {entry.effects.certificate ? (
          <div className="recorder-library__block">
            <h2>인증서 로그인</h2>
            <p>
              내 PC에 있는 공동인증서로 로그인합니다. 은행 인증서 창에 선택된 인증서를 사용하며, 스크립트에는 인증서 정보가 들어
              있지 않습니다. 인증서 비밀번호는 로그인할 때마다 한 번만 입력하고, 틀려도 다시 시도하지 않습니다. Chrome이 설치된
              Windows PC에서만 실행됩니다.
            </p>
          </div>
        ) : null}

        {script.blanks.length > 0 ? (
          <div className="recorder-library__block">
            <h2>내가 입력할 내용</h2>
            <ul>
              {script.blanks.map((blank) => (
                <li key={blank.id}>
                  {blank.label}
                  {blank.kind === 'password' ? ' (내 PC에만 저장)' : blank.kind === 'file' ? ' (실행할 때 파일 선택)' : ''}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="recorder-library__block">
          <h2>단계</h2>
          <StepList steps={script.steps} blanks={script.blanks} />
        </div>
      </section>
      <LandingFooter />
    </div>
  );
}
