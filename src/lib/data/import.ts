import { projectSchema } from '../schemas/project';
import { communityShareSchema, projectTaskSchema } from '../schemas/project-task';
import { MAX_TASKS_PER_PROJECT } from '../projects/tasks';
import { parseCsv } from './csv';

export const MAX_IMPORT_BYTES = 256 * 1024;
export const MAX_IMPORT_PROJECTS = 50;
const MAX_ERRORS = 20;

// One row per task; a project without tasks is one row with the task columns empty. The export
// writes these same columns.
export const PROJECT_COLUMNS = [
  'projectTitle',
  'projectDescription',
  'communityShare',
  'taskTitle',
  'taskDescription',
  'stack',
  'capacity',
  'percent'
] as const;

const PROJECT_ID_COLUMN = 'projectId';

export type ImportedTask = {
  title: string;
  description: string;
  stack: string;
  capacity: number;
  percent: number;
};

export type ImportedProject = {
  title: string;
  description: string;
  communityShare: number;
  tasks: ImportedTask[];
};

export type ParsedImport =
  { ok: true; projects: ImportedProject[] } | { ok: false; errors: string[] };

// A project as written in the file, before validation; `where` names it in the messages.
type Draft = {
  where: string;
  project: Record<string, unknown>;
  tasks: { where: string; task: Record<string, unknown> }[];
};

const asText = (value: unknown) => (typeof value === 'number' ? String(value) : value);
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function fail(...errors: string[]): ParsedImport {
  return { ok: false, errors: errors.slice(0, MAX_ERRORS) };
}

function draftsFromJson(text: string): Draft[] | string {
  let data: unknown;

  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return 'O arquivo não é um JSON válido.';
  }

  if (!isRecord(data) || !Array.isArray(data.projects)) {
    return 'O JSON precisa ter uma lista "projects".';
  }

  return data.projects.map((entry: unknown, index) => {
    const project = isRecord(entry) ? entry : {};
    const tasks = Array.isArray(project.tasks) ? project.tasks : [];

    return {
      where: `Projeto ${index + 1}`,
      project,
      tasks: tasks.map((task: unknown, position) => ({
        where: `Projeto ${index + 1}, tarefa ${position + 1}`,
        task: isRecord(task) ? task : {}
      }))
    };
  });
}

function draftsFromCsv(text: string): Draft[] | string {
  const rows = parseCsv(text);
  if (!rows || rows.length === 0) return 'O arquivo não é um CSV válido.';

  const [rawHeader, ...lines] = rows;

  const header = rawHeader.map((column) => column.trim());

  if (header.some((column) => column.length === 0)) {
    return 'O cabeçalho do CSV contém uma coluna sem nome.';
  }

  if (new Set(header).size !== header.length) {
    return 'O cabeçalho do CSV contém colunas duplicadas.';
  }

  const missing = PROJECT_COLUMNS.filter((column) => !header.includes(column));
  if (missing.length > 0) return `Faltam colunas no CSV: ${missing.join(', ')}.`;

  // New exports include projectId, which distinguishes projects even when their content is equal.
  // Older CSV files without this column remain supported using consecutive matching rows.
  const hasProjectId = header.includes(PROJECT_ID_COLUMN);
  const projectIdIndex = header.indexOf(PROJECT_ID_COLUMN);

  const drafts: Draft[] = [];
  const draftsById = new Map<string, Draft>();

  let previousLegacyKey: string | null = null;
  let previousLegacyDraft: Draft | null = null;

  for (const [index, line] of lines.entries()) {
    const where = `Linha ${index + 2}`;

    if (line.length !== header.length) {
      return `${where}: a linha contém ${line.length} coluna(s), mas o cabeçalho contém ${header.length}.`;
    }

    const cell = (column: string) => line[header.indexOf(column)] ?? '';

    const title = cell('projectTitle');
    const description = cell('projectDescription');
    const communityShare = cell('communityShare') || '0';

    let draft: Draft | undefined;

    if (hasProjectId) {
      const projectId = line[projectIdIndex];

      if (!projectId) {
        return `${where}: informe o identificador do projeto (projectId).`;
      }

      draft = draftsById.get(projectId);

      if (draft) {
        const sameProject =
          draft.project.title === title &&
          draft.project.description === description &&
          draft.project.communityShare === communityShare;

        if (!sameProject) {
          return `${where}: os dados do projeto não correspondem às outras linhas com o mesmo projectId.`;
        }
      } else {
        draft = {
          where,
          project: {
            title,
            description,
            communityShare
          },
          tasks: []
        };

        draftsById.set(projectId, draft);
        drafts.push(draft);
      }
    } else {
      const legacyKey = JSON.stringify([title, description, communityShare]);

      if (legacyKey === previousLegacyKey && previousLegacyDraft) {
        draft = previousLegacyDraft;
      } else {
        draft = {
          where,
          project: {
            title,
            description,
            communityShare
          },
          tasks: []
        };

        drafts.push(draft);
      }

      previousLegacyKey = legacyKey;
      previousLegacyDraft = draft;
    }

    const task = {
      title: cell('taskTitle'),
      description: cell('taskDescription'),
      stack: cell('stack'),
      capacity: cell('capacity'),
      percent: cell('percent')
    };

    if (Object.values(task).some((value) => value !== '')) {
      draft.tasks.push({ where, task });
    }
  }

  return drafts;
}

