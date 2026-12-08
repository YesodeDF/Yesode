import { createContext, useContext } from 'react';

export type ConsoleLang = 'pt' | 'en' | 'es';

export const CONSOLE_LANG_STORAGE_KEY = 'yesode_console_lang';

export function getSavedConsoleLang(): ConsoleLang {
  if (typeof window === 'undefined') return 'pt';
  try {
    const raw = window.localStorage.getItem(CONSOLE_LANG_STORAGE_KEY);
    if (raw === 'pt' || raw === 'en' || raw === 'es') return raw;
  } catch {
    // Ignore storage access errors
  }
  return 'pt';
}

export function saveConsoleLang(lang: ConsoleLang): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CONSOLE_LANG_STORAGE_KEY, lang);
  } catch {
    // Ignore storage access errors
  }
}

export interface ConsoleLangContextValue {
  lang: ConsoleLang;
  setLang: (lang: ConsoleLang) => void;
}

export const ConsoleLangContext = createContext<ConsoleLangContextValue>({
  lang: 'pt',
  setLang: () => {},
});

export function useConsoleLang(): ConsoleLangContextValue {
  return useContext(ConsoleLangContext);
}

const SEO_ERROR_COPY: Record<
  ConsoleLang,
  Record<string, { title: string; hint?: string }>
> = {
  pt: {
    ACTIVE_CRAWL_CONFLICT: {
      title: 'Já existe uma auditoria na fila ou em execução para este site.',
      hint: 'Aguarde a conclusão no painel "Auditoria em Execução" ou cancele o run atual antes de iniciar outro.',
    },
    DOMAIN_VERIFICATION_REQUIRED: {
      title: 'Verificação de domínio obrigatória antes de auditar ou sondar.',
      hint: 'Clique em "Verificar" no card do site (Meta Tag, DNS TXT ou Override) para liberar o acesso.',
    },
    SSRF_BLOCKED: {
      title: 'URL bloqueada pela política de segurança (SSRF).',
      hint: 'Endereços privados, localhost ou IPs internos não são permitidos.',
    },
    PROBE_TIMEOUT: {
      title: 'Tempo limite esgotado ao tentar acessar a URL.',
      hint: 'O site demorou mais de 15s para responder ou bloqueou a requisição.',
    },
    PROBE_DNS_FAILED: {
      title: 'Não foi possível resolver o domínio (erro de DNS).',
      hint: 'Verifique se o domínio digitado existe e está publicado.',
    },
    PROBE_CONNECTION_FAILED: {
      title: 'Falha de conexão com o servidor de destino.',
      hint: 'Verifique se a URL responde em HTTPS e não bloqueia conexões externas.',
    },
    PROBE_ORIGIN_MISMATCH: {
      title: 'A URL informada precisa pertencer ao mesmo domínio da propriedade.',
      hint: 'Use o mesmo protocolo e host cadastrados no site selecionado.',
    },
    INVALID_URL: {
      title: 'URL inválida.',
      hint: 'Informe uma URL completa iniciando com https:// ou http://.',
    },
  },
  en: {
    ACTIVE_CRAWL_CONFLICT: {
      title: 'An active crawl run is already queued or running for this property.',
      hint: 'Wait for the current run to finish or cancel it in the Active Crawl panel.',
    },
    DOMAIN_VERIFICATION_REQUIRED: {
      title: 'Domain verification is required before crawling or probing.',
      hint: 'Verify ownership via Meta Tag, DNS TXT, or Owner Override first.',
    },
    SSRF_BLOCKED: {
      title: 'URL blocked by SSRF security policy.',
      hint: 'Private, loopback, or internal network targets are not allowed.',
    },
    PROBE_TIMEOUT: {
      title: 'URL probe timed out while waiting for the target server.',
      hint: 'Target took longer than 15s to respond or dropped the request.',
    },
    PROBE_DNS_FAILED: {
      title: 'DNS resolution failed for this domain.',
      hint: 'Check that the hostname is spelled correctly and publicly reachable.',
    },
    PROBE_CONNECTION_FAILED: {
      title: 'Could not connect to the target server.',
      hint: 'Check HTTPS availability and firewall rules on the target host.',
    },
    PROBE_ORIGIN_MISMATCH: {
      title: 'Probe URL must belong to the same origin as the selected property.',
      hint: 'Use the exact scheme and host registered on this property.',
    },
    INVALID_URL: {
      title: 'Invalid URL.',
      hint: 'Provide a full URL starting with https:// or http://.',
    },
  },
  es: {
    ACTIVE_CRAWL_CONFLICT: {
      title: 'Ya existe una auditoría en cola o en ejecución para este sitio.',
      hint: 'Espera a que finalice en el panel de Auditoría Activa o cancélala antes de iniciar otra.',
    },
    DOMAIN_VERIFICATION_REQUIRED: {
      title: 'Se requiere verificar el dominio antes de auditar o inspeccionar.',
      hint: 'Verifica el dominio mediante Meta Tag, DNS TXT o Override primero.',
    },
    SSRF_BLOCKED: {
      title: 'URL bloqueada por la política de seguridad SSRF.',
      hint: 'No se permiten direcciones privadas o internas.',
    },
    PROBE_TIMEOUT: {
      title: 'Se agotó el tiempo de espera al inspeccionar la URL.',
      hint: 'El servidor tardó más de 15s o bloqueó la solicitud.',
    },
    PROBE_DNS_FAILED: {
      title: 'No se pudo resolver el dominio (error DNS).',
      hint: 'Verifica que el dominio esté escrito correctamente y publicado.',
    },
    PROBE_CONNECTION_FAILED: {
      title: 'Error de conexión con el servidor de destino.',
      hint: 'Comprueba que la URL responda por HTTPS.',
    },
    PROBE_ORIGIN_MISMATCH: {
      title: 'La URL debe pertenecer al mismo origen del sitio seleccionado.',
      hint: 'Usa el mismo protocolo y dominio registrado.',
    },
    INVALID_URL: {
      title: 'URL inválida.',
      hint: 'Ingresa una URL completa comenzando con https:// o http://.',
    },
  },
};

export function translateConsoleApiError(
  lang: ConsoleLang,
  payload: { code?: string; error?: string; hint?: string } | null | undefined,
  fallbackTitle: string,
): { title: string; hint?: string } {
  const code = payload?.code;
  if (code && SEO_ERROR_COPY[lang][code]) {
    return SEO_ERROR_COPY[lang][code];
  }
  const raw = payload?.error?.trim();
  if (raw === 'An active crawl run is already queued or running for this property.') {
    return SEO_ERROR_COPY[lang].ACTIVE_CRAWL_CONFLICT;
  }
  return {
    title: raw || fallbackTitle,
    hint: payload?.hint,
  };
}
