import React from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { SeoHead } from '@yesode/shared/seo-head';
import { BASE_URL, getLocaleCode, getStrategicPath, normalizeLang } from '@yesode/shared/i18n/routes';
import { Button, Container, Section } from '@/design-system';
import '../StrategicPages.css';

export const NotFoundPage: React.FC = () => {
  const { t } = useTranslation();
  const { lang: rawLang = 'pt' } = useParams<{ lang: string }>();
  const lang = normalizeLang(rawLang);

  return (
    <Section surface="default" className="ys-v2-notfound">
      <SeoHead
        title={`404 | Yesode`}
        description={t('visual_v2.not_found.desc')}
        canonicalUrl={`${BASE_URL}/${lang}`}
        locale={getLocaleCode(lang)}
        lang={lang}
        noindex
      />
      <Container>
        <div className="ys-v2-notfound__box">
          <span className="ys-eyebrow">{t('visual_v2.not_found.eyebrow')}</span>
          <div className="ys-v2-notfound__code" aria-hidden="true">
            404
          </div>
          <h1 className="ys-strategic-title">{t('visual_v2.not_found.title')}</h1>
          <p className="ys-strategic-subtitle">{t('visual_v2.not_found.desc')}</p>

          <div className="ys-strategic-actions">
            <Button to={`/${lang}`} variant="primary">
              <ArrowLeft size={16} aria-hidden="true" />
              <span>{t('visual_v2.not_found.cta_home')}</span>
            </Button>
            <Button to={getStrategicPath(lang, 'enterprise')} variant="secondary">
              <span>{t('visual_v2.not_found.cta_enterprise')}</span>
              <ArrowRight size={15} aria-hidden="true" />
            </Button>
            <Button to={getStrategicPath(lang, 'business')} variant="secondary">
              <span>{t('visual_v2.not_found.cta_business')}</span>
              <ArrowRight size={15} aria-hidden="true" />
            </Button>
            <Button to={`/${lang}#contact`} variant="ghost">
              <span>{t('visual_v2.not_found.cta_contact')}</span>
              <ArrowRight size={15} aria-hidden="true" />
            </Button>
          </div>
        </div>
      </Container>
    </Section>
  );
};
