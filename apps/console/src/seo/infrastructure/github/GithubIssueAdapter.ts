export interface CreateGithubIssueInput {
  ownerRepo: string; // e.g. "YesodeDF/Yesode"
  token: string;
  title: string;
  body: string;
  labels?: string[];
}

export interface GithubIssuePort {
  createIssue(input: CreateGithubIssueInput): Promise<{ issueUrl: string; issueNumber: number }>;
}

export class GithubIssueRestAdapter implements GithubIssuePort {
  public async createIssue(
    input: CreateGithubIssueInput,
  ): Promise<{ issueUrl: string; issueNumber: number }> {
    const [owner, repo] = input.ownerRepo.split('/');
    if (!owner || !repo) {
      throw new Error('Invalid ownerRepo format. Expected "owner/repo".');
    }

    const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/issues`, {
      method: 'POST',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${input.token}`,
        'User-Agent': 'Yesode-Search-Intelligence',
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: input.title,
        body: input.body,
        labels: input.labels || ['seo-intelligence'],
      }),
    });

    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`GitHub Issue creation failed (${res.status}): ${txt.slice(0, 200)}`);
    }

    const data = (await res.json()) as { html_url?: string; number?: number };
    if (!data.html_url || !data.number) {
      throw new Error('GitHub Issue response missing html_url or number.');
    }
    return { issueUrl: data.html_url, issueNumber: data.number };
  }
}

export function formatSeoTaskIssueBody(input: {
  taskId: number;
  propertyName: string;
  baseUrl: string;
  affectedUrls: string[];
  evidenceSummary: string;
}): string {
  const urlsBlock =
    input.affectedUrls.length > 0
      ? input.affectedUrls.slice(0, 25).map((u) => `- ${u}`).join('\n')
      : `- ${input.baseUrl}`;
  return [
    `## Yesode Search Intelligence — Task #${input.taskId}`,
    `**Propriedade:** ${input.propertyName} (${input.baseUrl})`,
    '',
    '### Evidência e Diagnóstico',
    input.evidenceSummary,
    '',
    '### URLs Afetadas',
    urlsBlock,
    '',
    '### Critério de Verificação (Fixed → Verified)',
    'Após o deploy, reexecutar o crawler cobrindo 100% das URLs afetadas e confirmar ausência da ocorrência.',
  ].join('\n');
}
