const uuid = '[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}';
const domain = '[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+';
const routes = [
  [/^\/api\/auth\/(login|callback|session)$/, ['GET']],
  [/^\/api\/auth\/logout$/, ['POST']],
  [/^\/api\/public\/access-request$/, ['POST']],
  [/^\/api\/mail\/messages$/, ['GET']],
  [new RegExp('^/api/mail/messages/' + uuid + '$'), ['GET', 'PATCH']],
  [new RegExp('^/api/mail/drafts/' + uuid + '$'), ['GET', 'PUT', 'DELETE']],
  [/^\/api\/mail\/drafts$/, ['GET']],
  [/^\/api\/mail\/send$/, ['POST']],
  [/^\/api\/mail\/contacts$/, ['POST', 'DELETE']],
  [/^\/api\/mail\/domain-policies$/, ['GET']],
  [new RegExp('^/api/mail/domain-policies/' + domain + '$'), ['PUT']],
];

export function allowsRequest(path, method) {
  return routes.some(([pattern, methods]) => pattern.test(path) && methods.includes(method));
}
