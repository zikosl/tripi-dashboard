import type { ReactNode } from 'react';
import { IoAlertCircleOutline, IoRefreshOutline } from 'react-icons/io5';

export function PageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <header className="page-header ds-page-header">
      <div>
        {eyebrow && <span className="section-kicker">{eyebrow}</span>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action && <div className="page-header-action">{action}</div>}
    </header>
  );
}

export function MetricCard({
  label,
  value,
  icon,
  detail,
}: {
  label: ReactNode;
  value: ReactNode;
  icon?: ReactNode;
  detail?: ReactNode;
}) {
  return (
    <article className="card metric-card ds-metric-card">
      <div className="metric-heading">
        <span className="muted">{label}</span>
        {icon && <span className="metric-icon" aria-hidden="true">{icon}</span>}
      </div>
      <strong className="metric">{value}</strong>
      {detail && <span className="metric-detail">{detail}</span>}
    </article>
  );
}

export function LoadingState({ label }: { label: ReactNode }) {
  return (
    <div className="state-panel loading-state" aria-busy="true" aria-live="polite">
      <span className="spinner large" aria-hidden="true" />
      <p>{label}</p>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  icon,
  action,
  error = false,
}: {
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  error?: boolean;
}) {
  return (
    <div className={`empty-state state-panel${error ? ' is-error' : ''}`} role={error ? 'alert' : 'status'}>
      <span className="state-icon" aria-hidden="true">{icon ?? <IoAlertCircleOutline />}</span>
      <strong>{title}</strong>
      {description && <p>{description}</p>}
      {action}
    </div>
  );
}

export function RetryButton({ label, onClick }: { label: ReactNode; onClick: () => void }) {
  return <button className="secondary-action" onClick={onClick} type="button"><IoRefreshOutline aria-hidden="true" />{label}</button>;
}

export function StatusBadge({ value, label }: { value: unknown; label?: ReactNode }) {
  const status = String(value ?? 'unknown').toLowerCase().replaceAll('_', '-');
  return <span className={`badge status-badge status-${status}`}>{label ?? String(value ?? '—')}</span>;
}

export function DataTable({
  headers,
  rows,
  emptyLabel,
  caption,
}: {
  headers: ReactNode[];
  rows: ReactNode[][];
  emptyLabel: ReactNode;
  caption?: string;
}) {
  return (
    <div className="card table-card ds-data-table">
      <div className="table-scroll">
        <table>
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead><tr>{headers.map((header, index) => <th key={index} scope="col">{header}</th>)}</tr></thead>
          <tbody>
            {rows.length ? rows.map((row, rowIndex) => (
              <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}</tr>
            )) : <tr><td className="table-empty" colSpan={headers.length}>{emptyLabel}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
