'use client';

import {
  createQueryKeys,
  entityIdSchema,
  sharedResearchDetailSchema,
  sharedResearchListSchema,
} from '@culturadev/contracts';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Empty, Skeleton } from 'antd';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { ApiError } from '../lib/api-client';
import { importText } from '../lib/import-text';
import { ImportIndicators } from './import-indicators';
import { useApp } from './providers';

const keys = createQueryKeys('research');
const pageSize = 10;

export function MemberResearch() {
  const { api, locale } = useApp();
  const text = importText[locale];
  const params = useSearchParams();
  const rawSelection = params.get('research');
  const selected = entityIdSchema.safeParse(rawSelection).data;
  const [page, setPage] = useState(1);
  const filters = { page, pageSize };
  const list = useQuery({
    queryKey: keys.list(filters, locale),
    queryFn: ({ signal }) =>
      api.request(
        `/api/research?page=${page}&pageSize=${pageSize}`,
        sharedResearchListSchema,
        { signal },
      ),
    retry: false,
    enabled: !selected,
    staleTime: 0,
    refetchInterval: 30_000,
  });
  const detail = useQuery({
    queryKey: keys.detail(selected ?? '', locale),
    queryFn: ({ signal }) =>
      api.request(`/api/research/${selected}`, sharedResearchDetailSchema, {
        signal,
      }),
    enabled: !!selected,
    retry: false,
    staleTime: 0,
    refetchInterval: 30_000,
  });
  const unavailable =
    detail.error instanceof ApiError && detail.error.status === 404;

  return (
    <section className="panel imports-flow" aria-labelledby="indicators-title">
      <h2 id="indicators-title">{text.indicators}</h2>
      {selected ? (
        <>
          <Link href="/workspace">{text.backToResearch}</Link>
          {detail.isPending ? (
            <Skeleton active />
          ) : detail.isError ? (
            <Alert
              type={unavailable ? 'info' : 'error'}
              title={unavailable ? text.unavailableResearch : text.error}
              action={
                !unavailable && (
                  <Button onClick={() => void detail.refetch()}>
                    {text.retry}
                  </Button>
                )
              }
            />
          ) : detail.data.data.items.length ? (
            <ImportIndicators
              key={selected}
              batch={detail.data.data}
              items={detail.data.data.items}
              locale={locale}
            />
          ) : (
            <div className="indicator-overview">
              <h3>{detail.data.data.name}</h3>
              <Empty description={text.noAvailableIndicators} />
            </div>
          )}
        </>
      ) : (
        <>
          {rawSelection && (
            <Alert type="info" title={text.unavailableResearch} />
          )}
          {list.isPending ? (
            <Skeleton active />
          ) : list.isError ? (
            <Alert
              type="error"
              title={text.error}
              action={
                <Button onClick={() => void list.refetch()}>
                  {text.retry}
                </Button>
              }
            />
          ) : (
            <>
              {list.data.data.length ? (
                <ul className="member-research-grid" role="list">
                  {list.data.data.map((research) => (
                    <li key={research.id}>
                      <Link
                        className="member-research-card"
                        href={`/workspace?research=${research.id}`}
                        aria-labelledby={`research-title-${research.id}`}
                        aria-describedby={`research-action-${research.id}`}
                      >
                        <span
                          className="member-research-title"
                          id={`research-title-${research.id}`}
                        >
                          {research.name}
                        </span>
                        <span
                          className="member-research-action"
                          id={`research-action-${research.id}`}
                        >
                          {text.view} <span aria-hidden="true">→</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty description={text.noSharedResearch} />
              )}
              {(page > 1 || list.data.pagination.total > pageSize) && (
                <div className="preferences-actions">
                  <Button
                    disabled={page === 1}
                    onClick={() => setPage(page - 1)}
                  >
                    {text.previous}
                  </Button>
                  <Button
                    disabled={page * pageSize >= list.data.pagination.total}
                    onClick={() => setPage(page + 1)}
                  >
                    {text.next}
                  </Button>
                </div>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
