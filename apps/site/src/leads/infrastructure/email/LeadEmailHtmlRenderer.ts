import { HtmlSanitizer } from '@yesode/shared/http-security';

export type SupportedLeadLocale = 'pt' | 'en' | 'es';

export interface LeadConfirmationEmailInput {
  name: string;
  email: string;
  company: string;
  locale?: string | null;
}

export interface LeadInternalAlertInput {
  name: string;
  email: string;
  company: string;
  attribution?: string | null;
  timestamp: string;
}

export interface RenderedLeadEmail {
  subject: string;
  html: string;
  text: string;
}

interface LeadConfirmationCopy {
  subject: string;
  headline: string;
  greetingPrefix: string;
  intro: string;
  nextStepText: string;
  requesterLabel: string;
  companyLabel: string;
  emailLabel: string;
  slaLabel: string;
  slaValue: string;
  ctaLabel: string;
  ctaUrl: string;
  footerNote: string;
  tagline: string;
}

const CONFIRMATION_COPY: Record<SupportedLeadLocale, LeadConfirmationCopy> = {
  pt: {
    subject: 'Recebemos sua solicitação de diagnóstico técnico — Yesode',
    headline: 'Diagnóstico técnico solicitado.',
    greetingPrefix: 'Olá',
    intro: 'Recebemos sua solicitação de diagnóstico estratégico para',
    nextStepText:
      'Um de nossos engenheiros fundadores já está analisando o seu contexto e entrará em contato diretamente em até 24 horas úteis para propor o melhor próximo passo arquitetural.',
    requesterLabel: 'Solicitante',
    companyLabel: 'Empresa',
    emailLabel: 'E-mail',
    slaLabel: 'Próximo passo',
    slaValue: 'Retorno direto em até 24h úteis',
    ctaLabel: 'Conhecer casos de engenharia',
    ctaUrl: 'https://yesode.com/pt/cases',
    footerNote:
      'Este e-mail confirma o recebimento da sua solicitação no site oficial da Yesode. Se precisar complementar alguma informação, basta responder diretamente a esta mensagem.',
    tagline: 'Arquitetura sob medida. Engenharia direta.',
  },
  en: {
    subject: 'We received your technical diagnosis request — Yesode',
    headline: 'Technical diagnosis requested.',
    greetingPrefix: 'Hello',
    intro: 'We have received your strategic consultation request for',
    nextStepText:
      'One of our founding engineers is reviewing your context and will reach out directly within 24 business hours to propose the architecture for your next step.',
    requesterLabel: 'Requester',
    companyLabel: 'Company',
    emailLabel: 'Email',
    slaLabel: 'Next step',
    slaValue: 'Direct response within 24 business hours',
    ctaLabel: 'Explore engineering cases',
    ctaUrl: 'https://yesode.com/en/cases',
    footerNote:
      'This email confirms receipt of your request on the official Yesode website. If you need to share additional context, simply reply directly to this message.',
    tagline: 'Bespoke architecture. Direct engineering.',
  },
  es: {
    subject: 'Recibimos tu solicitud de diagnóstico técnico — Yesode',
    headline: 'Diagnóstico técnico solicitado.',
    greetingPrefix: 'Hola',
    intro: 'Hemos recibido tu solicitud de consultoría estratégica para',
    nextStepText:
      'Uno de nuestros ingenieros fundadores ya está analizando tu contexto y se pondrá en contacto contigo en un plazo de 24 horas hábiles para proponer el siguiente paso arquitectónico.',
    requesterLabel: 'Solicitante',
    companyLabel: 'Empresa',
    emailLabel: 'Correo',
    slaLabel: 'Siguiente paso',
    slaValue: 'Respuesta directa en hasta 24h hábiles',
    ctaLabel: 'Ver casos de ingeniería',
    ctaUrl: 'https://yesode.com/es/cases',
    footerNote:
      'Este correo confirma la recepción de tu solicitud en el sitio oficial de Yesode. Si deseas agregar más información, solo responde directamente a este mensaje.',
    tagline: 'Arquitectura a medida. Ingeniería directa.',
  },
};

