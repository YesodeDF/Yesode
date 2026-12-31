export function MessageListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="skeleton-list" role="status" aria-label="Carregando mensagens">
      {Array.from({ length: rows }).map((_, i) => (
        <div className="skeleton-row" key={i} aria-hidden="true">
          <span className="sk sk-avatar" />
          <span className="skeleton-lines">
            <span className="skeleton-top">
              <span className="sk sk-line sk-w-45" />
              <span className="sk sk-line sk-w-15" />
            </span>
            <span className="sk sk-line sk-w-80" />
            <span className="sk sk-line sk-w-60" />
          </span>
        </div>
      ))}
    </div>
  );
}

export function MessageDetailSkeleton() {
  return (
    <div className="skeleton-detail" role="status" aria-label="Carregando conteúdo">
      <div className="sk sk-title sk-w-65" />
      <div className="skeleton-meta">
        <span className="sk sk-avatar sk-avatar-lg" />
        <span className="skeleton-lines">
          <span className="sk sk-line sk-w-35" />
          <span className="sk sk-line sk-w-25" />
        </span>
      </div>
      <div className="skeleton-body">
        <span className="sk sk-line sk-w-100" />
        <span className="sk sk-line sk-w-95" />
        <span className="sk sk-line sk-w-90" />
        <span className="sk sk-line sk-w-75" />
        <span className="sk sk-line sk-w-45" />
      </div>
    </div>
  );
}

export function ShellSkeleton() {
  return (
    <div className="shell shell-loading" aria-busy="true" aria-label="Verificando sessão">
      <nav aria-hidden="true" className="sidebar-skeleton">
        <div className="sk sk-dark sk-brand" />
        <div className="sk sk-dark sk-cta" />
        {Array.from({ length: 5 }).map((_, i) => (
          <div className="sk sk-dark sk-nav-item" key={i} />
        ))}
        <div className="sk sk-dark sk-footer" />
      </nav>
      <section className="messages" aria-hidden="true">
        <header className="list-header">
          <div className="sk sk-title sk-w-40" />
        </header>
        <div className="search-wrap">
          <div className="sk sk-search" />
        </div>
        <MessageListSkeleton rows={6} />
      </section>
      <main aria-hidden="true">
        <header className="tools">
          <div className="sk sk-pill" />
          <div className="sk sk-pill" />
          <div className="sk sk-pill" />
        </header>
        <MessageDetailSkeleton />
      </main>
    </div>
  );
}
