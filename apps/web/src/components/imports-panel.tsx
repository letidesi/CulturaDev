'use client';

import {
  createImportSchema,
  createQueryKeys,
  entityIdSchema,
  importBatchResponseSchema,
  importColumnsResponseSchema,
  importListQuerySchema,
  importListResponseSchema,
  indicatorsResponseSchema,
  renameImportSchema,
  shareImportSchema,
} from '@culturadev/contracts';
import type { ImportBatch } from '@culturadev/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Empty, Input, Popconfirm, Skeleton } from 'antd';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { z } from 'zod';
import { ApiError } from '../lib/api-client';
import { demoCsv, demoQuestionnaire } from '../lib/demo-import';
import { importText } from '../lib/import-text';
import { reportText } from '../lib/report-text';
import { matchResearchQuestionnaire } from '../lib/research-questionnaire';
import { ImportQuestions } from './import-questions';
import { ImportIndicators } from './import-indicators';
import { useApp } from './providers';

const keys = createQueryKeys('imports');
const removed = z.object({ data: z.object({ id: entityIdSchema }) });
const lines = (value: string) =>
  value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

export function ImportsPanel() {
  const { api, locale, resetSession } = useApp();
  const text = importText[locale];
  const router = useRouter();
  const params = useSearchParams();
  const cache = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [upload, setUpload] = useState<{ file: string; columns: string[] }>();
  const [manual, setManual] = useState(false);
  const preset =
    upload && !manual ? matchResearchQuestionnaire(upload.columns) : undefined;
  const [fileError, setFileError] = useState('');
  const [reading, setReading] = useState(false);
  const [draft, setDraft] = useState<{ id: string; name: string }>();
  const parsed = importListQuerySchema.safeParse({
    search: params.get('q') ?? '',
    page: params.get('page') ?? '1',
    pageSize: 10,
  });
  const filter = parsed.success
    ? parsed.data
    : { page: 1, pageSize: 10, search: '' };
  const selected = entityIdSchema.safeParse(params.get('batch')).data;

  function updateUrl(changes: Record<string, string>) {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    router.replace(next.size ? '/workspace?' + next : '/workspace', {
      scroll: false,
    });
  }

  const batches = useQuery({
    queryKey: keys.list(filter, locale, { search: filter.search }),
    queryFn: ({ signal }) => {
      const query = new URLSearchParams({
        page: String(filter.page),
        pageSize: String(filter.pageSize),
        search: filter.search,
      });
      return api.request(`/api/imports?${query}`, importListResponseSchema, {
        signal,
      });
    },
    retry: false,
  });
  const detail = useQuery({
    enabled: !!selected,
    queryKey: [...keys.detail(selected ?? '', locale), 'indicators'],
    queryFn: async ({ signal }) => {
      const [batch, indicators] = await Promise.all([
        api.request(`/api/imports/${selected}`, importBatchResponseSchema, {
          signal,
        }),
        api.request(
          `/api/imports/${selected}/indicators`,
          indicatorsResponseSchema,
          { signal },
        ),
      ]);
      return { batch: batch.data, items: indicators.data };
    },
    retry: false,
  });

  function needsLogin(error: Error) {
    if (error instanceof ApiError && error.status === 401)
      return resetSession();
  }

  const create = useMutation({
    mutationFn: async (draft: unknown) => {
      const input = createImportSchema.parse(draft);
      return api.request('/api/imports', importBatchResponseSchema, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
    },
    async onSuccess({ data }) {
      setName('');
      setUpload(undefined);
      if (fileInput.current) fileInput.current.value = '';
      updateUrl({ q: '', page: '', batch: data.id });
      await cache.invalidateQueries({ queryKey: keys.lists() });
    },
    onError: needsLogin,
  });
  const rename = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      api.request(`/api/imports/${id}`, importBatchResponseSchema, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(renameImportSchema.parse({ name })),
      }),
    async onSuccess({ data }) {
      setDraft(undefined);
      updateUrl({ page: '' });
      await Promise.all([
        cache.invalidateQueries({ queryKey: keys.lists() }),
        cache.invalidateQueries({ queryKey: keys.detailById(data.id) }),
      ]);
    },
    onError: needsLogin,
  });
  const visibility = useMutation({
    mutationFn: ({
      id,
      sharedWithMembers,
    }: Pick<ImportBatch, 'id' | 'sharedWithMembers'>) =>
      api.request(`/api/imports/${id}/visibility`, importBatchResponseSchema, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(shareImportSchema.parse({ sharedWithMembers })),
      }),
    async onSuccess({ data }) {
      await Promise.all([
        cache.invalidateQueries({ queryKey: keys.lists() }),
        cache.invalidateQueries({ queryKey: keys.detailById(data.id) }),
      ]);
    },
    onError: needsLogin,
  });
  const remove = useMutation({
    mutationFn: (id: string) =>
      api.request(`/api/imports/${id}`, removed, { method: 'DELETE' }),
    async onSuccess({ data }) {
      cache.removeQueries({ queryKey: keys.detailById(data.id) });
      updateUrl({ page: '', ...(selected === data.id ? { batch: '' } : {}) });
      await cache.invalidateQueries({ queryKey: keys.lists() });
    },
    onError: needsLogin,
  });

  async function readFile(file: File | undefined) {
    setFileError('');
    setUpload(undefined);
    setManual(false);
    create.reset();
    if (!file) {
      setName('');
      return;
    }
    setReading(true);
    try {
      if (file.size > 60_000) {
        setFileError(text.fileSize);
        return;
      }
      const bytes = new Uint8Array(await file.arrayBuffer());
      const encoded = btoa(
        Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''),
      );
      const { data: columns } = await api.request(
        '/api/imports/columns',
        importColumnsResponseSchema,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ file: encoded }),
        },
      );
      if (columns.length < 2) {
        setFileError(text.fileError);
        return;
      }
      setName(
        file.name
          .replace(/\.csv$/i, '')
          .trim()
          .slice(0, 100) || text.defaultName,
      );
      setUpload({ file: encoded, columns });
    } catch (error) {
      setFileError(text.fileError);
      if (error instanceof Error) void needsLogin(error);
    } finally {
      setReading(false);
    }
  }

  function submitImport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!upload) return;
    if (preset) {
      create.mutate({ name, file: upload.file, questionnaire: preset });
      return;
    }
    const fields = new FormData(event.currentTarget);
    const read = (key: string) => String(fields.get(key) ?? '');
    const questions = [...fields.keys()]
      .filter((key) => key.startsWith('column-'))
      .map((field) => {
        const id = field.slice('column-'.length);
        const column = read(field);
        return {
          key: `question_${id}`,
          column,
          dimension: read(`dimension-${id}`).trim() || column,
          kind: read(`kind-${id}`),
          options: lines(read(`answers-${id}`)),
        };
      });
    create.mutate({
      name,
      file: upload.file,
      questionnaire: {
        eligibility: {
          column: read('eligibility'),
          yes: lines(read('eligible')),
          no: read('ineligible'),
        },
        questions,
      },
    });
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    updateUrl({
      q: String(new FormData(event.currentTarget).get('q') ?? '').trim(),
      page: '',
    });
  }

  const error = create.error;
  const fieldErrors =
    error instanceof ApiError ? error.problem?.errors : undefined;
  const busy =
    create.isPending ||
    rename.isPending ||
    remove.isPending ||
    visibility.isPending;
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });

  return (
    <>
      <section className="panel imports-flow" aria-labelledby="imports-heading">
        <h2 id="imports-heading">{text.imports}</h2>
        <form className="imports-flow" onSubmit={submitImport}>
          <label className="imports-field">
            {text.file}
            <input
              ref={fileInput}
              type="file"
              accept=".csv,text/csv"
              disabled={reading || busy}
              aria-describedby="import-file-help"
              onChange={(event) => void readFile(event.target.files?.[0])}
            />
          </label>
          <p className="import-help" id="import-file-help">
            {text.help}
          </p>
          {reading && <p role="status">{text.reading}</p>}
          {fileError && <Alert type="error" title={fileError} />}
          {upload && (
            <>
              <label className="imports-field">
                {text.name}
                <Input
                  required
                  maxLength={100}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  aria-describedby="import-name-help"
                />
              </label>
              <p className="import-help" id="import-name-help">
                {text.nameHelp}
              </p>
              {preset ? (
                <Alert
                  type="info"
                  title={text.researchRecognized(preset.questions.length)}
                  description={text.researchScope}
                  action={
                    <Button onClick={() => setManual(true)}>
                      {text.configureManually}
                    </Button>
                  }
                />
              ) : (
                <ImportQuestions columns={upload.columns} text={text} />
              )}
            </>
          )}
          <div className="preferences-actions">
            {upload && (
              <Button
                type="primary"
                htmlType="submit"
                loading={create.isPending}
                disabled={busy || reading}
              >
                {text.upload}
              </Button>
            )}
            <Button
              disabled={busy || reading}
              onClick={() => {
                setFileError('');
                create.mutate({
                  name: text.demoName,
                  csv: demoCsv,
                  questionnaire: demoQuestionnaire,
                });
              }}
            >
              {text.demo}
            </Button>
          </div>
          {create.isSuccess && <p role="status">{text.imported}</p>}
          {error && (
            <Alert
              type="error"
              title={
                error instanceof ApiError && error.status === 409
                  ? text.duplicate
                  : error instanceof z.ZodError
                    ? text.uploadError
                    : text.saveError
              }
              description={
                fieldErrors?.length ? (
                  <ul>
                    {fieldErrors.map(({ path, code, message }, index) => (
                      <li key={path + code + index}>
                        {path} · {message}
                      </li>
                    ))}
                  </ul>
                ) : undefined
              }
            />
          )}
        </form>

        <form
          className="import-search"
          role="search"
          key={filter.search}
          onSubmit={search}
        >
          <label className="imports-field">
            {text.filter}
            <Input
              type="search"
              name="q"
              defaultValue={filter.search}
              maxLength={100}
            />
          </label>
          <Button htmlType="submit">{text.search}</Button>
        </form>

        {batches.isPending ? (
          <Skeleton active />
        ) : batches.isError ? (
          <Alert
            type="error"
            title={text.error}
            action={
              <Button onClick={() => void batches.refetch()}>
                {text.retry}
              </Button>
            }
          />
        ) : batches.data.data.length ? (
          <div className="imports-table">
            <table>
              <thead>
                <tr>
                  <th scope="col">{text.name}</th>
                  <th scope="col">{text.rows}</th>
                  <th scope="col">{text.visibility}</th>
                  <th scope="col">{text.actions}</th>
                </tr>
              </thead>
              <tbody>
                {batches.data.data.map((batch: ImportBatch) => (
                  <tr key={batch.id}>
                    <td>{batch.name}</td>
                    <td>{number.format(batch.totalRows)}</td>
                    <td>
                      {batch.sharedWithMembers ? text.shared : text.restricted}
                    </td>
                    <td>
                      <div className="preferences-actions">
                        <Button
                          aria-pressed={selected === batch.id}
                          onClick={() => updateUrl({ batch: batch.id })}
                        >
                          {text.view}
                        </Button>
                        <Popconfirm
                          title={
                            batch.sharedWithMembers
                              ? text.restrictConfirm
                              : text.shareConfirm
                          }
                          okText={
                            batch.sharedWithMembers ? text.restrict : text.share
                          }
                          cancelText={text.cancel}
                          onConfirm={() =>
                            visibility.mutate({
                              id: batch.id,
                              sharedWithMembers: !batch.sharedWithMembers,
                            })
                          }
                        >
                          <Button disabled={busy}>
                            {batch.sharedWithMembers
                              ? text.restrict
                              : text.share}
                          </Button>
                        </Popconfirm>
                        <Button
                          disabled={busy}
                          onClick={() =>
                            setDraft({ id: batch.id, name: batch.name })
                          }
                        >
                          {text.rename}
                        </Button>
                        <Popconfirm
                          title={text.confirm}
                          okText={text.remove}
                          cancelText={text.cancel}
                          onConfirm={() =>
                            remove.mutateAsync(batch.id).catch(() => undefined)
                          }
                        >
                          <Button danger disabled={busy}>
                            {text.remove}
                          </Button>
                        </Popconfirm>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            description={filter.search ? text.noResults : text.noBatches}
          />
        )}

        {batches.data && (
          <div className="preferences-actions">
            <Button
              disabled={filter.page === 1}
              onClick={() => updateUrl({ page: String(filter.page - 1) })}
            >
              {text.previous}
            </Button>
            <span>
              {text.page} {number.format(filter.page)}
            </span>
            <Button
              disabled={
                filter.page * filter.pageSize >= batches.data.pagination.total
              }
              onClick={() => updateUrl({ page: String(filter.page + 1) })}
            >
              {text.next}
            </Button>
          </div>
        )}

        {draft && (
          <form
            className="preferences-actions"
            onSubmit={(event) => {
              event.preventDefault();
              rename.mutate(draft);
            }}
          >
            <label className="imports-field">
              {text.newName}
              <input
                required
                maxLength={100}
                value={draft.name}
                onChange={(event) =>
                  setDraft({ ...draft, name: event.target.value })
                }
              />
            </label>
            <Button
              htmlType="submit"
              loading={rename.isPending}
              disabled={create.isPending || remove.isPending}
            >
              {text.save}
            </Button>
            <Button
              onClick={() => {
                setDraft(undefined);
                rename.reset();
              }}
            >
              {text.cancel}
            </Button>
          </form>
        )}
        {(rename.isError || remove.isError || visibility.isError) && (
          <Alert type="error" title={text.error} />
        )}
      </section>

      <section
        className="panel imports-flow"
        aria-labelledby="indicators-title"
      >
        <h2 id="indicators-title">{text.indicators}</h2>
        {!selected ? (
          <Empty description={text.selectBatch} />
        ) : detail.isPending ? (
          <Skeleton active />
        ) : detail.isError ? (
          <Alert
            type="error"
            title={text.error}
            action={
              <Button onClick={() => void detail.refetch()}>
                {text.retry}
              </Button>
            }
          />
        ) : (
          <>
            <Link
              className="report-link"
              href={`/workspace/report?batch=${detail.data.batch.id}`}
            >
              {reportText[locale].open}
            </Link>
            <ImportIndicators
              key={detail.data.batch.id}
              batch={detail.data.batch}
              items={detail.data.items}
              locale={locale}
            />
          </>
        )}
      </section>
    </>
  );
}
