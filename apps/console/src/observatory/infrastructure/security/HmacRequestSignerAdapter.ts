import type { RequestSignerPort } from '../../application/ports/RequestSignerPort.ts';
import { HmacRequestVerifier } from './HmacRequestVerifier.ts';

type ServiceSlugArg = Parameters<typeof HmacRequestVerifier.getServiceSecret>[0];

export class HmacRequestSignerAdapter implements RequestSignerPort {
  public getServiceSecret(serviceSlug: string): string | null {
    return HmacRequestVerifier.getServiceSecret(serviceSlug as ServiceSlugArg);
  }

  public signOutgoingHeaders(
    serviceSlug: string,
    secret: string,
    body = '',
  ): Record<string, string> {
    return HmacRequestVerifier.signOutgoingHeaders(serviceSlug as ServiceSlugArg, secret, body);
  }
}
