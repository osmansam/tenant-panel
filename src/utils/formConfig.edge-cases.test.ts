import { describe, expect, it } from 'vitest';
import {
  adjustObjectListNumber, buildFormInputs, buildFormSubmitPayload, buildInitialFormState,
  getObjectDisplayText, normalizeObjectListValue, resolveFormTemplate,
} from './formConfig';
import type { FormComponentConfig } from '../types/page';

describe('form conversion and object-list boundaries', () => {
  it('initializes scalar and array fields with appropriate empty values while respecting explicit defaults', () => {
    const form: FormComponentConfig = { schemaName: 'records', fields: [
      { formKey: 'count', type: 'number' }, { formKey: 'enabled', type: 'checkbox' },
      { formKey: 'ids', type: 'select', isMultiple: true }, { formKey: 'name', type: 'text', defaultValue: 'Default' },
    ], objectLists: [{ key: 'items' }] };
    expect(buildInitialFormState(form)).toEqual({ count: null, enabled: false, ids: [], name: 'Default', items: [] });
    expect(buildInitialFormState({ schemaName: 'empty' })).toEqual({});
  });

  it('converts submitted numbers, booleans and arrays without persisting invalid numeric array entries', () => {
    const form: FormComponentConfig = { schemaName: 'records', fields: [
      { formKey: 'count', type: 'number' }, { formKey: 'enabled', type: 'checkbox' },
      { formKey: 'numbers', type: 'text', formKeyType: 'numberArray' },
      { formKey: 'ids', type: 'text', formKeyType: 'stringArray' },
      { formKey: 'empty', type: 'number' }, { formKey: 'invalid', type: 'number' },
    ] };
    expect(buildFormSubmitPayload(form, { count: '2.5', enabled: 'true', numbers: '1, nope, 3', ids: 'a, b, ', empty: '', invalid: 'not a number' }))
      .toEqual({ count: 2.5, enabled: true, numbers: [1, 3], ids: ['a', 'b'], empty: null, invalid: 'not a number' });
    expect(buildFormSubmitPayload(form, { numbers: null, ids: ['x'], enabled: false, count: null })).toMatchObject({ numbers: [], ids: ['x'], enabled: false, count: null });
  });

  it('clamps object-list adjustments without mutating unrelated items or retaining invalid entries', () => {
    const original = [{ qty: 'invalid' }, { qty: 2 }];
    expect(adjustObjectListNumber(original, 0, 'qty', 3, 0, 2)).toEqual([{ qty: 2 }, { qty: 2 }]);
    expect(adjustObjectListNumber(original, 1, 'qty', -5, 0)).toEqual([{ qty: 'invalid' }, { qty: 0 }]);
    expect(original).toEqual([{ qty: 'invalid' }, { qty: 2 }]);
    expect(adjustObjectListNumber([{ value: 'x' }], 0, 'qty', 2)).toEqual([{ value: 'x', qty: 2 }]);
    expect(normalizeObjectListValue([null, 1, [], { id: 2 }])).toEqual([{ id: 2 }]);
    expect(normalizeObjectListValue(null)).toEqual([]);
  });

  it('renders missing object fields safely and uses field display when a template is empty', () => {
    expect(resolveFormTemplate(' {{ present }} / {{ missing }} ', { present: 0 })).toBe(' 0 /  ');
    expect(resolveFormTemplate(undefined, {})).toBe('');
    expect(getObjectDisplayText({ name: 'Fallback' }, 'name', '{{missing}}')).toBe('Fallback');
    expect(getObjectDisplayText({}, 'missing')).toBe('');
  });

  it('rejects malformed static options while providing labels for scalar option values', () => {
    const form = (staticOptionsJson: string): FormComponentConfig => ({ schemaName: 'records', fields: [{ formKey: 'choice', type: 'select', staticOptionsJson }] });
    expect(buildFormInputs(form('broken'), new Map())[0].options).toEqual([]);
    expect(buildFormInputs(form('{}'), new Map())[0].options).toEqual([]);
    expect(buildFormInputs(form('[null,{}, {"value":0}, {"value":"x","label":"Label"}]'), new Map())[0].options)
      .toEqual([{ value: 0, label: '0' }, { value: 'x', label: 'Label' }]);
  });
});
