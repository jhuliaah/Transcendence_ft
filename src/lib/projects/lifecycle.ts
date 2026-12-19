// Project lifecycle rules that need no database: shared by the server and the pages.
//
//   DRAFT -> VOTING -> APPROVED -> EXECUTION
//                   -> REJECTED
//                   -> EXPIRED  (the voting ended without quorum)
//
// COMPLETED and CANCELLED are reserved for the end of the execution and are not part of
// the lifecycle yet.

import { projectSchema } from '../schemas/project';

export const PROJECT_STATUSES = [
  'DRAFT',
  'VOTING',
  'APPROVED',
  'REJECTED',
  'EXPIRED',
  'EXECUTION'
] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

const TRANSITIONS: Record<ProjectStatus, readonly ProjectStatus[]> = {
  DRAFT: ['VOTING'],
  VOTING: ['APPROVED', 'REJECTED', 'EXPIRED'],
  // Approval never starts the execution by itself: the author chooses when.
  APPROVED: ['EXECUTION'],
  // A rejected project cannot be submitted again through the same voting cycle.
  REJECTED: [],
  EXPIRED: [],
  EXECUTION: []
};

export function canTransition(from: ProjectStatus, to: ProjectStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

// Title, description and tasks can only change while the project is a draft.
export function isEditable(status: ProjectStatus): boolean {
  return status === 'DRAFT';
}

export type SubmittableProject = {
  title: string;
  description: string;
};

// What stops a draft from being submitted to a vote. An empty list means it is ready.
//
// The submission rules about tasks (at least one task, valid tasks, percentages adding up
// to exactly 100%) belong here, next to the checks below, once tasks exist.
export function getSubmissionProblems(project: SubmittableProject): string[] {
  const problems: string[] = [];
  const parsed = projectSchema.safeParse(project);

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      problems.push(`${String(issue.path[0] ?? 'project')}: ${issue.message}`);
    }
  }

  return problems;
}
