import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import { env } from '../config/env';
import type { AnalysisRequest } from '../services/analysisApi';
import { serverAnalysisApi } from '../services/serverAnalysisApi';

export const MAX_FILE_SIZE = 20_000_000;
const SUPPORTED_EXTENSIONS = ['pdf', 'docx', 'hwpx'];

export type FileProcessingStatus = 'idle' | 'processing' | 'completed' | 'failed';

interface UploadState {
  file: File | null;
  fileStatus: FileProcessingStatus;
  fileError: string | null;
  uploadedReport: { reportId: string; filename: string } | null;
  documentType: string;
  isDragging: boolean;
}

type Action =
  | { type: 'file'; value: File | null }
  | { type: 'fileStatus'; value: FileProcessingStatus }
  | { type: 'uploaded'; value: { reportId: string; filename: string } }
  | { type: 'fileError'; value: string | null }
  | { type: 'documentType'; value: string }
  | { type: 'drag'; value: boolean };

const initialState: UploadState = {
  file: null,
  fileStatus: 'idle',
  fileError: null,
  uploadedReport: null,
  documentType: '계획 보고서',
  isDragging: false,
};

function reducer(state: UploadState, action: Action): UploadState {
  switch (action.type) {
    case 'file':
      return {
        ...state,
        file: action.value,
        fileStatus: action.value ? 'processing' : 'idle',
        fileError: null,
        uploadedReport: null,
      };
    case 'fileStatus':
      return { ...state, fileStatus: action.value };
    case 'uploaded':
      return { ...state, fileStatus: 'completed', uploadedReport: action.value, fileError: null };
    case 'fileError':
      return { ...state, fileError: action.value, fileStatus: action.value ? 'failed' : 'idle' };
    case 'documentType':
      return { ...state, documentType: action.value };
    case 'drag':
      return { ...state, isDragging: action.value };
  }
}

export function validateFile(file: File): string | null {
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (!extension || !SUPPORTED_EXTENSIONS.includes(extension)) {
    return '지원하지 않는 파일 형식입니다. HWPX, DOCX, PDF 파일을 선택해 주세요.';
  }
  if (file.size > MAX_FILE_SIZE) {
    return '파일 용량이 20MB를 초과했습니다. 제한 기준에 맞는 파일을 다시 업로드해 주세요.';
  }
  return null;
}

export function createAnalysisRequest(state: UploadState): AnalysisRequest {
  if (!state.file) throw new Error('분석할 파일을 선택해 주세요.');
  return {
    file: state.file,
    documentType: state.documentType,
  };
}

export function useDocumentUpload() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const processingTimer = useRef<number | null>(null);
  const uploadController = useRef<AbortController | null>(null);
  const uploadGeneration = useRef(0);

  useEffect(
    () => () => {
      if (processingTimer.current) window.clearTimeout(processingTimer.current);
      uploadController.current?.abort();
    },
    [],
  );

  const uploadFile = useCallback((file: File, documentType: string) => {
    const generation = ++uploadGeneration.current;
    uploadController.current?.abort();
    const controller = new AbortController();
    uploadController.current = controller;
    dispatch({ type: 'fileStatus', value: 'processing' });
    void serverAnalysisApi
      .upload({ file, documentType }, controller.signal)
      .then(({ reportId, filename }) => {
        if (uploadGeneration.current === generation)
          dispatch({ type: 'uploaded', value: { reportId, filename } });
      })
      .catch((error: unknown) => {
        if (uploadGeneration.current === generation && !controller.signal.aborted)
          dispatch({
            type: 'fileError',
            value: error instanceof Error ? error.message : '문서를 업로드하지 못했습니다.',
          });
      });
  }, []);

  const selectFile = useCallback(
    (files: FileList | null) => {
      const file = files?.[0];
      if (!file) return;

      if (processingTimer.current) window.clearTimeout(processingTimer.current);
      uploadController.current?.abort();
      uploadGeneration.current += 1;
      const error = validateFile(file);
      if (error) {
        dispatch({ type: 'file', value: null });
        dispatch({ type: 'fileError', value: error });
        return;
      }

      dispatch({ type: 'file', value: file });
      if (env.hasApiCapability('analysis')) uploadFile(file, state.documentType);
      else
        processingTimer.current = window.setTimeout(() => {
          dispatch({ type: 'fileStatus', value: 'completed' });
        }, 0);
    },
    [state.documentType, uploadFile],
  );

  const removeFile = useCallback(() => {
    if (processingTimer.current) window.clearTimeout(processingTimer.current);
    uploadGeneration.current += 1;
    uploadController.current?.abort();
    dispatch({ type: 'file', value: null });
  }, []);

  const retryUpload = useCallback(() => {
    if (state.file && env.hasApiCapability('analysis')) uploadFile(state.file, state.documentType);
  }, [state.file, state.documentType, uploadFile]);

  const isValid = useMemo(
    () =>
      Boolean(
        state.file &&
        state.fileStatus === 'completed' &&
        (!env.hasApiCapability('analysis') || state.uploadedReport),
      ),
    [state.file, state.fileStatus, state.uploadedReport],
  );

  const createRequest = useCallback(() => createAnalysisRequest(state), [state]);

  return { state, dispatch, selectFile, removeFile, retryUpload, isValid, createRequest };
}
