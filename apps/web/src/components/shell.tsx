'use client';

import { localeSchema } from '@culturadev/contracts';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { languageNames, localeOrDefault } from '../lib/i18n';
import { useApp } from './providers';

export function Shell({ children }: { children: ReactNode }) {
  const { text, locale, setLocale } = useApp();

  return (
    <>
      <a className="skip-link" href="#main">
        {text.skip}
      </a>
      <header className="site-header">
        <div className="site-header-inner">
          <Link href="/" className="brand">
            <span className="brand-mark" aria-hidden="true">
              C
            </span>
            <span>CulturaDev</span>
          </Link>
          <label className="language-control">
            <span className="visually-hidden">{text.language}</span>
            <select
              className="language-select"
              value={locale}
              onChange={(event) =>
                setLocale(localeOrDefault(event.target.value))
              }
            >
              {localeSchema.options.map((option) => (
                <option key={option} value={option} lang={option}>
                  {languageNames[option]}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>
      <main id="main" className="site-main" tabIndex={-1}>
        {children}
      </main>
    </>
  );
}
