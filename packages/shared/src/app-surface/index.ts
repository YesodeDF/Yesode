export type AppSurfaceId = 'site' | 'labs' | 'console' | 'portal' | 'mail';

export interface AppSurfaceMeta {
  id: AppSurfaceId;
  name: string;
  canonicalHost: string;
  visibility: 'public' | 'private';
}

export const APP_SURFACES: Record<AppSurfaceId, AppSurfaceMeta> = {
  site: {
    id: 'site',
    name: 'Yesode Site',
    canonicalHost: 'yesode.com',
    visibility: 'public',
  },
  labs: {
    id: 'labs',
    name: 'Yesode Labs',
    canonicalHost: 'labs.yesode.com',
    visibility: 'public',
  },
  console: {
    id: 'console',
    name: 'Yesode Console',
    canonicalHost: 'console.yesode.com',
    visibility: 'private',
  },
  mail: {
    id: 'mail',
    name: 'Yesode Mail',
    canonicalHost: 'mail.yesode.com',
    visibility: 'private',
  },
  portal: {
    id: 'portal',
    name: 'Yesode Portal',
    canonicalHost: 'portal.yesode.com',
    visibility: 'private',
  },
};

export function createSurfaceHealthPayload(surface: AppSurfaceId, release?: string) {
  const meta = APP_SURFACES[surface];
  return {
    status: 'ok' as const,
    service: meta.id,
    displayName: meta.name,
    host: meta.canonicalHost,
    release: release || null,
    timestamp: new Date().toISOString(),
  };
}
