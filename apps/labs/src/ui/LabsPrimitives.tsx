import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Info,
  Loader2,
  Lock,
  RefreshCw,
} from 'lucide-react';
import type { SupportedLang } from '@yesode/shared/i18n/routes';
import { Footer, HeaderShell, SeoHead } from '@yesode/shared/ui';

export interface LabsShellProps {
  lang: SupportedLang;
  seo: Omit<React.ComponentProps<typeof SeoHead>, 'lang'>;
  children: React.ReactNode;
  maxWidthClass?: string;
}

export const LabsShell: React.FC<LabsShellProps> = ({
  lang,
  seo,
  children,
  maxWidthClass = 'max-w-6xl',
}) => (
  <div className="min-h-screen flex flex-col bg-[var(--labs-background)] text-[var(--labs-text-primary)]">
    <SeoHead {...seo} lang={lang} />
    <HeaderShell surface="labs" logoTo={`/${lang}`} logoTitle="Yesode Labs" />
    <main id="main" className={`flex-1 pt-28 pb-20 px-4 sm:px-6 lg:px-8 ${maxWidthClass} mx-auto w-full`}>
      {children}
    </main>
    <Footer surface="labs" />
  </div>
);

export type StatusTone = 'success' | 'warning' | 'danger' | 'info';

const TONE_STYLES: Record<StatusTone, { box: string; icon: React.ComponentType<{ className?: string }> }> = {
  success: {
    box: 'border-[var(--labs-success-border)] bg-[var(--labs-success-bg)] text-[var(--labs-success)]',
    icon: CheckCircle2,
  },
  warning: {
    box: 'border-[var(--labs-warning-border)] bg-[var(--labs-warning-bg)] text-[var(--labs-warning)]',
    icon: AlertTriangle,
  },
  danger: {
    box: 'border-[var(--labs-danger-border)] bg-[var(--labs-danger-bg)] text-[var(--labs-danger)]',
    icon: AlertCircle,
  },
  info: {
    box: 'border-[var(--labs-info-border)] bg-[var(--labs-info-bg)] text-[var(--labs-info)]',
    icon: Info,
  },
};

export const StatusIndicator: React.FC<{ tone: StatusTone; label: string }> = ({ tone, label }) => {
  const cfg = TONE_STYLES[tone];
  const Icon = cfg.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${cfg.box}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
};

export const MetricCard: React.FC<{
  label: string;
  value: string | number;
  hint?: string;
  tone?: StatusTone;
}> = ({ label, value, hint, tone }) => {
  const valueClass = tone
    ? tone === 'success'
      ? 'text-[var(--labs-success)]'
      : tone === 'warning'
        ? 'text-[var(--labs-warning)]'
        : tone === 'danger'
          ? 'text-[var(--labs-danger)]'
          : 'text-[var(--labs-info)]'
    : 'text-[var(--labs-text-primary)]';

  return (
    <div className="rounded-[var(--labs-radius-md)] border border-[var(--labs-border)] bg-[var(--labs-surface)] p-4">
      <div className="text-xs font-medium text-[var(--labs-text-secondary)]">{label}</div>
      <div className={`mt-1 text-2xl font-bold tracking-tight ${valueClass}`}>{value}</div>
      {hint && <div className="mt-1 text-xs text-[var(--labs-text-secondary)]">{hint}</div>}
    </div>
  );
};

export const FindingCard: React.FC<{
  title: string;
  severityLabel: string;
  tone: StatusTone;
  explanation: string;
  recommendation: string;
  affectedUrls?: string[];
}> = ({ title, severityLabel, tone, explanation, recommendation, affectedUrls }) => (
  <article className="rounded-[var(--labs-radius-md)] border border-[var(--labs-border)] bg-[var(--labs-surface)] p-4 space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-semibold text-[var(--labs-text-primary)]">{title}</h3>
      <StatusIndicator tone={tone} label={severityLabel} />
    </div>
    <p className="text-sm text-[var(--labs-text-secondary)]">{explanation}</p>
    <p className="text-sm text-[var(--labs-text-primary)]">
      <span className="font-medium">{recommendation}</span>
    </p>
    {affectedUrls && affectedUrls.length > 0 && (
      <div className="pt-1 text-xs font-mono text-[var(--labs-text-secondary)] break-all">
        {affectedUrls.slice(0, 3).join(' · ')}
      </div>
    )}
  </article>
);

