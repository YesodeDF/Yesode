export type ProjectStatus =
  | 'planned'
  | 'active'
  | 'on_hold'
  | 'at_risk'
  | 'completed'
  | 'cancelled';

export type TaskStatus =
  | 'backlog'
  | 'todo'
  | 'in_progress'
  | 'blocked'
  | 'review'
  | 'done'
  | 'cancelled';

const ALLOWED_PROJECT_TRANSITIONS: Record<ProjectStatus, ProjectStatus[]> = {
  planned: ['active', 'on_hold', 'at_risk', 'cancelled'],
  active: ['on_hold', 'at_risk', 'completed', 'cancelled'],
  on_hold: ['active', 'at_risk', 'completed', 'cancelled'],
  at_risk: ['active', 'on_hold', 'completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

const ALLOWED_TASK_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  backlog: ['todo', 'in_progress', 'blocked', 'cancelled'],
  todo: ['backlog', 'in_progress', 'blocked', 'review', 'done', 'cancelled'],
  in_progress: ['todo', 'blocked', 'review', 'done', 'cancelled'],
  blocked: ['todo', 'in_progress', 'cancelled'],
  review: ['in_progress', 'done', 'cancelled'],
  done: ['in_progress', 'review'],
  cancelled: ['backlog', 'todo'],
};

export function assertProjectTransition(from: ProjectStatus, to: ProjectStatus): void {
  if (from === to) return;
  if (!(ALLOWED_PROJECT_TRANSITIONS[from] || []).includes(to)) {
    throw new Error(`Invalid project status transition: ${from} -> ${to}`);
  }
}

export function assertTaskTransition(from: TaskStatus, to: TaskStatus): void {
  if (from === to) return;
  if (!(ALLOWED_TASK_TRANSITIONS[from] || []).includes(to)) {
    throw new Error(`Invalid task status transition: ${from} -> ${to}`);
  }
}