export class LeadEmailHtmlRenderer {
  public static resolveLocale(
    rawLocale?: string | null,
    acceptLanguageHeader?: string | null
  ): SupportedLeadLocale {
    const normalize = (val?: string | null): SupportedLeadLocale | null => {
      if (!val) return null;
      const lower = val.toLowerCase().trim();
      if (lower.startsWith('pt')) return 'pt';
      if (lower.startsWith('es')) return 'es';
      if (lower.startsWith('en')) return 'en';
      return null;
    };

    const fromBody = normalize(rawLocale);
    if (fromBody) return fromBody;

    if (acceptLanguageHeader) {
      for (const token of acceptLanguageHeader.split(',')) {
        const lang = normalize(token.split(';')[0]);
        if (lang) return lang;
      }
    }

    return 'pt';
  }

  private static wrapInConsoleCard(bodyHtml: string, footerHtml: string): string {
    return `
      <div style="font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #FBF5F2; padding: 40px 20px; color: #000022;">
        <div style="max-width: 560px; margin: 0 auto; background-color: #FFFFFF; border: 1px solid #E5D7CE; border-radius: 16px; padding: 40px; box-shadow: 0 4px 20px rgba(0, 0, 34, 0.04);">
          <div style="display: flex; align-items: center; margin-bottom: 32px;">
            <div style="display: inline-block; vertical-align: middle;">
              <span style="display: inline-block; width: 14px; height: 14px; border-radius: 999px; background-color: #E28413; vertical-align: middle;"></span>
              <span style="display: inline-block; width: 14px; height: 14px; border-radius: 999px; background-color: #000022; margin-left: -6px; vertical-align: middle;"></span>
            </div>
            <strong style="font-size: 18px; color: #000022; margin-left: 10px; letter-spacing: -0.4px;">Yesode</strong>
          </div>

          ${bodyHtml}

          <hr style="border: none; border-top: 1px solid #E5D7CE; margin: 36px 0 24px 0;" />

          <p style="font-size: 13px; color: #6B6570; line-height: 1.55; margin: 0;">
            ${footerHtml}
          </p>
        </div>
      </div>
    `.trim();
  }

  public static buildLeadConfirmation(input: LeadConfirmationEmailInput): RenderedLeadEmail {
    const locale = this.resolveLocale(input.locale);
    const copy = CONFIRMATION_COPY[locale];

    const safeName = HtmlSanitizer.escape(input.name);
    const safeCompany = HtmlSanitizer.escape(input.company);
    const safeEmail = HtmlSanitizer.escape(input.email);

    const bodyHtml = `
      <h1 style="font-size: 28px; font-weight: 800; color: #000022; margin: 0 0 18px 0; line-height: 1.15; letter-spacing: -0.6px;">
        ${HtmlSanitizer.escape(copy.headline)}
      </h1>

      <p style="font-size: 16px; color: #414158; line-height: 1.6; margin: 0 0 14px 0;">
        ${HtmlSanitizer.escape(copy.greetingPrefix)} <strong>${safeName}</strong>,
      </p>

      <p style="font-size: 15px; color: #414158; line-height: 1.6; margin: 0 0 24px 0;">
        ${HtmlSanitizer.escape(copy.intro)} <strong>${safeCompany}</strong>. ${HtmlSanitizer.escape(copy.nextStepText)}
      </p>

      <div style="background-color: #FBF5F2; border: 1px solid #E5D7CE; border-radius: 12px; padding: 20px 24px; margin-bottom: 28px;">
        <p style="margin: 0 0 10px 0; font-size: 14px; color: #000022;">
          <strong>${HtmlSanitizer.escape(copy.requesterLabel)}:</strong> ${safeName}
        </p>
        <p style="margin: 0 0 10px 0; font-size: 14px; color: #000022;">
          <strong>${HtmlSanitizer.escape(copy.companyLabel)}:</strong> ${safeCompany}
        </p>
        <p style="margin: 0 0 10px 0; font-size: 14px; color: #000022;">
          <strong>${HtmlSanitizer.escape(copy.emailLabel)}:</strong> ${safeEmail}
        </p>
        <p style="margin: 0; font-size: 14px; color: #A85408; font-weight: 600;">
          <strong>${HtmlSanitizer.escape(copy.slaLabel)}:</strong> ${HtmlSanitizer.escape(copy.slaValue)}
        </p>
      </div>

      <div style="margin-bottom: 8px;">
        <a href="${copy.ctaUrl}" style="display: inline-block; background-color: #000022; color: #FBF5F2; text-decoration: none; font-weight: 600; padding: 14px 28px; border-radius: 8px; font-size: 15px;">
          ${HtmlSanitizer.escape(copy.ctaLabel)}
        </a>
      </div>
    `;

    const footerHtml = `
      ${HtmlSanitizer.escape(copy.footerNote)}<br/><br/>
      <strong style="color: #000022;">Yesode</strong> &bull; ${HtmlSanitizer.escape(copy.tagline)}
    `;

    const text = `${copy.greetingPrefix} ${input.name},\n\n${copy.intro} ${input.company}. ${copy.nextStepText}\n\n${copy.requesterLabel}: ${input.name}\n${copy.companyLabel}: ${input.company}\n${copy.emailLabel}: ${input.email}\n${copy.slaLabel}: ${copy.slaValue}\n\nYesode — ${copy.tagline}\nhttps://yesode.com/${locale}`;

    return {
      subject: copy.subject,
      html: this.wrapInConsoleCard(bodyHtml, footerHtml),
      text,
    };
  }

