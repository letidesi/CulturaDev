import { Buffer } from 'node:buffer';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { ImportBatch } from '@culturadev/contracts';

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
    page.getByText('Ainda não há pesquisas compartilhadas com membros.'),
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

test('manages import batches and refreshes indicators without reloading', async ({
  page,
}) => {
  const id = '7b9e261e-aee5-4e83-a782-392dc680dbdd';
  let batch: ImportBatch | undefined;
  await page.route('**/api/auth/me?*', async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({
      response,
      json: { data: { ...body.data, role: 'admin' } },
    });
  });
  await page.route(/\/api\/imports(?:[/?]|$)/, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    if (url.pathname.endsWith('/columns')) {
      expect(request.postDataJSON().file).toBe(
        Buffer.from('Participa,Comunicação\nSim,Boa').toString('base64'),
      );
      return route.fulfill({ json: { data: ['Participa', 'Comunicação'] } });
    }
    if (url.pathname.endsWith('/report')) {
      return route.fulfill({
        json: {
          data: {
            batch,
            eligibility: {
              column: 'Você atua no setor?',
              yes: ['Sim', 'Já atuei'],
              no: 'Não',
            },
            items: [
              {
                key: 'communication',
                question: 'Comunicação da equipe',
                dimension: 'Comunicação',
                status: 'visible',
                denominator: 10,
                options: [{ label: 'Boa', count: 5, percentage: 50 }],
              },
            ],
          },
        },
      });
    }
    if (url.pathname.endsWith('/indicators')) {
      return route.fulfill({
        json: {
          data: [
            {
              key: 'communication',
              question: 'Comunicação da equipe',
              dimension: 'Comunicação',
              status: 'visible',
              format: 'agreement_grouped',
              denominator: 10,
              options: [
                { label: 'Discorda', count: 5, percentage: 50 },
                { label: 'Neutro', count: 0, percentage: 0 },
                { label: 'Concorda', count: 5, percentage: 50 },
              ],
            },
            {
              key: 'support',
              question:
                'Avalie as afirmações abaixo de acordo com sua experiência profissional. [Posso contar com apoio da equipe.]',
              dimension: 'Apoio da equipe',
              status: 'suppressed',
            },
          ],
        },
      });
    }
    if (method === 'POST') {
      const payload = request.postDataJSON();
      expect(payload.file).toBeTruthy();
      expect(payload.questionnaire).toMatchObject({
        eligibility: { column: 'Participa', yes: ['Sim'], no: 'Não' },
        questions: [{ column: 'Comunicação', options: ['Boa', 'Regular'] }],
      });
      batch = {
        id,
        name: payload.name,
        totalRows: 11,
        eligibleRows: 10,
        sharedWithMembers: false,
        createdAt: '2026-12-14T12:00:00Z',
      };
      return route.fulfill({ status: 201, json: { data: batch } });
    }
    if (method === 'PATCH' && batch) {
      if (url.pathname.endsWith('/visibility')) {
        batch.sharedWithMembers = request.postDataJSON().sharedWithMembers;
      } else {
        batch.name = request.postDataJSON().name;
      }
      return route.fulfill({ json: { data: batch } });
    }
    if (method === 'DELETE') {
      batch = undefined;
      return route.fulfill({ json: { data: { id } } });
    }
    if (url.pathname.endsWith('/' + id)) {
      return route.fulfill({ json: { data: batch } });
    }
    const search = url.searchParams.get('search') ?? '';
    const data = batch?.name.includes(search) ? [batch] : [];
    return route.fulfill({
      json: { data, pagination: { page: 1, pageSize: 10, total: data.length } },
    });
  });

  await enterWorkspace(page);
  await expect(page.getByText('Nenhuma importação ainda.')).toBeVisible();
  await page.getByLabel('Arquivo do Google Forms (CSV)').setInputFiles({
    name: 'Pesquisa de exemplo.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Participa,Comunicação\nSim,Boa'),
  });
  await expect(
    page.getByRole('textbox', { name: 'Nome da importação', exact: true }),
  ).toHaveValue('Pesquisa de exemplo');
  await page
    .getByLabel('Pergunta que confirma quem pode participar')
    .selectOption('Participa');
  await page.getByLabel('Pergunta no arquivo').selectOption('Comunicação');
  await page
    .getByLabel('Opções do formulário (uma por linha)')
    .fill('Boa\nRegular');
  await page
    .getByRole('button', { name: 'Salvar respostas e gerar indicadores' })
    .click();
  await expect(
    page.getByRole('cell', { name: 'Pesquisa de exemplo' }),
  ).toBeVisible();
  await expect(page.getByText(/Concorda · 5 \(50/)).toBeVisible();
  const indicators = page.getByRole('region', {
    name: 'Indicadores da pesquisa',
  });
  await expect(
    indicators.getByRole('heading', { name: 'Pesquisa de exemplo' }),
  ).toBeVisible();
  await expect(indicators.getByText('11', { exact: true })).toBeVisible();
  await expect(indicators.getByText('10', { exact: true })).toBeVisible();
  const themes = indicators.getByLabel('Resultados por tema');
  await themes.selectOption({
    label: 'Apoio da equipe (0 de 1 com resultados)',
  });
  await expect(
    page.getByText('Resultados disponíveis para 0 de 1 pergunta.'),
  ).toBeVisible();
  await expect(indicators.getByRole('meter')).toHaveCount(0);
  await themes.selectOption({ label: 'Todos os temas' });
  await expect(
    page.getByText('Resultados disponíveis para 1 de 2 perguntas.'),
  ).toBeVisible();
  await expect(page.getByText(/entre uma e quatro respostas/)).toBeVisible();
  const protectedQuestion = page.getByText(
    'Posso contar com apoio da equipe.',
    { exact: true },
  );
  await expect(protectedQuestion).toBeHidden();
  await page.getByText('Perguntas com resultados protegidos (1)').click();
  await expect(protectedQuestion).toBeVisible();
  await expect(page.getByRole('meter')).toHaveCount(3);
  await page.getByRole('button', { name: 'Renomear' }).click();
  await page.getByLabel('Novo nome da importação').fill('Pesquisa revisada');
  await page.getByRole('button', { name: 'Salvar nome' }).click();
  await expect(
    page.getByRole('cell', { name: 'Pesquisa revisada' }),
  ).toBeVisible();
  await expect(
    indicators.getByRole('heading', { name: 'Pesquisa revisada' }),
  ).toBeVisible();

  const renamedRow = page.getByRole('row', { name: /Pesquisa revisada/ });
  const confirmation = page.getByRole('tooltip');
  await renamedRow
    .getByRole('button', { name: 'Compartilhar', exact: true })
    .click();
  await confirmation
    .getByRole('button', { name: 'Compartilhar', exact: true })
    .click();
  await expect(
    page.getByRole('cell', { name: 'Disponível', exact: true }),
  ).toBeVisible();
  await expect(confirmation).toBeHidden();
  await renamedRow
    .getByRole('button', { name: 'Retirar acesso', exact: true })
    .click();
  await confirmation
    .getByRole('button', { name: 'Retirar acesso', exact: true })
    .click();
  await expect(
    page.getByRole('cell', { name: 'Restrito', exact: true }),
  ).toBeVisible();
  await expect(confirmation).toBeHidden();

  await page.getByRole('link', { name: 'Abrir relatório' }).click();
  await expect(
    page.getByRole('heading', { name: 'Relatório da pesquisa' }),
  ).toBeVisible();
  await expect(page.getByText('Você atua no setor?')).toBeVisible();
  await expect(page.getByText('Sim e Já atuei')).toBeVisible();
  await expect(page.getByText(/respostas válidas da pergunta/)).toBeVisible();
  await expect(page.getByRole('meter', { name: 'Boa' })).toBeVisible();
  await page.evaluate(() => {
    window.print = () => {
      document.documentElement.dataset.reportPrint = 'requested';
    };
  });
  await page.getByRole('button', { name: 'Imprimir ou salvar PDF' }).click();
  await expect(page.locator('html')).toHaveAttribute(
    'data-report-print',
    'requested',
  );
  await page.emulateMedia({ media: 'print' });
  await expect(
    page.getByRole('button', { name: 'Imprimir ou salvar PDF' }),
  ).toBeHidden();
  await expect(
    page.getByRole('heading', { name: 'Metodologia' }),
  ).toBeVisible();
  const pdf = await page.pdf({
    preferCSSPageSize: true,
    printBackground: true,
  });
  expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
  await page.emulateMedia({ media: 'screen' });
  await page.getByRole('link', { name: 'Voltar aos indicadores' }).click();

  const search = page.getByRole('searchbox', {
    name: 'Buscar importações pelo nome',
  });
  await search.click();
  await search.pressSequentially('Outra');
  await search.press('Enter');
  await expect(page).toHaveURL(/q=Outra/);
  await expect(
    page.getByText('Nenhuma importação corresponde à busca.'),
  ).toBeVisible();
  await search.fill('revisada');
  await page.getByRole('button', { name: 'Buscar' }).click();
  await expect(page).toHaveURL(/q=revisada/);
  await page.getByRole('button', { name: 'Excluir' }).click();
  await page
    .getByRole('tooltip')
    .getByRole('button', { name: 'Excluir' })
    .click();
  await expect(
    page.getByText('Nenhuma importação corresponde à busca.'),
  ).toBeVisible();
  await expect(
    page.getByText('Escolha uma importação para ver os indicadores.'),
  ).toBeVisible();
});

