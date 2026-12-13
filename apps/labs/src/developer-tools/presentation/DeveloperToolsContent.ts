import type { SupportedLang } from '../../../../../packages/shared/src/i18n/SiteRoutes.ts';

export const DEVELOPER_TOOL_SLUGS = [
  'qr-code-generator',
  'base-encoder',
  'uuid-generator',
  'regex-tester',
] as const;

export type DeveloperToolSlug = (typeof DEVELOPER_TOOL_SLUGS)[number];

export interface DeveloperToolCopy {
  heading: string;
  title: string;
  description: string;
  instructions: string;
  limits: string;
}

export const DEVELOPER_TOOLS_CONTENT: Record<DeveloperToolSlug, Record<SupportedLang, DeveloperToolCopy>> = {
  'qr-code-generator': {
    pt: {
      heading: 'Gerador de QR Code online',
      title: 'Gerador de QR Code Online (SVG e PNG) | Yesode Labs',
      description: 'Gere QR Codes estáticos para links, textos e credenciais no navegador em SVG ou PNG. Gratuito e sem envio de dados.',
      instructions: 'Digite o link ou texto, escolha o nível de correção de erro e o tamanho. Exporte em SVG vetorial ou PNG.',
      limits: 'Processamento 100% local no navegador. Limite de 2.048 caracteres por QR Code.',
    },
    en: {
      heading: 'QR Code generator',
      title: 'Online QR Code Generator (SVG & PNG) | Yesode Labs',
      description: 'Generate static QR codes for URLs and text locally in your browser as SVG or PNG. Free and private.',
      instructions: 'Enter your URL or text, choose error correction level and size, then export as vector SVG or PNG.',
      limits: 'Runs 100% locally in your browser. Limit of 2,048 characters per QR code.',
    },
    es: {
      heading: 'Generador de códigos QR online',
      title: 'Generador de Códigos QR Online (SVG/PNG) | Yesode Labs',
      description: 'Genera códigos QR estáticos para enlaces y texto en tu navegador en SVG o PNG. Gratis y sin enviar datos.',
      instructions: 'Escribe el enlace o texto, elige el nivel de corrección de errores y tamaño, y descarga en SVG o PNG.',
      limits: 'Procesamiento 100% local en el navegador. Límite de 2.048 caracteres por código QR.',
    },
  },
  'base-encoder': {
    pt: {
      heading: 'Codificador e decodificador Base64',
      title: 'Codificar e Decodificar Base64 UTF-8 | Yesode Labs',
      description: 'Converta texto UTF-8 para Base64 ou Base64URL e decodifique payloads com validação local no navegador.',
      instructions: 'Cole o texto ou payload Base64, marque Base64URL se necessário para tokens web e execute localmente.',
      limits: 'Execução local sem envio ao servidor. Limite de 500 mil caracteres.',
    },
    en: {
      heading: 'Base64 encoder and decoder',
      title: 'Base64 & Base64URL Encoder / Decoder | Yesode Labs',
      description: 'Encode UTF-8 text to Base64 or Base64URL and decode payloads locally in your browser with validation.',
      instructions: 'Paste text or a Base64 payload, toggle Base64URL for web tokens if needed, and convert locally.',
      limits: 'Runs locally without server uploads. Limit of 500,000 characters.',
    },
    es: {
      heading: 'Codificador y decodificador Base64',
      title: 'Codificar y Decodificar Base64 UTF-8 | Yesode Labs',
      description: 'Convierte texto UTF-8 a Base64 o Base64URL y decodifica cargas útiles localmente en tu navegador.',
      instructions: 'Pega el texto o carga Base64, activa Base64URL para tokens web si hace falta y convierte localmente.',
      limits: 'Ejecución local sin envíos al servidor. Límite de 500.000 caracteres.',
    },
  },
  'uuid-generator': {
    pt: {
      heading: 'Gerador de UUID v4 e tokens',
      title: 'Gerador de UUID v4 e Tokens Aleatórios | Yesode Labs',
      description: 'Gere identificadores UUID v4, hexadecimais e tokens Base64URL usando Web Crypto localmente no navegador.',
      instructions: 'Escolha o formato e a quantidade (1 a 100) para gerar chaves de idempotência, correlação ou testes.',
      limits: 'Usa window.crypto no navegador; nenhum identificador gerado é armazenado ou transmitido.',
    },
    en: {
      heading: 'UUID v4 and token generator',
      title: 'UUID v4 & Random Token Generator | Yesode Labs',
      description: 'Generate UUID v4 identifiers, 32-char hex IDs and Base64URL tokens locally using Web Crypto.',
      instructions: 'Select the format and batch size (1 to 100) for idempotency keys, correlation IDs or test fixtures.',
      limits: 'Uses browser Web Crypto; generated identifiers are never stored or transmitted.',
    },
    es: {
      heading: 'Generador de UUID v4 y tokens',
      title: 'Generador de UUID v4 y Tokens Aleatorios | Yesode Labs',
      description: 'Genera identificadores UUID v4, hexadecimales y tokens Base64URL localmente con Web Crypto.',
      instructions: 'Elige el formato y la cantidad (1 a 100) para claves de idempotencia, correlación o pruebas.',
      limits: 'Usa Web Crypto en el navegador; los identificadores generados nunca se almacenan ni envían.',
    },
  },
  'regex-tester': {
    pt: {
      heading: 'Testador de expressões regulares (Regex)',
      title: 'Testador de Regex Online com Grupos | Yesode Labs',
      description: 'Teste expressões regulares JavaScript com flags, grupos de captura e proteção contra ReDoS no navegador.',
      instructions: 'Informe o padrão, selecione as flags (g, i, m, s, u) e insira o texto para inspecionar capturas.',
      limits: 'Execução local com bloqueio de quantificadores aninhados, limite de 50 mil caracteres e 500 ocorrências.',
    },
    en: {
      heading: 'Regular expression (Regex) tester',
      title: 'Online Regex Tester with Capture Groups | Yesode Labs',
      description: 'Test JavaScript regular expressions with flags, capture groups and ReDoS guard locally in your browser.',
      instructions: 'Enter your pattern, toggle flags (g, i, m, s, u) and provide sample text to inspect matches.',
      limits: 'Runs locally with nested-quantifier ReDoS guard, 50,000 char input cap and 500 match limit.',
    },
    es: {
      heading: 'Probador de expresiones regulares (Regex)',
      title: 'Probador de Regex Online con Grupos | Yesode Labs',
      description: 'Prueba expresiones regulares JavaScript con flags, grupos de captura y protección ReDoS en tu navegador.',
      instructions: 'Introduce el patrón, selecciona las flags (g, i, m, s, u) y el texto de prueba para ver coincidencias.',
      limits: 'Ejecución local con bloqueo de cuantificadores anidados, límite de 50 mil caracteres y 500 coincidencias.',
    },
  },
};