  public static buildInternalAlert(input: LeadInternalAlertInput): RenderedLeadEmail {
    const safeName = HtmlSanitizer.escape(input.name);
    const safeCompany = HtmlSanitizer.escape(input.company);
    const safeEmail = HtmlSanitizer.escape(input.email);
    const safeAttribution = input.attribution ? HtmlSanitizer.escape(input.attribution) : null;
    const safeTimestamp = HtmlSanitizer.escape(input.timestamp);

    const bodyHtml = `
      <p style="font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #A85408; margin: 0 0 10px 0;">
        Novo Lead Capturado
      </p>

      <h1 style="font-size: 26px; font-weight: 800; color: #000022; margin: 0 0 20px 0; line-height: 1.15; letter-spacing: -0.5px;">
        ${safeCompany}
      </h1>

      <div style="background-color: #FBF5F2; border: 1px solid #E5D7CE; border-radius: 12px; padding: 20px 24px; margin-bottom: 24px;">
        <p style="margin: 0 0 10px 0; font-size: 14px; color: #000022;">
          <strong>Nome:</strong> ${safeName}
        </p>
        <p style="margin: 0 0 10px 0; font-size: 14px; color: #000022;">
          <strong>E-mail:</strong> ${safeEmail}
        </p>
        <p style="margin: 0 0 10px 0; font-size: 14px; color: #000022;">
          <strong>Empresa:</strong> ${safeCompany}
        </p>
        ${
          safeAttribution
            ? `<p style="margin: 0 0 10px 0; font-size: 14px; color: #000022;"><strong>Origem:</strong> ${safeAttribution}</p>`
            : ''
        }
        <p style="margin: 0; font-size: 14px; color: #414158;">
          <strong>Horário (BRT):</strong> ${safeTimestamp}
        </p>
      </div>

      <div>
        <a href="https://console.yesode.com" style="display: inline-block; background-color: #000022; color: #FBF5F2; text-decoration: none; font-weight: 600; padding: 13px 24px; border-radius: 8px; font-size: 14px;">
          Abrir no Yesode Console
        </a>
      </div>
    `;

    const footerHtml = `
      Responda diretamente este e-mail para falar com <strong>${safeName}</strong> (${safeEmail}).<br/><br/>
      <strong style="color: #000022;">Yesode</strong> &bull; Gateway de Captação de Leads
    `;

    const text = `[YESODE] Novo Lead: ${input.company}\nNome: ${input.name}\nE-mail: ${input.email}\nEmpresa: ${input.company}${input.attribution ? `\nOrigem: ${input.attribution}` : ''}\nHorário (BRT): ${input.timestamp}`;

    return {
      subject: `[YESODE] Novo Lead: ${safeCompany}`,
      html: this.wrapInConsoleCard(bodyHtml, footerHtml),
      text,
    };
  }
}
