export interface RequestSignerPort {
  getServiceSecret(serviceSlug: string): string | null;
  signOutgoingHeaders(
    serviceSlug: string,
    secret: string,
    body?: string,
  ): Record<string, string>;
}
