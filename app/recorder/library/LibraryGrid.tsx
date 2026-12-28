'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { LibrarySummary } from '@/lib/recorder-library/store';
import { effectLabels } from './labels';

export default function LibraryGrid({ scripts }: { scripts: LibrarySummary[] }) {
  const [query, setQuery] = useState('');
  const shown = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return scripts.filter((script) => {
      const text = [script.title, script.description, script.authorName, ...script.sites].join(' ').toLowerCase();
      return words.every((word) => text.includes(word));
    });
  }, [scripts, query]);

  if (scripts.length === 0) {
    return <p className="recorder-library__empty">아직 공유된 스크립트가 없습니다.</p>;
  }

  return (
    <>
      <input
        type="search"
        className="form-input recorder-library__search"
        placeholder="이름이나 사이트로 찾기"
        aria-label="스크립트 찾기"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {shown.length === 0 ? <p className="recorder-library__empty">찾는 스크립트가 없습니다.</p> : null}
      <ul className="recorder-library__grid">
        {shown.map((script) => (
          <li key={script.slug}>
            <Link href={`/recorder/library/${script.slug}`} className="glass-card recorder-library__card">
              <span className="recorder-library__source">
                {script.official ? <strong>EGDesk 공식</strong> : script.authorName}
              </span>
              <h2>{script.title}</h2>
              <p>{script.description}</p>
              <span className="recorder-library__facts">
                {script.sites.slice(0, 3).join(', ')}
                {script.sites.length > 3 ? ` 외 ${script.sites.length - 3}곳` : ''}
                {effectLabels(script.effects).map((effect) => (
                  <span key={effect.text} className={effect.final ? 'is-final' : undefined}>
                    {' · '}
                    {effect.text}
                  </span>
                ))}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
