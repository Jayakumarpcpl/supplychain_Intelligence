import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { EmptyState } from './ui/EmptyState';
import { ErrorState } from './ui/ErrorState';
import { SkeletonRows } from './ui/Skeleton';

export interface QueryViewProps<T> {
  query: Pick<UseQueryResult<T>, 'data' | 'error' | 'isPending' | 'isError' | 'refetch'>;
  children: (data: T) => ReactNode;
  isEmpty?: (data: T) => boolean;
  emptyTitle?: string;
  emptyMessage?: ReactNode;
  emptyAction?: ReactNode;
  errorTitle?: string;
  loading?: ReactNode;
}

/** Renders the loading, error and empty states of a query, and the content once data is available. */
export function QueryView<T>({ query, children, isEmpty, emptyTitle = 'Nothing to show', emptyMessage, emptyAction, errorTitle, loading }: QueryViewProps<T>) {
  if (query.isPending) return <>{loading ?? <SkeletonRows />}</>;
  if (query.isError || query.data === undefined) return <ErrorState title={errorTitle} error={query.error} onRetry={() => void query.refetch()} />;
  if (isEmpty?.(query.data)) return <EmptyState title={emptyTitle} message={emptyMessage} action={emptyAction} />;
  return <>{children(query.data)}</>;
}
