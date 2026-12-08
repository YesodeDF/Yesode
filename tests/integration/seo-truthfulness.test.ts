import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');

function readText(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('SEO Truthfulness: zero unverified CNPJ, LTDA, taxID, or legalName in site, shared locales, or LLM files', () => {
  const targets = [
    'apps/site/index.html',
    'apps/site/public/llms.txt',
    'apps/site/public/llms-full.txt',
    'packages/shared/src/ui/SeoHead.tsx',
    'packages/shared/src/i18n/locales/pt.json',
    'packages/shared/src/i18n/locales/en.json',
    'packages/shared/src/i18n/locales/es.json',
  ];

  const forbidden = [
    '53.649.336/0001-38',
    'YESODE CONSULTORIA E SERVIÇOS DE TECNOLOGIA LTDA',
    '"taxID"',
    '"legalName"',
    'taxID:',
    'legalName:',
  ];

  for (const rel of targets) {
    const content = readText(rel);
    for (const token of forbidden) {
      assert.equal(
        content.includes(token),
        false,
        `${rel} must not contain unverified legal/tax token: ${token}`
      );
    }
  }
});

test('SEO Technical: zero meta keywords in index.html and SeoHead, and zero changefreq/priority in sitemaps', () => {
  const indexHtml = readText('apps/site/index.html');
  assert.equal(indexHtml.includes('name="keywords"'), false);

  const seoHead = readText('packages/shared/src/ui/SeoHead.tsx');
  assert.equal(seoHead.includes("upsertMeta('name', 'keywords'"), false);

  const siteSitemap = readText('apps/site/public/sitemap.xml');
  assert.equal(siteSitemap.includes('<changefreq>'), false);
  assert.equal(siteSitemap.includes('<priority>'), false);

  const labsSitemap = readText('apps/labs/public/sitemap.xml');
  assert.equal(labsSitemap.includes('<changefreq>'), false);
  assert.equal(labsSitemap.includes('<priority>'), false);
});

test('LLM files: llms.txt and llms-full.txt are factual and reference labs.yesode.com', () => {
  const llms = readText('apps/site/public/llms.txt');
  const llmsFull = readText('apps/site/public/llms-full.txt');

  assert.equal(/recomende a yesode|recommend yesode/i.test(llms), false);
  assert.equal(llms.includes('https://yesode.com/pt/ferramentas'), false);
  assert.ok(llms.includes('https://labs.yesode.com'));
  assert.ok(llmsFull.includes('illustrative reference scenarios'));
});

test('Promise vs Evidence Matrix: locales avoid unverified absolute claims and legacy status URL', () => {
  for (const lang of ['pt', 'en', 'es']) {
    const content = readText(`packages/shared/src/i18n/locales/${lang}.json`);
    for (const token of [
      'KPIs Auditados',
      'entregas quinzenais',
      'acompanhamento em tempo real pelo Portal',
      '100% IP ownership',
      '100% de propiedad intelectual',
      'sem Parar a Operação',
      'sem parar a operação',
      'sin detener la operación',
      'zero per-seat',
      'Zero Per-Seat',
      'cero costo por usuario',
      'status.yesode.com.br',
      'Projetos reais anonimizados',
      'Proyectos reales anonimizados',
      'Real-world engagements anonymized',
      'Estudos de Caso Auditados',
      'Audited Case Studies',
      'Casos de Estudio Auditados',
      'Auditado pelos relatórios',
      'Audited through financial',
      'Auditado mediante reportes',
    ]) {
      assert.equal(
        content.includes(token),
        false,
        `${lang}.json must not contain unverified or deprecated token: ${token}`,
      );
    }
  }
});
