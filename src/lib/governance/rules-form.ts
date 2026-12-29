import { DEFAULT_RULESET, type Ruleset } from './ruleset';

// What the rule fields hold in the page: always text, exactly as typed, so a form sent back
// with an error shows what the person wrote (and not "NaN").
export type RulesFormValues = {
  quorumPercent: string;
  approvalPercent: string;
  votingDays: string;
  minCommunityShare: string;
  whoCanVote: string;
  minMemberDays: string;
  text: string;
};

export function rulesToFormValues(rules: Ruleset = DEFAULT_RULESET): RulesFormValues {
  return {
    quorumPercent: String(rules.quorumPercent),
    approvalPercent: String(rules.approvalPercent),
    votingDays: String(rules.votingDays),
    minCommunityShare: String(rules.minCommunityShare),
    whoCanVote: rules.whoCanVote,
    minMemberDays: String(rules.minMemberDays),
    text: rules.text
  };
}

// Reads the rule fields of a submitted form. `values` goes back to the page; `input` goes to
// `rulesetSchema`, which decides. An empty number field becomes NaN, which the schema refuses.
export function readRulesForm(formData: FormData) {
  const field = (name: string) => {
    const value = formData.get(name);
    return typeof value === 'string' ? value : '';
  };

  const values: RulesFormValues = {
    quorumPercent: field('quorumPercent'),
    approvalPercent: field('approvalPercent'),
    votingDays: field('votingDays'),
    minCommunityShare: field('minCommunityShare'),
    whoCanVote: field('whoCanVote'),
    minMemberDays: field('minMemberDays'),
    text: field('rulesText')
  };

  const toNumber = (value: string) => (value.trim() === '' ? Number.NaN : Number(value));

  const input = {
    quorumPercent: toNumber(values.quorumPercent),
    approvalPercent: toNumber(values.approvalPercent),
    votingDays: toNumber(values.votingDays),
    minCommunityShare: toNumber(values.minCommunityShare),
    whoCanVote: values.whoCanVote,
    minMemberDays: toNumber(values.minMemberDays),
    text: values.text
  };

  return { values, input };
}
