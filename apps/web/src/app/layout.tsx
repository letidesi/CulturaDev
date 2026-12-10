import { AntdRegistry } from '@ant-design/nextjs-registry';
import { localeSchema } from '@culturadev/contracts';
import { colors, radii, spacing, typography } from '@culturadev/ui-tokens';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import type { CSSProperties, ReactNode } from 'react';
import { AppProviders } from '../components/providers';
import { Shell } from '../components/shell';
import { localeCookie } from '../lib/i18n';
import './globals.css';

export const metadata: Metadata = {
  title: 'CulturaDev',
  description:
    'Indicadores da pesquisa sobre cultura de trabalho na tecnologia.',
};

const themeVariables = {
  '--canvas': colors.canvas,
  '--surface': colors.surface,
  '--text': colors.text,
  '--text-secondary': colors.textSecondary,
  '--border': colors.border,
  '--border-subtle': colors.borderSubtle,
  '--brand': colors.brand,
  '--brand-active': colors.brandActive,
  '--on-brand': colors.onBrand,
  '--focus': colors.focus,
  '--success': colors.success,
  '--font-family': typography.family,
  '--radius-sm': radii.small + 'px',
  '--radius': radii.base + 'px',
  '--radius-lg': radii.large + 'px',
  '--space-sm': spacing.sm + 'px',
  '--space-lg': spacing.lg + 'px',
  '--space-xl': spacing.xl + 'px',
  '--space-xxl': spacing.xxl + 'px',
} as CSSProperties;

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const cookieStore = await cookies();
  const locale = localeSchema.safeParse(
    cookieStore.get(localeCookie)?.value,
  ).data;

  return (
    <html lang={locale ?? 'pt-BR'}>
      <body style={themeVariables}>
        <AntdRegistry>
          <AppProviders initialLocale={locale}>
            <Shell>{children}</Shell>
          </AppProviders>
        </AntdRegistry>
      </body>
    </html>
  );
}
