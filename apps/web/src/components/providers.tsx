'use client';

import { culturadevTheme } from '@culturadev/ui-tokens';
import type { Locale } from '@culturadev/contracts';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ConfigProvider } from 'antd';
import enUS from 'antd/locale/en_US';
import esES from 'antd/locale/es_ES';
import ptBR from 'antd/locale/pt_BR';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { createApiClient } from '../lib/api-client';
import { localeCookie, messages } from '../lib/i18n';
import { withBrowserSessionLock } from '../lib/session-lock';

export const sessionKey = ['auth', 'session'] as const;
const logoutEvent = 'culturadev:logout';
const componentLocales = { 'pt-BR': ptBR, en: enUS, es: esES };

type AppContextValue = {
  locale: Locale;
  setLocale: (value: Locale) => void;
  adoptAccountLocale: (value: Locale | null) => void;
  text: ReturnType<typeof messages>;
  api: ReturnType<typeof createApiClient>;
  resetSession: (notifyTabs?: boolean) => Promise<void>;
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProviders({
  children,
  initialLocale,
}: {
  children: ReactNode;
  initialLocale: Locale | undefined;
}) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale ?? 'pt-BR');
  const localeRef = useRef(locale);
  const hasLocalChoice = useRef(initialLocale !== undefined);
  const [queryClient] = useState(() => new QueryClient());
  const [api] = useState(() =>
    createApiClient({
      locale: () => localeRef.current,
      withSessionLock: withBrowserSessionLock,
    }),
  );

  const applyLocale = useCallback((value: Locale) => {
    localeRef.current = value;
    setLocaleState(value);
    document.documentElement.lang = value;
  }, []);

  const setLocale = useCallback(
    (value: Locale) => {
      hasLocalChoice.current = true;
      applyLocale(value);
      const secure = window.location.protocol === 'https:' ? '; Secure' : '';
      document.cookie =
        localeCookie +
        '=' +
        value +
        '; Path=/; Max-Age=31536000; SameSite=Lax' +
        secure;
    },
    [applyLocale],
  );

  const adoptAccountLocale = useCallback(
    (value: Locale | null) => {
      if (value && !hasLocalChoice.current) applyLocale(value);
    },
    [applyLocale],
  );

  const resetSession = useCallback(
    async (notifyTabs = false) => {
      api.clearSession();
      await queryClient.cancelQueries();
      queryClient.removeQueries({
        predicate: ({ queryKey }) =>
          queryKey.length !== sessionKey.length ||
          queryKey.some((value, index) => value !== sessionKey[index]),
      });
      queryClient.setQueryData(sessionKey, null);
      if (notifyTabs) {
        try {
          window.localStorage.setItem(logoutEvent, crypto.randomUUID());
        } catch {
          // The server has revoked the session even when storage is unavailable.
        }
      }
    },
    [api, queryClient],
  );

  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key === logoutEvent && event.newValue) void resetSession();
    }
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [resetSession]);

  return (
    <QueryClientProvider client={queryClient}>
      <ConfigProvider locale={componentLocales[locale]} theme={culturadevTheme}>
        <AppContext
          value={{
            locale,
            setLocale,
            adoptAccountLocale,
            text: messages(locale),
            api,
            resetSession,
          }}
        >
          {children}
        </AppContext>
      </ConfigProvider>
    </QueryClientProvider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error('AppProviders is required.');
  return context;
}
