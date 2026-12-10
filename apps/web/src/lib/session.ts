'use client';

import { useQuery } from '@tanstack/react-query';
import { sessionKey, useApp } from '../components/providers';

export function useSession() {
  const { api } = useApp();
  return useQuery({
    queryKey: sessionKey,
    queryFn: ({ signal }) => api.currentUser(signal),
    staleTime: 30_000,
    retry: false,
  });
}