function stripXmlDeclaration(text: string): string {
  return text
    .replace(/^\uFEFF/, '')
    .replace(/^\s*<\?xml[^>]*>\s*/i, '')
    .trim();
}

function decodeXml(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => codePointFromXml(Number.parseInt(hex, 16)))
    .replace(/&#([0-9]+);/g, (_, decimal: string) => codePointFromXml(Number.parseInt(decimal, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&');
}

function codePointFromXml(codePoint: number): string {
  try {
    return String.fromCodePoint(codePoint);
  } catch {
    return '\uFFFD';
  }
}

function xmlTagContent(text: string, tag: string): string | null {
  const match = text.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  return match ? decodeXml(match[1].trim()) : null;
}

function xmlTagBlocks(text: string, tag: string): string[] {
  return [...text.matchAll(new RegExp(`<${tag}(?:\\s[^>]*)?>[\\s\\S]*?<\\/${tag}>`, 'gi'))].map(
    (match) => match[0]
  );
}

function draftsFromXml(text: string): Draft[] | string {
  const xml = stripXmlDeclaration(text);

  if (!xml) return 'O arquivo não é um XML válido.';
  if (/<!DOCTYPE/i.test(xml) || /<!ENTITY/i.test(xml)) {
    return 'O arquivo XML não pode declarar entidades ou DTD.';
  }
  const root = /^<([\w:-]+)(?:\s[^>]*)?>[\s\S]*<\/([\w:-]+)>$/u.exec(xml);
  if (!root || root[1] !== root[2]) {
    return 'O arquivo não é um XML válido.';
  }

  let projectsXml = xmlTagContent(xml, 'projects');
  if (projectsXml === null) {
    const directProjects = xmlTagBlocks(xml, 'project');
    if (directProjects.length > 0) projectsXml = directProjects.join('');
  }
  if (projectsXml === null) return 'O XML precisa ter uma lista "projects".';

  const projects = xmlTagBlocks(projectsXml, 'project');
  if (projects.length === 0) return 'O XML não tem nenhum projeto.';

  return projects.map((projectXml, index) => {
    const project: Record<string, unknown> = {
      title: xmlTagContent(projectXml, 'title') ?? '',
      description: xmlTagContent(projectXml, 'description') ?? '',
      communityShare: xmlTagContent(projectXml, 'communityShare') ?? '0'
    };
    const tasksXml = xmlTagContent(projectXml, 'tasks') ?? '';
    const tasks = xmlTagBlocks(tasksXml, 'task');

    return {
      where: `Projeto ${index + 1}`,
      project,
      tasks: tasks.map((taskXml, position) => ({
        where: `Projeto ${index + 1}, tarefa ${position + 1}`,
        task: {
          title: xmlTagContent(taskXml, 'title') ?? '',
          description: xmlTagContent(taskXml, 'description') ?? '',
          stack: xmlTagContent(taskXml, 'stack') ?? '',
          capacity: xmlTagContent(taskXml, 'capacity') ?? '',
          percent: xmlTagContent(taskXml, 'percent') ?? ''
        }
      }))
    };
  });
}

// Validates the whole file before anything is written: either every line is right, or nothing
// is imported and the person sees what to fix.
export function parseImport(text: string, format: 'json' | 'csv' | 'xml'): ParsedImport {
  const drafts =
    format === 'json'
      ? draftsFromJson(text)
      : format === 'csv'
        ? draftsFromCsv(text)
        : draftsFromXml(text);

  if (typeof drafts === 'string') return fail(drafts);
  if (drafts.length === 0) return fail('O arquivo não tem nenhum projeto.');
  if (drafts.length > MAX_IMPORT_PROJECTS) {
    return fail(`Importe no máximo ${MAX_IMPORT_PROJECTS} projetos por vez.`);
  }

  const errors: string[] = [];
  const projects: ImportedProject[] = [];

  for (const draft of drafts) {
    const project = projectSchema.safeParse(draft.project);
    const share = communityShareSchema.safeParse({
      communityShare: asText(draft.project.communityShare ?? 0)
    });

    for (const issue of [...(project.error?.issues ?? []), ...(share.error?.issues ?? [])]) {
      errors.push(`${draft.where}: ${issue.message}`);
    }

    if (draft.tasks.length > MAX_TASKS_PER_PROJECT) {
      errors.push(`${draft.where}: no máximo ${MAX_TASKS_PER_PROJECT} tarefas por projeto.`);
      continue;
    }

    const tasks: ImportedTask[] = [];
    for (const { where, task } of draft.tasks) {
      const parsed = projectTaskSchema.safeParse({
        ...task,
        capacity: asText(task.capacity),
        percent: asText(task.percent)
      });

      if (parsed.success) tasks.push(parsed.data);
      else errors.push(`${where}: ${parsed.error.issues[0].message}`);
    }

    if (project.success && share.success) {
      projects.push({ ...project.data, communityShare: share.data.communityShare, tasks });
    }
  }

  return errors.length > 0 ? fail(...errors) : { ok: true, projects };
}
