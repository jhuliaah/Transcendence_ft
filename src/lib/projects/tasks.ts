// Task rules that need no database: shared by the server and the pages.

// A project cannot be split into more parts than this. Every task needs at least 1%, so
// the real ceiling is 100; this keeps the page and the card readable.
export const MAX_TASKS_PER_PROJECT = 20;

export type TaskShare = { percent: number };

export function totalPercent(tasks: readonly TaskShare[]): number {
  return tasks.reduce((sum, task) => sum + task.percent, 0);
}

// Tasks plus the community. It must be exactly 100 before the project can be submitted.
export function totalShare(tasks: readonly TaskShare[], communityShare: number): number {
  return totalPercent(tasks) + communityShare;
}

// What is wrong with the way the profit is distributed. An empty list means the distribution
// is valid: at least one task, a community share that is not below the minimum of the
// community rules, and the tasks plus the community adding up to exactly 100.
export function getDistributionProblems(
  tasks: readonly TaskShare[],
  communityShare: number,
  minCommunityShare = 0
): string[] {
  const problems: string[] = [];

  if (tasks.length === 0) {
    problems.push('Adicione pelo menos uma tarefa.');
  }

  if (communityShare < minCommunityShare) {
    problems.push(
      `A parte da comunidade precisa ser de pelo menos ${minCommunityShare}% (agora está em ${communityShare}%).`
    );
  }

  const total = totalShare(tasks, communityShare);

  if (tasks.length > 0 && total !== 100) {
    problems.push(
      `As tarefas e a parte da comunidade precisam somar 100% (agora somam ${total}%).`
    );
  }

  return problems;
}
