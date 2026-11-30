let inFlightRefresh: Promise<boolean> | null = null;

async function refreshAdminSession(): Promise<boolean> {
  if (!inFlightRefresh) {
    inFlightRefresh = (async () => {
      try {
        const res = await fetch('/api/observatory/admin?action=refresh', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'X-Requested-With': 'yesode-admin',
          },
        });
        return res.ok;
      } catch {
        return false;
      } finally {
        inFlightRefresh = null;
      }
    })();
  }
  return inFlightRefresh;
}

export async function adminFetch(
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('X-Requested-With')) {
    headers.set('X-Requested-With', 'yesode-admin');
  }

  const firstRes = await fetch(input, {
    ...init,
    credentials: 'include',
    headers,
  });

  if (firstRes.status !== 401) {
    return firstRes;
  }

  const refreshed = await refreshAdminSession();
  if (!refreshed) {
    return firstRes;
  }

  return fetch(input, {
    ...init,
    credentials: 'include',
    headers,
  });
}
