import { getPrisma } from '../db';
import {
  PROPOSAL_KIND,
  RESULT_KIND,
  RULES_KIND,
  VOTE_KIND,
  parseProposalContent,
  parseResultContent,
  parseVoteContent
} from '../../governance/events';

export const EVENT_LOG_PAGE_SIZE = 20;

const MESSAGE_KIND = 1;
const SUMMARY_MAX_LENGTH = 160;

const KIND_LABELS: Record<number, string> = {
  [MESSAGE_KIND]: 'Mensagem',
  [RULES_KIND]: 'Regras',
  [PROPOSAL_KIND]: 'Proposta',
  [VOTE_KIND]: 'Voto',
  [RESULT_KIND]: 'Resultado'
};

const OUTCOME_LABELS = {
  APPROVED: 'aprovada',
  REJECTED: 'rejeitada',
  EXPIRED: 'expirada'
} as const;

export type EventLogEntry = {
  id: string;
  seq: number;
  kind: number;
  kindLabel: string;
  authorId: string;
  authorName: string;
  summary: string;
  createdAt: Date;
};

export type EventLogPage = {
  community: { id: string; name: string };
  events: EventLogEntry[];
  total: number;
  page: number;
  pageCount: number;
};

export type EventLogExport = {
  community: { id: string; name: string };
  exportedAt: string;
  events: {
    id: string;
    seq: number;
    kind: number;
    type: string;
    authorId: string;
    authorName: string;
    tags: unknown;
    content: unknown;
    createdAt: string;
  }[];
  history: {
    id: string;
    actorId: string | null;
    type: string;
    entityType: string;
    entityId: string;
    payload: unknown;
    createdAt: string;
  }[];
};

const eventSelect = {
  id: true,
  seq: true,
  kind: true,
  authorId: true,
  tags: true,
  content: true,
  createdAt: true,
  author: { select: { name: true } }
} as const;

function kindLabel(kind: number): string {
  return KIND_LABELS[kind] ?? `Tipo ${kind}`;
}

function shorten(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > SUMMARY_MAX_LENGTH ? `${clean.slice(0, SUMMARY_MAX_LENGTH - 1)}…` : clean;
}

function summarize(kind: number, content: string): string {
  try {
    switch (kind) {
      case MESSAGE_KIND:
        return shorten(content);
      case RULES_KIND:
        return 'Regras da comunidade registradas.';
      case PROPOSAL_KIND: {
        const proposal = parseProposalContent(content);
        const what = proposal.type === 'rules' ? 'Mudança das regras' : 'Projeto';
        return shorten(`${what}: ${proposal.title}`);
      }
      case VOTE_KIND: {
        const vote = parseVoteContent(content);
        if (vote.choice === 'yes') return 'Votou Sim.';
        const objection = vote.objection === 'veto' ? 'veto' : 'pede mudanças';
        return shorten(`Votou Não (${objection}): ${vote.comment}`);
      }
      case RESULT_KIND: {
        const result = parseResultContent(content);
        return `Votação ${OUTCOME_LABELS[result.outcome]}: ${result.yes} Sim e ${result.no} Não de ${result.eligible}.`;
      }
      default:
        return shorten(content);
    }
  } catch {
    return 'Conteúdo em formato desconhecido.';
  }
}

function parseContent(kind: number, content: string): unknown {
  if (kind === MESSAGE_KIND) return content;

  try {
    return JSON.parse(content);
  } catch {
    return content;
  }
}

async function findCommunityForMember(communityId: string, userId: string) {
  const membership = await getPrisma().communityMembership.findUnique({
    where: { userId_communityId: { userId, communityId } },
    select: {
      status: true,
      community: { select: { id: true, name: true, deletedAt: true } }
    }
  });

  if (!membership || membership.status !== 'ACTIVE' || membership.community.deletedAt) {
    return null;
  }

  return { id: membership.community.id, name: membership.community.name };
}

export async function listCommunityEventLog(
  communityId: string,
  userId: string,
  requestedPage: number
): Promise<EventLogPage | null> {
  const community = await findCommunityForMember(communityId, userId);

  if (!community) return null;

  const prisma = getPrisma();
  const total = await prisma.event.count({ where: { communityId } });
  const pageCount = Math.max(1, Math.ceil(total / EVENT_LOG_PAGE_SIZE));
  const page = Math.min(Math.max(1, Math.trunc(requestedPage) || 1), pageCount);

  const rows = await prisma.event.findMany({
    where: { communityId },
    orderBy: { seq: 'desc' },
    skip: (page - 1) * EVENT_LOG_PAGE_SIZE,
    take: EVENT_LOG_PAGE_SIZE,
    select: eventSelect
  });

  return {
    community,
    total,
    page,
    pageCount,
    events: rows.map((row) => ({
      id: row.id,
      seq: row.seq,
      kind: row.kind,
      kindLabel: kindLabel(row.kind),
      authorId: row.authorId,
      authorName: row.author.name || 'Usuário',
      summary: summarize(row.kind, row.content),
      createdAt: row.createdAt
    }))
  };
}

export async function exportCommunityEventLog(
  communityId: string,
  userId: string
): Promise<EventLogExport | null> {
  const community = await findCommunityForMember(communityId, userId);

  if (!community) return null;

  const prisma = getPrisma();
  const [events, history] = await prisma.$transaction([
    prisma.event.findMany({
      where: { communityId },
      orderBy: { seq: 'asc' },
      select: eventSelect
    }),
    prisma.communityEvent.findMany({
      where: { communityId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }]
    })
  ]);

  return {
    community,
    exportedAt: new Date().toISOString(),
    events: events.map((row) => ({
      id: row.id,
      seq: row.seq,
      kind: row.kind,
      type: kindLabel(row.kind),
      authorId: row.authorId,
      authorName: row.author.name || 'Usuário',
      tags: row.tags,
      content: parseContent(row.kind, row.content),
      createdAt: row.createdAt.toISOString()
    })),
    history: history.map((row) => ({
      id: row.id,
      actorId: row.actorId,
      type: row.type,
      entityType: row.entityType,
      entityId: row.entityId,
      payload: row.payload,
      createdAt: row.createdAt.toISOString()
    }))
  };
}
