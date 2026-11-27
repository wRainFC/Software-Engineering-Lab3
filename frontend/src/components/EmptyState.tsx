import type {ReactNode} from 'react';

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="editorial-card flex flex-col items-center justify-center text-center py-12 px-6">
      {icon && (
        <div className="w-11 h-11 rounded-2xl bg-parchment text-ink-secondary flex items-center justify-center mb-3">
          {icon}
        </div>
      )}
      <p className="text-sm font-medium text-ink">{title}</p>
      {description && <p className="text-xs text-ink-muted mt-1 max-w-sm">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function PageSkeleton({cards = 3}: {cards?: number}) {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="h-12 rounded-2xl bg-parchment/80 w-1/3" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {Array.from({length: cards}).map((_, i) => (
          <div key={i} className="h-36 rounded-2xl bg-parchment/70 border border-stone-subtle" />
        ))}
      </div>
    </div>
  );
}
