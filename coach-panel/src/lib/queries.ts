import { useQuery } from '@tanstack/react-query';
import type {
  AiStatus,
  Block,
  CoachDashboard,
  CoachNote,
  MeResponse,
  ProgramDetail,
  ProgramSummary,
  StudentDetail,
  StudentProgress,
  StudentSummary,
} from '@contract';
import { get } from './api';

/** Query keys in one place so mutations invalidate the right data. */
export const keys = {
  me: ['me'] as const,
  dashboard: ['dashboard'] as const,
  students: (status: 'active' | 'archived') => ['students', status] as const,
  allStudents: ['students'] as const,
  student: (id: string) => ['student', id] as const,
  notes: (id: string) => ['notes', id] as const,
  progress: (id: string) => ['progress', id] as const,
  programs: (filter: string) => ['programs', filter] as const,
  allPrograms: ['programs'] as const,
  program: (id: string) => ['program', id] as const,
  blocks: ['blocks'] as const,
  exerciseNames: ['exercise-names'] as const,
  importStatus: ['import-status'] as const,
};

export const useMe = (enabled = true) => useQuery({ queryKey: keys.me, queryFn: ({ signal }) => get<MeResponse>('/me', signal), enabled });
export const useDashboard = () => useQuery({ queryKey: keys.dashboard, queryFn: ({ signal }) => get<CoachDashboard>('/coach/dashboard', signal) });
export const useStudents = (status: 'active' | 'archived' = 'active') =>
  useQuery({ queryKey: keys.students(status), queryFn: ({ signal }) => get<StudentSummary[]>(`/coach/students?status=${status}`, signal) });
export const useStudent = (id: string) =>
  useQuery({ queryKey: keys.student(id), queryFn: ({ signal }) => get<StudentDetail>(`/coach/students/${id}`, signal) });
export const useNotes = (id: string) =>
  useQuery({ queryKey: keys.notes(id), queryFn: ({ signal }) => get<CoachNote[]>(`/coach/students/${id}/notes`, signal) });
export const useProgress = (id: string) =>
  useQuery({ queryKey: keys.progress(id), queryFn: ({ signal }) => get<StudentProgress>(`/coach/students/${id}/progress`, signal) });
export const useStudentPrograms = (studentId: string) =>
  useQuery({ queryKey: keys.programs(`student:${studentId}`), queryFn: ({ signal }) => get<ProgramSummary[]>(`/coach/programs?studentId=${studentId}`, signal) });
export const useTemplates = () =>
  useQuery({ queryKey: keys.programs('templates'), queryFn: ({ signal }) => get<ProgramSummary[]>('/coach/programs?templates=1', signal) });
export const useProgram = (id: string) =>
  useQuery({ queryKey: keys.program(id), queryFn: ({ signal }) => get<ProgramDetail>(`/coach/programs/${id}`, signal) });
export const useBlocks = () => useQuery({ queryKey: keys.blocks, queryFn: ({ signal }) => get<Block[]>('/coach/blocks', signal) });
export const useExerciseNames = () =>
  useQuery({
    queryKey: keys.exerciseNames,
    queryFn: ({ signal }) => get<{ names: string[] }>('/coach/exercise-names', signal).then((r) => r.names),
    staleTime: 5 * 60_000,
  });
export const useImportStatus = () =>
  useQuery({ queryKey: keys.importStatus, queryFn: ({ signal }) => get<AiStatus>('/coach/import/status', signal), staleTime: Infinity });
