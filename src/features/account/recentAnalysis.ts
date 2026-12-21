export type RecentAnalysis = {
  id: string;
  status: 'analyzing' | 'result';
  filename?: string;
  reportId?: string;
};

export type AnalysisRecord = {
  reportId?: string;
  analysisId?: string;
  id: string;
  title: string;
  filename: string;
  completedAt: string;
  displayTitle?: string;
};

const STORAGE_KEY = 'bareum:recent-analysis';
const RECORDS_KEY = 'bareum:analysis-records';
const DEMO_RECORDS_KEY = 'bareum:analysis-records-demo-created';
export const RECENT_ANALYSIS_EVENT = 'bareum:recent-analysis-changed';

export function clearAnalysisSession() {
  sessionStorage.removeItem(STORAGE_KEY);
  sessionStorage.removeItem(RECORDS_KEY);
  sessionStorage.removeItem(DEMO_RECORDS_KEY);
  window.dispatchEvent(new Event(RECENT_ANALYSIS_EVENT));
}

export function getRecentAnalysis(): RecentAnalysis | null {
  try {
    const value = sessionStorage.getItem(STORAGE_KEY);
    if (!value) return null;
    const parsed = JSON.parse(value) as Partial<RecentAnalysis>;
    if (
      typeof parsed.id !== 'string' ||
      (parsed.status !== 'analyzing' && parsed.status !== 'result')
    )
      return null;
    return parsed as RecentAnalysis;
  } catch {
    return null;
  }
}

export function setRecentAnalysis(value: RecentAnalysis) {
  const previous = getRecentAnalysis();
  sessionStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(previous?.id === value.id ? { ...previous, ...value } : value),
  );
  window.dispatchEvent(new Event(RECENT_ANALYSIS_EVENT));
}

export function getAnalysisRecords(): AnalysisRecord[] {
  try {
    const value = sessionStorage.getItem(RECORDS_KEY);
    const parsed: unknown = value ? JSON.parse(value) : [];
    if (!Array.isArray(parsed)) return [];
    const records = parsed.filter(
      (record): record is AnalysisRecord =>
        typeof record === 'object' &&
        record !== null &&
        typeof record.id === 'string' &&
        typeof record.title === 'string' &&
        typeof record.filename === 'string' &&
        typeof record.completedAt === 'string',
    );
    const namedRecords = nameAnalysisRecords(records);
    if (namedRecords.some((record, index) => record.displayTitle !== records[index].displayTitle))
      sessionStorage.setItem(RECORDS_KEY, JSON.stringify(namedRecords));
    return namedRecords;
  } catch {
    return [];
  }
}

export function ensureAnalysisHistoryDemo() {
  const existingRecords = getAnalysisRecords();
  if (existingRecords.some((record) => record.id.startsWith('saved-report-demo-'))) {
    saveAnalysisRecords(
      existingRecords.map((record) =>
        record.id.startsWith('saved-report-demo-')
          ? {
              ...record,
              title: '갯벌축제 계획 보고서',
              filename: '갯벌축제 계획 보고서.pdf',
              displayTitle: undefined,
            }
          : record,
      ),
    );
    return;
  }
  if (sessionStorage.getItem(DEMO_RECORDS_KEY)) return;
  sessionStorage.setItem(DEMO_RECORDS_KEY, 'true');
  if (existingRecords.length) return;
  const demoRecords: AnalysisRecord[] = [
    {
      id: 'saved-report-demo-3',
      title: '갯벌축제 계획 보고서',
      filename: '갯벌축제 계획 보고서.pdf',
      completedAt: '2026-09-24T06:20:00.000Z',
    },
    {
      id: 'saved-report-demo-2',
      title: '갯벌축제 계획 보고서',
      filename: '갯벌축제 계획 보고서.pdf',
      completedAt: '2026-09-23T02:40:00.000Z',
    },
    {
      id: 'saved-report-demo-1',
      title: '갯벌축제 계획 보고서',
      filename: '갯벌축제 계획 보고서.pdf',
      completedAt: '2026-09-21T01:10:00.000Z',
    },
  ];
  saveAnalysisRecords(demoRecords);
}

export function completeAnalysis(record: AnalysisRecord) {
  const existing = getAnalysisRecords();
  if (existing.some((item) => item.id === record.id)) return;
  const namedRecord = nameAnalysisRecords([...existing, record]).find(
    (item) => item.id === record.id,
  );
  if (!namedRecord) return;
  sessionStorage.setItem(RECORDS_KEY, JSON.stringify([namedRecord, ...existing]));
  setRecentAnalysis({ id: record.id, status: 'result' });
  window.dispatchEvent(new Event(RECENT_ANALYSIS_EVENT));
}

export function getReportDisplayName(filename: string) {
  return filename.replace(/\.(?:pdf|hwp|hwpx|doc|docx|txt)$/i, '');
}

function nameAnalysisRecords(records: AnalysisRecord[]) {
  const usedNames = new Set<string>();
  const nextSuffix = new Map<string, number>();
  const namedRecords = [...records];
  const oldestFirst = namedRecords
    .map((record, index) => ({ record, index }))
    .sort(
      (a, b) =>
        Date.parse(a.record.completedAt) - Date.parse(b.record.completedAt) || a.index - b.index,
    );

  for (const { record, index } of oldestFirst) {
    const baseName =
      getReportDisplayName(record.title).trim() ||
      getReportDisplayName(record.filename).trim() ||
      '분석 보고서';
    let displayTitle = record.displayTitle?.trim();
    if (displayTitle && !usedNames.has(displayTitle)) {
      const suffixText =
        displayTitle.startsWith(`${baseName} (`) && displayTitle.endsWith(')')
          ? displayTitle.slice(baseName.length + 2, -1)
          : '';
      const suffix = displayTitle === baseName ? 0 : Number(suffixText);
      if (displayTitle === baseName || (suffixText && Number.isInteger(suffix) && suffix > 0)) {
        nextSuffix.set(baseName, Math.max(nextSuffix.get(baseName) ?? 0, suffix + 1));
      }
    } else {
      let suffix = nextSuffix.get(baseName) ?? 0;
      displayTitle = suffix === 0 ? baseName : `${baseName} (${suffix})`;
      while (usedNames.has(displayTitle)) {
        suffix += 1;
        displayTitle = `${baseName} (${suffix})`;
      }
      nextSuffix.set(baseName, suffix + 1);
    }
    usedNames.add(displayTitle);
    if (record.displayTitle !== displayTitle) {
      namedRecords[index] = { ...record, displayTitle };
    }
  }
  return namedRecords;
}

function saveAnalysisRecords(records: AnalysisRecord[]) {
  sessionStorage.setItem(RECORDS_KEY, JSON.stringify(records));
  window.dispatchEvent(new Event(RECENT_ANALYSIS_EVENT));
}

export function deleteAnalysisRecord(id: string) {
  saveAnalysisRecords(getAnalysisRecords().filter((record) => record.id !== id));
}

export function isAnalysisCompleted(id: string) {
  return getAnalysisRecords().some((record) => record.id === id);
}
