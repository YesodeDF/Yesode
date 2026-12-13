import type { SupportedLang } from '../../../../packages/shared/src/i18n/SiteRoutes.ts';

import { PRODUCT_SLUGS } from './ProductDiscovery.ts';
import { DEVELOPER_TOOL_SLUGS } from '../developer-tools/presentation/DeveloperToolsContent.ts';

export const LABS_BASE_URL = 'https://labs.yesode.com';

export const MEDIA_SEARCH_SLUGS = ['youtube-video-downloader', 'instagram-video-downloader'] as const;
export type MediaSearchSlug = (typeof MEDIA_SEARCH_SLUGS)[number];

export const LABS_PUBLIC_SLUGS = [
  '', 'pix', 'media', 'sticker', 'observatory', 'idempotency', 'outbox', ...MEDIA_SEARCH_SLUGS, ...PRODUCT_SLUGS, 'json-formatter', ...DEVELOPER_TOOL_SLUGS,
] as const;

export type MediaSearchContent = {
  heading: string;
  title: string;
  description: string;
  instructions: string;
  limitations: string;
  alternative: string;
  wrongPlatform: string;
};

type MediaSearchPage = {
  platform: 'youtube' | 'instagram';
  content: Record<SupportedLang, MediaSearchContent>;
};

export const MEDIA_SEARCH_PAGES: Record<MediaSearchSlug, MediaSearchPage> = {
  'youtube-video-downloader': {
    platform: 'youtube',
    content: {
      pt: {
        heading: 'Baixar vídeo do YouTube online',
        title: 'Baixar vídeo do YouTube online | Yesode Labs',
        description: 'Consulte formatos para baixar seus vídeos do YouTube ou mídias com download permitido. Ferramenta online gratuita e sem cadastro.',
        instructions: 'Copie o endereço do vídeo ou Short, cole no campo abaixo e adicione à fila. Confira os formatos antes de solicitar o arquivo.',
        limitations: 'Nem todo vídeo pode ser baixado. A disponibilidade depende da origem, do formato e das permissões. Não use a ferramenta para contornar restrições de acesso ou direitos autorais.',
        alternative: 'Para vídeos publicados por você, o YouTube Studio oferece uma opção oficial de download. Para assistir offline, verifique os recursos oficiais do YouTube.',
        wrongPlatform: 'Insira um link do YouTube nesta ferramenta.',
      },
      en: {
        heading: 'YouTube video downloader',
        title: 'YouTube Video Downloader Online | Yesode Labs',
        description: 'Check a YouTube link and available formats for your own videos or media permitted for download. No account required.',
        instructions: 'Copy the video or Short URL, paste it below and add it to the queue. Review the available formats before requesting a file.',
        limitations: 'Not every video can be downloaded. Availability depends on the source, format and permissions. Do not use this tool to bypass access restrictions or copyright.',
        alternative: 'For your own uploads, YouTube Studio offers an official download option. For offline viewing, check the official YouTube features.',
        wrongPlatform: 'Enter a YouTube link for this tool.',
      },
      es: {
        heading: 'Descargar videos de YouTube online',
        title: 'Descargar videos de YouTube online | Yesode Labs',
        description: 'Consulta un enlace de YouTube y los formatos disponibles para guardar videos propios o con descarga permitida. Sin registro.',
        instructions: 'Copia la URL del video o Short, pégala abajo y añádela a la cola. Revisa los formatos antes de solicitar el archivo.',
        limitations: 'No todos los videos se pueden descargar. La disponibilidad depende del origen, formato y permisos. No uses esta herramienta para eludir restricciones de acceso o derechos de autor.',
        alternative: 'Para tus propios videos, YouTube Studio ofrece una opción oficial de descarga. Para ver sin conexión, consulta las funciones oficiales de YouTube.',
        wrongPlatform: 'Introduce un enlace de YouTube en esta herramienta.',
      },
    },
  },
  'instagram-video-downloader': {
    platform: 'instagram',
    content: {
      pt: {
        heading: 'Baixar vídeo e Reels do Instagram',
        title: 'Baixar vídeo do Instagram e Reels online | Yesode Labs',
        description: 'Consulte links de vídeos e Reels do Instagram para verificar a disponibilidade de download autorizado. Sem cadastro.',
        instructions: 'No Instagram, copie o link do Reel ou da publicação de vídeo e cole abaixo. Adicione à fila e confira se o arquivo está disponível.',
        limitations: 'Publicações privadas, conteúdos removidos ou mídias indisponíveis podem não funcionar. Um perfil público não significa autorização para copiar ou redistribuir o conteúdo.',
        alternative: 'Para guardar seu próprio conteúdo, consulte as opções de download e exportação de dados oferecidas pelo Instagram.',
        wrongPlatform: 'Insira um link do Instagram nesta ferramenta.',
      },
      en: {
        heading: 'Instagram video and Reels downloader',
        title: 'Instagram Video & Reels Downloader | Yesode Labs',
        description: 'Check Instagram video and Reel links for authorized download availability. Online tool with no account required.',
        instructions: 'Copy a Reel or video post link in Instagram and paste it below. Add it to the queue and check whether the file is available.',
        limitations: 'Private posts, removed content and unavailable media may not work. A public profile does not grant permission to copy or redistribute content.',
        alternative: 'To save your own content, check the download and data export options provided by Instagram.',
        wrongPlatform: 'Enter an Instagram link for this tool.',
      },
      es: {
        heading: 'Descargar videos y Reels de Instagram',
        title: 'Descargar videos y Reels de Instagram | Yesode Labs',
        description: 'Consulta enlaces de videos y Reels de Instagram para comprobar la disponibilidad de descarga autorizada. Sin registro.',
        instructions: 'Copia el enlace del Reel o publicación de video en Instagram y pégalo abajo. Añádelo a la cola y comprueba si el archivo está disponible.',
        limitations: 'Las publicaciones privadas, eliminadas o no disponibles pueden no funcionar. Un perfil público no concede permiso para copiar o redistribuir contenido.',
        alternative: 'Para guardar tu propio contenido, consulta las opciones de descarga y exportación de datos de Instagram.',
        wrongPlatform: 'Introduce un enlace de Instagram en esta herramienta.',
      },
    },
  },
};

export function getLabsPath(lang: SupportedLang, slug: (typeof LABS_PUBLIC_SLUGS)[number] = ''): string {
  return `/${lang}${slug ? `/${slug}` : ''}`;
}

export function getLabsAlternates(slug: (typeof LABS_PUBLIC_SLUGS)[number] = '') {
  const url = (lang: SupportedLang) => LABS_BASE_URL + getLabsPath(lang, slug);
  return [
    { hreflang: 'pt-BR', href: url('pt') },
    { hreflang: 'pt', href: url('pt') },
    { hreflang: 'en', href: url('en') },
    { hreflang: 'es', href: url('es') },
    { hreflang: 'x-default', href: url('pt') },
  ];
}
