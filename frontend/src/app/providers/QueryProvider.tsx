import React, { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { invalidateTodoQueries } from '../../entities/todo/api/todoQueries.ts';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // 5 minutes
      gcTime: 30 * 60 * 1000,    // 30 minutes
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export const QueryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  useEffect(() => {
    const handleTodoInvalidate = () => {
      invalidateTodoQueries(queryClient);
    };
    const handleQueryClear = () => {
      queryClient.clear();
    };
    window.addEventListener('np:todo-invalidate', handleTodoInvalidate);
    window.addEventListener('np:query-clear', handleQueryClear);
    return () => {
      window.removeEventListener('np:todo-invalidate', handleTodoInvalidate);
      window.removeEventListener('np:query-clear', handleQueryClear);
    };
  }, []);

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
};
