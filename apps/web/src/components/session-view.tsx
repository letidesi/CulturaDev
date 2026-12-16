'use client';

import type { SessionUser } from '@culturadev/contracts';
import { localeSchema, sessionUserResponseSchema } from '@culturadev/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Empty, Skeleton } from 'antd';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ApiError } from '../lib/api-client';
import { languageNames, localeOrDefault } from '../lib/i18n';
import { useSession } from '../lib/session';
import { ImportsPanel } from './imports-panel';
import { sessionKey, useApp } from './providers';

export function SessionView({ callback = false }: { callback?: boolean }) {
  const session = useSession();
  const router = useRouter();
  const { text, adoptAccountLocale } = useApp();

  useEffect(() => {
    if (session.data) adoptAccountLocale(session.data.locale);
    if (callback && session.data) router.replace('/workspace');
  }, [adoptAccountLocale, callback, router, session.data]);

  const title = callback ? text.callbackTitle : text.workspaceTitle;
  if (session.isPending || (callback && session.data)) {
    return (
      <section
        className="status-panel"
        aria-labelledby="status-title"
        aria-busy="true"
      >
        <h1 id="status-title">{title}</h1>
        <p role="status">{text.loading}</p>
        <div aria-hidden="true">
          <Skeleton title={false} paragraph={{ rows: 2 }} active />
        </div>
      </section>
    );
  }

  if (session.isError) {
    return (
      <section className="status-panel">
        <h1>{title}</h1>
        <Alert
          title={text.sessionError}
          description={text.sessionErrorDetail}
          type="error"
          showIcon
        />
        <Button type="primary" onClick={() => void session.refetch()}>
          {text.retry}
        </Button>
      </section>
    );
  }

  if (!session.data) {
    return (
      <section className="status-panel">
        <h1>{text.sessionMissing}</h1>
        <p>{text.sessionMissingDetail}</p>
        <Link href="/" className="action-link">
          {text.signIn}
        </Link>
      </section>
    );
  }

  return <Workspace key={session.data.id} user={session.data} />;
}

function Workspace({ user }: { user: SessionUser }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { api, locale, resetSession, setLocale, text } = useApp();
  const [draft, setDraft] = useState(user.locale ?? locale);

  const updateLocale = useMutation({
    mutationFn: (value: NonNullable<SessionUser['locale']>) =>
      api.request('/api/auth/me/locale', sessionUserResponseSchema, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ locale: value }),
      }),
    onSuccess: async ({ data }) => {
      if (data.locale) setLocale(data.locale);
      queryClient.setQueryData(sessionKey, data);
      await queryClient.invalidateQueries({ queryKey: sessionKey });
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 401)
        return resetSession();
    },
  });

  const logout = useMutation({
    mutationFn: api.logout,
    onSuccess: async () => {
      await resetSession(true);
      router.replace('/');
    },
  });

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!updateLocale.isPending && !logout.isPending)
      updateLocale.mutate(draft);
  }

  return (
    <div className="workspace">
      <header className="workspace-header">
        <div>
          <h1>{text.workspaceTitle}</h1>
          <p>{text.workspaceDescription}</p>
        </div>
        <Button
          danger
          loading={logout.isPending}
          disabled={updateLocale.isPending}
          onClick={() => logout.mutate()}
        >
          {text.signOut}
        </Button>
      </header>
      {logout.isError && (
        <Alert title={text.signOutError} type="error" showIcon />
      )}

      {user.role === 'admin' ? (
        <ImportsPanel />
      ) : (
        <section
          className="panel indicators-panel"
          aria-labelledby="indicators-title"
        >
          <h2 id="indicators-title">{text.indicators}</h2>
          <Empty description={text.empty} />
        </section>
      )}

      <div className="account-grid">
        <section className="panel" aria-labelledby="account-title">
          <h2 id="account-title">{text.account}</h2>
          <dl className="account-details">
            <div>
              <dt>{text.role}</dt>
              <dd>{text[user.role]}</dd>
            </div>
            <div>
              <dt>{text.identifier}</dt>
              <dd>
                <code>{user.id}</code>
              </dd>
            </div>
          </dl>
        </section>
        <section className="panel" aria-labelledby="preferences-title">
          <h2 id="preferences-title">{text.preferences}</h2>
          <form onSubmit={save} className="preferences-form">
            <label htmlFor="account-language">{text.savedLanguage}</label>
            <div className="preferences-actions">
              <select
                id="account-language"
                className="language-select"
                value={draft}
                disabled={updateLocale.isPending || logout.isPending}
                onChange={(event) => {
                  updateLocale.reset();
                  setDraft(localeOrDefault(event.target.value));
                }}
              >
                {localeSchema.options.map((option) => (
                  <option key={option} value={option} lang={option}>
                    {languageNames[option]}
                  </option>
                ))}
              </select>
              <Button
                type="primary"
                htmlType="submit"
                loading={updateLocale.isPending}
                disabled={logout.isPending}
              >
                {text.save}
              </Button>
            </div>
            {updateLocale.isSuccess && (
              <p className="success-feedback" role="status">
                {text.saveSuccess}
              </p>
            )}
            {updateLocale.isError && (
              <Alert title={text.saveError} type="error" showIcon />
            )}
          </form>
        </section>
      </div>
    </div>
  );
}
