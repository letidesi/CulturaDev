import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function enterWorkspace(page: Page) {
  await page.goto('/');
  await page.getByRole('link', { name: 'Entrar com minha conta' }).click();
  await expect(page).toHaveURL('/workspace');
  await expect(
    page.getByRole('heading', { name: 'Área de trabalho' }),
  ).toBeVisible();
}

test('offers a retry when the session API is temporarily unavailable', async ({
  page,
}) => {
  await page.route(
    '**/api/auth/refresh?*',
    (route) => route.fulfill({ status: 502 }),
    { times: 1 },
  );
  await page.goto('/workspace');
  await expect(page.getByRole('main').getByRole('alert')).toContainText(
    'Não conseguimos verificar a sessão',
  );
  await page.getByRole('button', { name: 'Tentar novamente' }).click();
  await expect(
    page.getByRole('heading', { name: 'Sua sessão não está disponível' }),
  ).toBeVisible();
});

test('completes login, refreshes an expired access token and persists locale', async ({
  page,
  request,
  context,
}) => {
  await enterWorkspace(page);
  await expect(
    page.getByRole('heading', { name: 'Indicadores da pesquisa' }),
  ).toBeVisible();
  await expect(
    page.getByText(
      'Os indicadores estarão disponíveis após a importação das respostas.',
    ),
  ).toBeVisible();

  const refreshCookie = (await context.cookies()).find(
    ({ name }) => name === 'fixture_refresh',
  );
  expect(refreshCookie).toMatchObject({
    httpOnly: true,
    sameSite: 'Lax',
    path: '/api/auth',
  });
  await request.post('http://127.0.0.1:4311/__test/expire');
  await page.getByLabel('Idioma da conta').selectOption('es');
  await page.getByRole('button', { name: 'Salvar idioma' }).click();
  await expect(page.getByRole('status')).toHaveText('Idioma actualizado.');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await context.clearCookies({ name: 'culturadev_locale' });
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Espacio de trabajo' }),
  ).toBeVisible();
  await expect(page.getByLabel('Idioma de la cuenta')).toHaveValue('es');
});

test('coordinates refresh and logout across tabs', async ({
  page,
  context,
}) => {
  await enterWorkspace(page);
  const first = await context.newPage();
  const second = await context.newPage();
  await Promise.all([first.goto('/workspace'), second.goto('/workspace')]);
  for (const tab of [first, second]) {
    await expect(
      tab.getByRole('heading', { name: 'Área de trabalho' }),
    ).toBeVisible();
  }
  await first.getByRole('button', { name: 'Sair da sessão' }).click();
  await expect(first).toHaveURL('/');
  await expect(
    second.getByRole('heading', { name: 'Sua sessão não está disponível' }),
  ).toBeVisible();
  expect(
    (await context.cookies()).some(({ name }) => name === 'fixture_refresh'),
  ).toBe(false);
});

test('keeps login reachable by keyboard and fits a narrow viewport', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 812 });
  await page.goto('/');
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Ir para o conteúdo' });
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  await expect(
    page.getByRole('link', { name: 'Entrar com minha conta' }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await page.getByLabel('Idioma da interface').selectOption('en');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page
    .getByRole('link', { name: 'I’m signed in. Open workspace' })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Your session is unavailable' }),
  ).toBeVisible();
});
