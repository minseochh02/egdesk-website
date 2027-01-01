'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { LibrarySummary } from '@/lib/recorder-library/store';
import { effectsKind, type LibraryKind } from '@/lib/recorder-library/library-script';
import { effectLabels, KIND_LABELS, kindLabel } from './labels';

const placesOf = (script: LibrarySummary): string[] => script.effects.desktop?.apps ?? script.sites;

export default function LibraryGrid({ scripts }: { scripts: LibrarySummary[] }) {
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<LibraryKind | 'all'>('all');
  const shown = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return scripts.filter((script) => {
      const text = [script.title, script.description, script.authorName, ...placesOf(script)].join(' ').toLowerCase();
      return (kind === 'all' || effectsKind(script.effects) === kind) && words.every((word) => text.includes(word));
    });
  }, [scripts, query, kind]);

  if (scripts.length === 0) {
    return <p className="recorder-library__empty">아직 공유된 스크립트가 없습니다.</p>;
  }

  return (
    <>
      <input
        type="search"
        className="form-input recorder-library__search"
        placeholder="이름, 사이트, 프로그램으로 찾기"
        aria-label="스크립트 찾기"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <div className="recorder-library__kinds" role="group" aria-label="스크립트 종류">
        {(['all', 'browser', 'desktop'] as const).map((id) => (
          <button key={id} type="button" aria-pressed={kind === id} onClick={() => setKind(id)}>
            {id === 'all' ? '전체' : KIND_LABELS[id]}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <p className="recorder-library__empty">
          {query.trim() || kind === 'all'
            ? '찾는 스크립트가 없습니다.'
            : `아직 공유된 ${KIND_LABELS[kind]} 스크립트가 없습니다.`}
        </p>
      ) : null}
      <ul className="recorder-library__grid">
        {shown.map((script) => (
          <li key={script.slug}>
            <div className="glass-card recorder-library__card">
              <Link href={`/recorder/library/${script.slug}`} className="recorder-library__card-link">
                <span className="recorder-library__source">
                  {script.official ? <strong>EGDesk 공식</strong> : script.authorName}
                  <span className="recorder-library__kind">{kindLabel(script.effects)}</span>
                </span>
                <h2>{script.title}</h2>
                <p>{script.description}</p>
                <span className="recorder-library__facts">
                  {placesOf(script).slice(0, 3).join(', ')}
                  {placesOf(script).length > 3 ? ` 외 ${placesOf(script).length - 3}개` : ''}
                  {effectLabels(script.effects).map((effect) => (
                    <span key={effect.text} className={effect.final ? 'is-final' : undefined}>
                      {' · '}
                      {effect.text}
                    </span>
                  ))}
                </span>
              </Link>
              <a
                href={`/api/recorder-library/${script.slug}/file`}
                className="btn-secondary btn-download recorder-library__download"
                download={`${script.slug}.json`}
              >
                스크립트 파일 받기
              </a>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
