import { expect, test, type Page } from '@playwright/test';

const email = 'local-member@example.invalid';
const id = '85a13a73-b0df-4035-b915-9fee1dab82a4';
const rows = Array.from({ length: 63 }, (_, i) => ({
  id: `${i + 1}`, cursor: 63 - i, read: i % 3 === 0,
  sender: 'equipe@example.invalid', subject: `Atualização de projeto ${String(i + 1).padStart(2,'0')}`,
}));

async function authorized(page: Page) {
  await page.addInitScript(email => localStorage.setItem(`yesode_mail_onboarding_v1:${email}`, 'accepted'), email);
  await page.route('**/api/auth/session', route => route.fulfill({ json: { authenticated: true, email, csrfToken: 'fixture', mailbox: 'social@example.invalid' } }));
  await page.route('**/api/mail/domain-policies', route => route.fulfill({ json: { sendProfile: 'standard', policies: [] } }));
  await page.route('**/api/mail/messages?*', route => {
    const query = new URL(route.request().url()).searchParams;
    const before = Number(query.get('before') ?? 64);
    const pageRows = query.get('folder') === 'inbox' ? rows.filter(row => row.cursor < before).slice(0, 25) : [];
    return route.fulfill({ json: pageRows });
  });
}

async function folder(page: Page, name: string) {
  await expect(page.getByRole('region', { name: 'Lista de mensagens' })).toBeAttached();
  const drawer = page.getByRole('button', { name: 'Abrir pastas' });
  if (await drawer.isVisible()) await drawer.click();
  await page.getByRole('button', { name, exact: true }).click();
}

