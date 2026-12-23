import { runValidationBenchmark } from '@/engine';

const ENGINE_VERSION = '1.0.0';

export async function GET(): Promise<Response> {
  const report = runValidationBenchmark();

  return Response.json(
    {
      ...report,
      meta: {
        engineVersion: ENGINE_VERSION,
        executedAt: new Date().toISOString(),
      },
    },
    { status: 200 },
  );
}
