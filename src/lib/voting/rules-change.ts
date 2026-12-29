import type { Ruleset } from '../governance/ruleset';

const days = (count: number) => (count === 1 ? '1 dia' : `${count} dias`);

const voters = (rules: Ruleset) =>
  rules.whoCanVote === 'ADMINS' ? 'só quem administra' : 'todos os membros';

// Each rule as the card writes it. The same order as the form.
const LINES: [label: string, show: (rules: Ruleset) => string][] = [
  ['Quórum', (rules) => `${rules.quorumPercent}%`],
  ['Aprovação', (rules) => `mais de ${rules.approvalPercent}%`],
  ['Duração', (rules) => days(rules.votingDays)],
  ['Mínimo para a comunidade', (rules) => `${rules.minCommunityShare}%`],
  ['Quem vota', voters],
  ['Tempo mínimo de membro', (rules) => days(rules.minMemberDays)],
  ['Outras regras', (rules) => rules.text || 'nenhuma']
];

// What a rules proposal changes, one line per rule that is different: "Quórum: 50% → 70%".
export function describeRulesChange(current: Ruleset, proposed: Ruleset): string[] {
  return LINES.filter(([, show]) => show(current) !== show(proposed)).map(
    ([label, show]) => `${label}: ${show(current)} → ${show(proposed)}`
  );
}
