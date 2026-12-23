import { LabRadarWorkspace } from '@/components/LabRadarWorkspace';
import { Suspense } from 'react';

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 font-mono text-xs text-slate-400">
          LabRadar yükleniyor...
        </div>
      }
    >
      <LabRadarWorkspace />
    </Suspense>
  );
}
