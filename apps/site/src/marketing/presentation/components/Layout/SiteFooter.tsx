import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowUpRight, Github, Linkedin, Mail } from 'lucide-react';
import {
  getInsightPath,
  getLegalPath,
  getServicePath,
  getStrategicPath,
  normalizeLang,
} from '@yesode/shared/i18n/routes';
import { Container } from '@/design-system';
import { SiteBrandLockup } from './SiteHeader';
import './SiteLayout.css';

export const SiteFooter: React.FC<{ labsBaseUrl?: string }> = ({
  labsBaseUrl = 'https://labs.yesode.com',
}) => {
  const { t } = useTranslation();
  const { lang: rawLang = 'pt' } = useParams<{ lang: string }>();
  const lang = normalizeLang(rawLang);
  const cleanLabsBase = labsBaseUrl.replace(/\/+$/, '');

  const columns: Array<{
    title: string;
    links: Array<{ label: string; href: string; external?: boolean }>;
  }> = [
    {
      title: t('footer.col_capabilities'),
      links: [
        { label: t('header.nav_enterprise'), href: getStrategicPath(lang, 'enterprise') },
        { label: t('header.nav_business'), href: getStrategicPath(lang, 'business') },
        { label: t('service_pages.architecture.breadcrumb'), href: getServicePath(lang, 'architecture') },
        { label: t('service_pages.custom_software.breadcrumb'), href: getServicePath(lang, 'custom_software') },
        { label: t('service_pages.modernization.breadcrumb'), href: getServicePath(lang, 'modernization') },
        { label: t('service_pages.integration.breadcrumb'), href: getServicePath(lang, 'integration') },
        { label: t('service_pages.automation.breadcrumb'), href: getServicePath(lang, 'automation') },
        { label: t('service_pages.devops.breadcrumb'), href: getServicePath(lang, 'devops') },
      ],
    },
    {
      title: t('footer.col_company'),
      links: [
        { label: t('header.nav_about'), href: getStrategicPath(lang, 'about') },
        { label: t('footer.link_cases'), href: getStrategicPath(lang, 'cases') },
        { label: t('insights_page.breadcrumb'), href: getInsightPath(lang) },
        { label: t('footer.link_process'), href: `/${lang}#process` },
        { label: t('footer.link_architecture'), href: `/${lang}#proof` },
        { label: t('footer.link_faq'), href: `/${lang}#faq` },
      ],
    },
    {
      title: t('footer.col_resources'),
      links: [
        { label: t('header.tools_free'), href: `${cleanLabsBase}/${lang}`, external: true },
        { label: t('footer.link_status'), href: `${cleanLabsBase}/${lang}/observatory`, external: true },
        { label: t('footer.link_privacy'), href: getLegalPath(lang, 'privacy') },
        { label: t('footer.link_terms'), href: getLegalPath(lang, 'terms') },
      ],
    },
  ];

  return (
    <footer className="ys-v2-footer" data-surface="contrast">
      <Container>
        <div className="ys-v2-footer__grid">
          <div>
            <Link to={`/${lang}`} aria-label="Yesode">
              <SiteBrandLockup forceDark />
            </Link>
            <p className="ys-v2-footer__tagline">{t('footer.tagline')}</p>
            <div className="ys-v2-footer__social">
              <a
                href="https://www.linkedin.com/company/yesode"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="LinkedIn Yesode"
              >
                <Linkedin size={16} strokeWidth={2} />
              </a>
              <a
                href="https://github.com/YesodeDF"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="GitHub Yesode"
              >
                <Github size={16} strokeWidth={2} />
              </a>
              <a href="mailto:contact@yesode.com" aria-label="E-mail Yesode">
                <Mail size={16} strokeWidth={2} />
              </a>
            </div>
          </div>

          {columns.map((col) => (
            <div key={col.title}>
              <p className="ys-v2-footer__col-title">{col.title}</p>
              <ul className="ys-v2-footer__list">
                {col.links.map((link) => (
                  <li key={link.label}>
                    {link.external ? (
                      <a href={link.href} target="_blank" rel="noopener noreferrer">
                        <span>{link.label}</span>
                        <ArrowUpRight size={13} aria-hidden="true" />
                      </a>
                    ) : (
                      <Link to={link.href}>{link.label}</Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="ys-v2-footer__bottom">
          <span>{t('footer.copyright', { year: new Date().getFullYear() })}</span>
          <span className="ys-v2-footer__signature">ENGINEERING_BY_DESIGN · yesode.com</span>
        </div>
      </Container>
    </footer>
  );
};
