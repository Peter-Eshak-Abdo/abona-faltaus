'use client';

import { useLoading } from './loading-context';
import CopticLoader from '@/components/loading/CopticLoader';

export default function LoadingProvider({ children }: { children: React.ReactNode }) {
  const { loading } = useLoading();

  return (
    <>
      {loading && <CopticLoader fullScreen />}
      {children}
    </>
  );
}

