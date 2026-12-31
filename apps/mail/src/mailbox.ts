export type Folder = 'inbox' | 'requests' | 'sent' | 'drafts' | 'archive' | 'trash';
export type Message = {
  id: string;
  folder: Folder;
  name: string;
  address: string;
  subject: string;
  body: string;
  time: string;
  unread: boolean;
  replyTo?: string;
  outgoing?: boolean;
};

export function pilotAllowed(host: string, development: boolean) {
  return development && (host === '127.0.0.1' || host === 'localhost');
}

export function ensureAddress(raw: string): string | null {
  const address = raw.toLowerCase();
  const [local, domain, ...rest] = address.split('@');
  if (
    rest.length ||
    !domain?.includes('.') ||
    address.length > 254 ||
    local.length > 64 ||
    !/^[a-z0-9_%+-]+(?:\.[a-z0-9_%+-]+)*$/.test(local) ||
    /\s/.test(address)
  )
    return null;
  return domain.split('.').every((part) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(part))
    ? address
    : null;
}

export function fileMessage(messages: Message[], item: Message): Message[] {
  return [item, ...messages.filter((row) => row.id !== item.id)];
}
