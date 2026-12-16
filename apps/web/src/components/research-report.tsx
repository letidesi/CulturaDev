'use client';

import {
  createQueryKeys,
  entityIdSchema,
  researchReportResponseSchema,
} from '@culturadev/contracts';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Skeleton } from 'antd';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ApiError } from '../lib/api-client';
import { importText } from '../lib/import-text';
import { reportText } from '../lib/report-text';
import { useSession } from '../lib/session';
import { ImportIndicators } from './import-indicators';
import { useApp } from './providers';

const keys = createQueryKeys('imports');

export function ResearchReport() {
  const { api, locale, text } = useApp();
  const copy = reportText[locale];
  const session = useSession();
  const id = entityIdSchema.safeParse(useSearchParams().get('batch')).data;
  const report = useQuery({
    enabled: !!id && session.data?.role === 'admin',
    queryKey: [...keys.detail(id ?? '', locale), 'report'],
    queryFn: ({ signal }) =>
      api.request(`/api/imports/${id}/report`, researchReportResponseSchema, {
        signal,
      }),
    retry: false,
  });
  const back = id ? `/workspace?batch=${id}` : '/workspace';
  const unavailable =
    report.error instanceof ApiError && report.error.status === 404;

  const navigation = <Link href={back}>{copy.back}</Link>;
  if (
    session.isPending ||
    session.isError ||
    session.data?.role !== 'admin' ||
    !id ||
    report.isPending ||
    report.isError
  ) {
    return (
      <section className="panel imports-flow" aria-labelledby="report-title">
        {navigation}
        <h1 id="report-title">{copy.title}</h1>
        {session.isPending ? (
          <Skeleton active />
        ) : session.isError ? (
          <Alert
            type="error"
            title={text.sessionError}
            action={
              <Button onClick={() => void session.refetch()}>
                {text.retry}
              </Button>
            }
          />
        ) : session.data?.role !== 'admin' ? (
          <Alert type="info" title={copy.restricted} />
        ) : !id ? (
          <Alert type="info" title={copy.missing} />
        ) : report.isPending ? (
          <Skeleton active />
        ) : (
          <Alert
            type={unavailable ? 'info' : 'error'}
            title={unavailable ? copy.notFound : text.sessionError}
            action={
              !unavailable && (
                <Button onClick={() => void report.refetch()}>
                  {text.retry}
                </Button>
              )
            }
          />
        )}
      </section>
    );
  }

  const { batch, eligibility, items } = report.data.data;
  const joined = new Intl.ListFormat(locale).format([eligibility.yes].flat());
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(
    new Date(batch.createdAt),
  );
  return (
    <article className="panel research-report" aria-labelledby="report-title">
      <nav className="report-actions">
        {navigation}
        <Button type="primary" onClick={() => window.print()}>
          {copy.print}
        </Button>
      </nav>
      <header>
        <h1 id="report-title">{copy.title}</h1>
        <p className="report-research-name">{batch.name}</p>
        <p>
          {copy.imported} <time dateTime={batch.createdAt}>{date}</time>
        </p>
      </header>
      <section className="report-method" aria-labelledby="method-title">
        <h2 id="method-title">{copy.method}</h2>
        <dl>
          <div>
            <dt>{copy.eligibility}</dt>
            <dd>{eligibility.column}</dd>
          </div>
          <div>
            <dt>{copy.included}</dt>
            <dd>{joined}</dd>
          </div>
          <div>
            <dt>{copy.excluded}</dt>
            <dd>{eligibility.no}</dd>
          </div>
        </dl>
        <p>{copy.calculation}</p>
        <p>{copy.groups}</p>
        <p>{importText[locale].privacyRule}</p>
      </section>
      <section className="imports-flow" aria-labelledby="report-results">
        <h2 id="report-results">{copy.results}</h2>
        <ImportIndicators batch={batch} items={items} locale={locale} report />
      </section>
    </article>
  );
}