test('lets a member open shared charts and handles withdrawn access', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 850 });
  const id = '84b577fd-5031-4c1a-8d38-fb811eca5c99';
  const research = { id, name: 'Pesquisa compartilhada' };
  let shared = true;
  await page.route(/\/api\/research(?:[/?]|$)/, async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/' + id)) {
      if (!shared) return route.fulfill({ status: 404 });
      return route.fulfill({
        json: {
          data: {
            ...research,
            items: [
              {
                key: 'work',
                question: 'O trabalho é bem distribuído?',
                dimension: 'Organização',
                status: 'visible',
                denominator: 10,
                options: [{ label: 'Sim', count: 10, percentage: 100 }],
              },
            ],
          },
        },
      });
    }
    const data = shared ? [research] : [];
    return route.fulfill({
      json: { data, pagination: { page: 1, pageSize: 10, total: data.length } },
    });
  });
  await enterWorkspace(page);
  await expect(page.getByLabel('Arquivo do Google Forms (CSV)')).toHaveCount(0);
  const researchCard = page.getByRole('link', { name: research.name });
  await expect(researchCard).toHaveAccessibleDescription('Ver indicadores');
  await expect(researchCard.getByText('Ver indicadores')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await researchCard.focus();
  await researchCard.press('Enter');
  await expect(page.getByRole('meter', { name: 'Sim' })).toBeVisible();
  await expect(page.getByText('Respostas recebidas')).toHaveCount(0);
  shared = false;
  await page.reload();
  await expect(
    page.getByText('Esta pesquisa não está disponível para consulta.'),
  ).toBeVisible();
  await expect(page.getByRole('meter')).toHaveCount(0);
  await page.getByRole('link', { name: 'Voltar para as pesquisas' }).click();
  await expect(
    page.getByText('Ainda não há pesquisas compartilhadas com membros.'),
  ).toBeVisible();
  await page.goto(`/workspace/report?batch=${id}`);
  await expect(
    page.getByText('O relatório requer acesso de administrador.'),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Imprimir ou salvar PDF' }),
  ).toHaveCount(0);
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