test('compact landing, accessible menu and viewport fit', async ({ page }) => {
  await page.route('**/api/auth/session', route => route.fulfill({ json: { authenticated: false } }));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Entre no seu e-mail corporativo' })).toBeVisible();
  const header = await page.locator('.public-header').boundingBox();
  expect(header?.height).toBeLessThanOrEqual(64);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
  const open = page.getByRole('button', { name: 'Abrir menu' });
  await open.click();
  await expect(page.getByRole('navigation', { name: 'Navegação principal' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();
  await open.click();
  await page.getByRole('link', { name: 'Recursos', exact: true }).click();
  await expect(open).toHaveAttribute('aria-expanded','false');
  const y = await page.locator('#recursos').evaluate(el => el.getBoundingClientRect().top);
  expect(y).toBeGreaterThanOrEqual(57);
  await expect(page.getByRole('link', { name: 'Entrar com Yesode Identity' })).toBeAttached();
});

test('mobile and desktop folders, cursor pages and scoped search', async ({ page }) => {
  await authorized(page);
  const domainRequests: string[] = [];
  page.on('request', request => { if (request.url().includes('/domain-policies')) domainRequests.push(request.url()); });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Entrada' })).toBeVisible();
  await expect(page.locator('.mail-list li')).toHaveCount(25);
  const refreshed = page.waitForResponse(response => response.url().includes('/api/mail/messages?'));
  await page.getByRole('button', { name: 'Atualizar', exact: true }).click();
  await refreshed;
  await page.getByRole('button', { name: 'Carregar mais' }).click();
  await expect(page.locator('.mail-list li')).toHaveCount(50);
  await page.getByRole('button', { name: 'Carregar mais' }).click();
  await expect(page.locator('.mail-list li')).toHaveCount(63);
  await expect(page.getByRole('button', { name: 'Carregar mais' })).toHaveCount(0);
  expect(new Set(await page.locator('.mail-list li b').allTextContents()).size).toBe(63);
  const search = page.getByRole('button', { name: 'Buscar', exact:true });
  if (await search.isVisible()) await search.click();
  await page.getByRole('searchbox', { name: 'Buscar nas mensagens carregadas' }).fill('projeto 61');
  await expect(page.locator('.mail-list li')).toHaveCount(1);
  await folder(page, 'Enviados');
  await expect(page.getByText('Nenhuma mensagem nesta pasta.')).toBeVisible();
  await folder(page, 'Entrada');
  await expect(page.locator('.mail-list li')).toHaveCount(63);
  expect(domainRequests).toHaveLength(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
});

test.describe('faults and mutations', () => {
  // Playwright requires the first argument to be an object destructuring pattern.
  // eslint-disable-next-line no-empty-pattern
  test.beforeEach(({}, info) => {
    test.skip(!['chromium-390','chromium-1440'].includes(info.project.name));
  });

  for (const failure of [429, 502, 503, 'timeout', 'offline', 'malformed'] as const) {
    test(`session ${failure} keeps the public page available and can retry`, async ({ page, context }) => {
      let attempts = 0;
      const privateRequests: string[] = [];
      page.on('request', request => {
        if (new URL(request.url()).pathname.startsWith('/api/mail/')) privateRequests.push(request.url());
      });
      await context.addCookies([{ name: 'mail-test-session', value: 'retained', url: 'http://127.0.0.1:5177', httpOnly: true }]);
      await page.route('**/api/auth/session', route => {
        if (++attempts > 1) return route.fulfill({ json: { authenticated: false } });
        if (failure === 'offline') return route.abort('internetdisconnected');
        if (failure === 'timeout') return route.abort('timedout');
        if (failure === 'malformed') return route.fulfill({ body: 'not JSON' });
        return route.fulfill({ status: failure, json: { error: 'internal_details' } });
      });
      await page.goto('/');
      await expect(page.getByRole('alert')).toBeVisible();
      await expect(page.getByText('internal_details')).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Entre no seu e-mail corporativo' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Entrar com Yesode Identity' })).toBeVisible();
      await expect(page.getByRole('region', { name: 'Lista de mensagens' })).toHaveCount(0);
      expect(privateRequests).toHaveLength(0);
      expect((await context.cookies()).find(cookie => cookie.name === 'mail-test-session')?.value).toBe('retained');
      await page.getByRole('button', { name: 'Tentar novamente' }).click();
      await expect(page.getByRole('heading', { name: 'Entre no seu e-mail corporativo' })).toBeVisible();
      await expect(page.getByRole('alert')).toHaveCount(0);
    });
  }

  test('public landing is usable while session verification is pending', async ({ page }) => {
    await page.route('**/api/auth/session', async route => {
      await new Promise(resolve => setTimeout(resolve, 1500));
      await route.fulfill({ json: { authenticated: false } });
    });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Entre no seu e-mail corporativo' })).toBeVisible({ timeout: 1000 });
    await expect(page.getByRole('link', { name: 'Entrar com Yesode Identity' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Lista de mensagens' })).toHaveCount(0);
  });

  test('expired and forbidden sessions receive distinct messages', async ({ page }) => {
    let sessionStatus = 401;
    await page.route('**/api/auth/session', route => route.fulfill({ status: sessionStatus, json: {} }));
    await page.goto('/');
    await expect(page.getByText('Sua sessão expirou. Entre novamente.')).toBeVisible();
    sessionStatus = 403;
    await page.reload();
    await expect(page.getByText('Você não tem acesso a esta caixa.')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Lista de mensagens' })).toHaveCount(0);
  });

  test('graceful delayed reader back, without late content', async ({ page }) => {
    test.skip(page.viewportSize()!.width > 767, 'the native back action is for mobile');
    await authorized(page);
    await page.route('**/api/mail/messages/1', async route => {
      await new Promise(resolve => setTimeout(resolve, 800));
      await route.fulfill({ json: { id:'1', fromAddress:email, subject:'Conteúdo atrasado', textBody:'Resposta tardia' } }).catch(() => undefined);
    });
    await page.goto('/');
    const row = page.locator('.mail-list li button').first();
    await row.click();
    await expect(page.getByRole('status', { name:'Carregando conteúdo' })).toBeVisible();
    await page.getByRole('button', { name:'Voltar' }).click();
    await expect(row).toBeFocused();
    await expect(page.getByText('Conteúdo atrasado')).toHaveCount(0);
  });

  test('accepted send is announced only once and timeout retry reuses the key', async ({ page }) => {
    await authorized(page);
    const keys: string[] = [];
    await page.route('**/api/mail/drafts/**', route => route.fulfill({ json: { id, revision:1 } }));
    await page.route('**/api/mail/send', async route => {
      keys.push(route.request().postDataJSON().idempotencyKey);
      if (keys.length === 1) return route.abort('timedout');
      await new Promise(resolve => setTimeout(resolve, 550));
      return route.fulfill({ status:202, json: { messageId:id, status:'Queued' } });
    });
    await page.goto('/');
    await page.getByRole('button', { name:'Nova mensagem', exact:true }).click();
    const composer = page.getByRole('dialog', { name:'Nova mensagem' });
    await composer.getByLabel('Para', {exact:true}).fill('destino@example.invalid');
    await composer.getByLabel('Mensagem', {exact:true}).fill('Texto preservado após falha.');
    const send = composer.getByRole('button', { name:'Enviar', exact:true });
    await send.click();
    await expect(composer.getByRole('alert')).toContainText('Não foi possível confirmar o envio.');
    await expect(composer.getByLabel('Mensagem', {exact:true})).toHaveValue('Texto preservado após falha.');
    await send.click();
    await expect(composer.getByRole('button', { name:'Enviando…' })).toBeDisabled();
    await expect(page.getByText('Mensagem enviada.', {exact:true})).toBeVisible();
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });

  test('form retains values after an error and announces real acceptance', async ({ page }) => {
    await page.route('**/api/auth/session', route => route.fulfill({ json: { authenticated: false } }));
    let submitted = 0;
    await page.route('**/api/public/access-request', route => route.fulfill({
      status: ++submitted === 1 ? 503 : 202, json: {},
    }));
    await page.goto('/');
    await page.getByRole('button', { name:'Solicitar acesso', exact:true }).click();
    const form = page.getByRole('dialog', { name:'Solicitar acesso' });
    await form.getByRole('button', { name:'Enviar solicitação' }).click();
    await expect(form.getByText('Informe seu nome completo.')).toBeVisible();
    await form.getByLabel('Nome completo').fill('Pessoa de Teste');
    await form.getByLabel('E-mail para contato').fill(email);
    await form.getByRole('button', { name:'Enviar solicitação' }).click();
    await expect(form.getByRole('alert')).toContainText('Serviço temporariamente indisponível.');
    await expect(form.getByLabel('E-mail para contato')).toHaveValue(email);
    await form.getByRole('button', { name:'Enviar solicitação' }).click();
    await expect(form.getByText('Solicitação recebida.')).toBeVisible();
  });

  test('suppressed recipients and unknown acceptance never show a sent notice', async ({ page }) => {
    await authorized(page);
    let attempts = 0;
    await page.route('**/api/mail/drafts/**', route => route.fulfill({ json: { id, revision: 1 } }));
    await page.route('**/api/mail/send', route => route.fulfill({
      status: 202, json: { messageId: id, status: ++attempts === 1 ? 'Suppressed' : 'Unknown' },
    }));
    await page.goto('/');
    await page.getByRole('button', { name: 'Nova mensagem', exact: true }).click();
    const composer = page.getByRole('dialog', { name: 'Nova mensagem' });
    await composer.getByLabel('Para', { exact: true }).fill(email);
    await composer.getByLabel('Mensagem', { exact: true }).fill('Conteúdo do teste.');
    const send = composer.getByRole('button', { name: 'Enviar', exact: true });
    await send.click();
    await expect(composer.getByRole('alert')).toContainText('Não foi possível enviar para este destinatário.');
    await send.click();
    await expect(composer.getByRole('alert')).toContainText('Não foi possível confirmar o envio.');
    await expect(composer.getByLabel('Mensagem', { exact: true })).toHaveValue('Conteúdo do teste.');
    await expect(page.getByText('Mensagem enviada.', { exact: true })).toHaveCount(0);
  });

  test('drafts use small batches and display autosave conflicts', async ({ page }) => {
    await authorized(page);
    await page.route('**/api/mail/drafts', route => route.fulfill({ json: rows.slice(0, 10).map(row => row.id) }));
    let reads = 0;
    await page.route('**/api/mail/drafts/*', route => {
      if (route.request().method() !== 'GET') return route.fulfill({ status:409, json:{} });
      reads++;
      const item = route.request().url().split('/').at(-1);
      return route.fulfill({ json:{id:item, revision:1,draft:{recipient:email,subject:`Rascunho ${item}`,body:'Texto salvo',reply_to:null}} });
    });
    await page.goto('/');
    await folder(page, 'Rascunhos');
    await expect(page.locator('.mail-list li')).toHaveCount(4);
    expect(reads).toBe(4);
    await page.getByRole('button',{name:'Carregar mais'}).click();
    await expect(page.locator('.mail-list li')).toHaveCount(8);
    expect(reads).toBe(8);
    await page.locator('.mail-list button').first().click();
    const composer = page.getByRole('dialog',{name:'Editar rascunho'});
    await composer.getByLabel('Mensagem',{exact:true}).fill('Meu texto editado');
    await expect(composer.getByRole('alert')).toContainText('Este rascunho mudou em outra janela.');
    await expect(composer.getByLabel('Mensagem',{exact:true})).toHaveValue('Meu texto editado');
  });
});