export interface ProgressStepItem {
  id: string;
  label: string;
  status: 'done' | 'running' | 'pending' | 'error';
}

export const DiagnosticProgress: React.FC<{ steps: ProgressStepItem[] }> = ({ steps }) => (
  <ol className="space-y-2" aria-live="polite">
    {steps.map((step) => (
      <li
        key={step.id}
        className="flex items-center justify-between rounded-[var(--labs-radius-sm)] border border-[var(--labs-border)] bg-[var(--labs-surface)] px-3.5 py-2.5 text-sm"
      >
        <span className="font-medium text-[var(--labs-text-primary)]">{step.label}</span>
        {step.status === 'done' && <CheckCircle2 className="w-4 h-4 text-[var(--labs-success)]" />}
        {step.status === 'running' && <Loader2 className="w-4 h-4 animate-spin text-[var(--labs-info)]" />}
        {step.status === 'error' && <AlertCircle className="w-4 h-4 text-[var(--labs-danger)]" />}
        {step.status === 'pending' && (
          <span className="text-xs text-[var(--labs-text-secondary)]">...</span>
        )}
      </li>
    ))}
  </ol>
);

export const EmptyState: React.FC<{
  title: string;
  description?: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="rounded-[var(--labs-radius-lg)] border border-dashed border-[var(--labs-border)] bg-[var(--labs-surface)] p-8 text-center space-y-2">
    <p className="font-semibold text-[var(--labs-text-primary)]">{title}</p>
    {description && <p className="text-sm text-[var(--labs-text-secondary)] max-w-md mx-auto">{description}</p>}
    {action && <div className="pt-2">{action}</div>}
  </div>
);

export const ErrorState: React.FC<{
  message: string;
  retryLabel?: string;
  onRetry?: () => void;
}> = ({ message, retryLabel, onRetry }) => (
  <div
    role="alert"
    className="rounded-[var(--labs-radius-md)] border border-[var(--labs-danger-border)] bg-[var(--labs-danger-bg)] p-4 flex flex-wrap items-center justify-between gap-3"
  >
    <div className="flex items-center gap-2 text-sm font-medium text-[var(--labs-danger)]">
      <AlertCircle className="w-4 h-4 shrink-0" />
      <span>{message}</span>
    </div>
    {onRetry && retryLabel && (
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center gap-1.5 rounded-[var(--labs-radius-sm)] border border-[var(--labs-border)] bg-[var(--labs-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--labs-text-primary)] hover:bg-[var(--labs-surface-muted)]"
      >
        <RefreshCw className="w-3.5 h-3.5" />
        <span>{retryLabel}</span>
      </button>
    )}
  </div>
);

export const PrivacyNotice: React.FC<{ text: string }> = ({ text }) => (
  <div className="flex items-center gap-2 rounded-[var(--labs-radius-sm)] border border-[var(--labs-border)] bg-[var(--labs-surface-muted)] px-3.5 py-2.5 text-xs text-[var(--labs-text-secondary)]">
    <Lock className="w-3.5 h-3.5 shrink-0 text-[var(--labs-text-primary)]" aria-hidden="true" />
    <span>{text}</span>
  </div>
);

export const CommercialCTA: React.FC<{
  title: string;
  description: string;
  buttonLabel: string;
  href: string;
}> = ({ title, description, buttonLabel, href }) => (
  <aside className="rounded-[var(--labs-radius-lg)] border border-[var(--labs-border)] bg-[var(--labs-surface)] p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
    <div className="space-y-1 max-w-2xl">
      <h2 className="text-lg font-semibold text-[var(--labs-text-primary)]">{title}</h2>
      <p className="text-sm text-[var(--labs-text-secondary)]">{description}</p>
    </div>
    <a
      href={href}
      className="inline-flex items-center justify-center gap-1.5 shrink-0 rounded-[var(--labs-radius-md)] bg-[var(--labs-brand)] px-4 py-2.5 text-sm font-semibold text-[#000022] hover:opacity-90 transition-opacity"
    >
      <span>{buttonLabel}</span>
      <ArrowUpRight className="w-4 h-4" />
    </a>
  </aside>
);
