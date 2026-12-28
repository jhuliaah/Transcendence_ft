import { describe, expect, it } from 'vitest';
import { readRulesForm, rulesToFormValues } from './rules-form';
import { DEFAULT_RULESET, rulesetSchema } from './ruleset';

function formOf(values: Record<string, string>) {
  const formData = new FormData();
  for (const [key, value] of Object.entries(values)) formData.set(key, value);
  return formData;
}

const DEFAULT_FIELDS = {
  ...rulesToFormValues(DEFAULT_RULESET),
  rulesText: ''
};

describe('readRulesForm', () => {
  it('reads the default rules back', () => {
    const { input } = readRulesForm(formOf(DEFAULT_FIELDS));

    expect(rulesetSchema.parse(input)).toEqual(DEFAULT_RULESET);
  });

  it('keeps what was typed and refuses an empty number', () => {
    const { values, input } = readRulesForm(formOf({ ...DEFAULT_FIELDS, votingDays: '' }));

    expect(values.votingDays).toBe('');
    expect(rulesetSchema.safeParse(input).success).toBe(false);
  });

  it('refuses a missing field', () => {
    const { input } = readRulesForm(formOf({}));

    expect(rulesetSchema.safeParse(input).success).toBe(false);
  });
});
