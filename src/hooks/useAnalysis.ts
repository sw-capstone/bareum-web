import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { env } from '../config/env';
import type { AnalysisProgress } from '../services/contracts';
import { analysisApi, type AnalysisRequest } from '../services/analysisApi';

export const analysisKeys = {
  all: ['analyses'] as const,
  progress: (id: string) => [...analysisKeys.all, id, 'progress'] as const,
  result: (id: string) => [...analysisKeys.all, id, 'result'] as const,
};

export function removeAnalysisCache(queryClient: QueryClient, analysisId: string) {
  queryClient.removeQueries({ queryKey: analysisKeys.progress(analysisId), exact: true });
  queryClient.removeQueries({ queryKey: analysisKeys.result(analysisId), exact: true });
}

export function useStartAnalysis() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: AnalysisRequest) => analysisApi.start(input),
    onSuccess: ({ analysisId }) => removeAnalysisCache(queryClient, analysisId),
  });
}

export function useAnalysisProgress(id: string) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: analysisKeys.progress(id),
    queryFn: async ({ signal }) => {
      const previous = queryClient.getQueryData<AnalysisProgress>(analysisKeys.progress(id));
      const next = await analysisApi.getProgress(id, signal, previous?.version);
      if (!next && !previous) throw new Error('분석 상태를 다시 조회해 주세요.');
      return next ?? previous!;
    },
    enabled: Boolean(id),
    refetchInterval: (query) =>
      ['completed', 'partial_failed', 'failed', 'canceled', 'report_failed'].includes(
        query.state.data?.status ?? '',
      )
        ? false
        : env.hasApiCapability('analysis')
          ? 1
          : 500,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: false,
    retry: 2,
  });
}

export function useCancelAnalysis() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => analysisApi.cancel(id),
    onSuccess: (_, id) => queryClient.invalidateQueries({ queryKey: analysisKeys.progress(id) }),
  });
}

export function useRetryAnalysis() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => analysisApi.retry(id),
    onSuccess: ({ analysisId }) => removeAnalysisCache(queryClient, analysisId),
  });
}

export function useAnalysisResult(id: string) {
  return useQuery({
    queryKey: analysisKeys.result(id),
    queryFn: ({ signal }) => analysisApi.getResult(id, signal),
    enabled: Boolean(id),
    staleTime: 5 * 60 * 1000,
  });
}
