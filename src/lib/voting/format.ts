// Texts about a voting that depend on the clock, kept out of the components so they can be tested.

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

// "fecha em 2 dias", "fecha em 5 horas", "fecha em 10 minutos", "fecha em instantes".
export function closesInLabel(closesAt: Date, now: Date): string {
  const left = closesAt.getTime() - now.getTime();

  if (left <= 0) return 'prazo encerrado';
  if (left >= DAY_MS) return `fecha em ${plural(Math.floor(left / DAY_MS), 'dia', 'dias')}`;
  if (left >= HOUR_MS) return `fecha em ${plural(Math.floor(left / HOUR_MS), 'hora', 'horas')}`;
  if (left >= MINUTE_MS) {
    return `fecha em ${plural(Math.floor(left / MINUTE_MS), 'minuto', 'minutos')}`;
  }

  return 'fecha em instantes';
}

export type VotingStatus = 'OPEN' | 'APPROVED' | 'REJECTED' | 'EXPIRED';

export const STATUS_LABELS: Record<VotingStatus, string> = {
  OPEN: 'Em votação',
  APPROVED: 'Aprovado',
  REJECTED: 'Rejeitado',
  EXPIRED: 'Expirado, sem quórum'
};

// "3 de 10 membros já votaram".
export function turnoutLabel(votes: number, eligible: number): string {
  const verb = votes === 1 ? 'já votou' : 'já votaram';

  return `${votes} de ${plural(eligible, 'membro', 'membros')} ${verb}`;
}
