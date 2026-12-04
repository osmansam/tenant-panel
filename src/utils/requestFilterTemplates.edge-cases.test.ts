import { describe, expect, it } from 'vitest';
import {
  cleanSourceRequestFilters, formatRequestFiltersInput, hasRequestFilterTemplates,
  isSafeRequestFilterIdentifier, isSafeRequestFilterPath, normalizeRequestFilterTargetField,
  parseRequestFiltersInput, parseRequestFilterTemplate, resolveReferencedFieldKey, tokensMatchEntity,
} from './requestFilterTemplates';

describe('dependent filter aliases and safe record paths', () => {
  it.each([
    ['Companies', 'company', true], ['Addresses', 'address', true],
    ['ProductItems', 'product_items', true], ['products', 'product', true],
    ['grass', 'gras', false], ['orders', 'customers', false], ['', 'product', false],
  ])('matches entity alias %s to %s without merging unrelated names', (a, b, expected) => {
    expect(tokensMatchEntity(a, b)).toBe(expected);
  });

  it('rejects prototype keys, oversized identifiers and unsafe or excessive path segments', () => {
    for (const value of ['__proto__', 'constructor', 'prototype', '0field', 'x'.repeat(129), 'a.b']) {
      expect(isSafeRequestFilterIdentifier(value)).toBe(false);
    }
    expect(isSafeRequestFilterIdentifier('customer-id$')).toBe(true);
    expect(isSafeRequestFilterPath([])).toBe(false);
    expect(isSafeRequestFilterPath(Array(17).fill('field'))).toBe(false);
    expect(isSafeRequestFilterPath(['customer', 'constructor'])).toBe(false);
    expect(isSafeRequestFilterPath(['customer', '_id'])).toBe(true);
  });

  it('resolves unique field aliases while retaining exact keys and ambiguous aliases', () => {
    const fields = [
      { formKey: 'ownerId', label: 'Customers', sourceSchemaName: 'people' },
      { formKey: 'backupId', label: 'Customers', sourceSchemaName: 'suppliers' },
    ];
    expect(resolveReferencedFieldKey('ownerId', fields)).toBe('ownerId');
    expect(resolveReferencedFieldKey('supplier', fields)).toBe('backupId');
    expect(resolveReferencedFieldKey('customer', fields)).toBe('customer');
    expect(resolveReferencedFieldKey(' unknown ')).toBe('unknown');
    expect(parseRequestFilterTemplate('{{ supplier . _id }}', fields)).toEqual({
      ok: true, value: { raw: '{{backupId._id}}', fieldKey: 'backupId', path: ['_id'], source: 'record' },
    });
    expect(parseRequestFilterTemplate('{{ownerId}}', fields)).toEqual({
      ok: true, value: { raw: '{{ownerId}}', fieldKey: 'ownerId', path: [], source: 'field' },
    });
  });

  it.each(['prefix {{x}}', '{{a..b}}', '{{constructor}}', '{{x.prototype}}', '{{x.bad field}}', `{{${Array(17).fill('x').join('.')}}}`])('rejects malformed template %s', raw => {
    expect(parseRequestFilterTemplate(raw).ok).toBe(false);
  });

  it('normalizes known entity prefixes while preserving actual dotted source fields', () => {
    const context = { formKey: 'ownerId', label: 'Customers', sourceSchemaName: 'people' };
    expect(normalizeRequestFilterTargetField('Customers.name', context)).toBe('name');
    expect(normalizeRequestFilterTargetField('people.email', context)).toBe('email');
    expect(normalizeRequestFilterTargetField('ownerId._id', context)).toBe('_id');
    expect(normalizeRequestFilterTargetField('person.name', undefined, true)).toBe('name');
    expect(normalizeRequestFilterTargetField('person.name', undefined, false)).toBe('person.name');
    expect(normalizeRequestFilterTargetField('customer.name', { sourceFieldNames: ['customer.name'] }, true)).toBe('customer.name');
    expect(normalizeRequestFilterTargetField('customer..name', context)).toBe('customer..name');
    expect(normalizeRequestFilterTargetField(' ', context)).toBe('');
  });
});

describe('request filter input parsing', () => {
  it('retains quoted separators, boolean values, negative decimals and array literals', () => {
    expect(parseRequestFiltersInput('name="a,b; c"; enabled=true && archived=false\namount=-2.5, ids=[1,2]; note=\'a=b\''))
      .toEqual({ name: 'a,b; c', enabled: true, archived: false, amount: -2.5, ids: [1, 2], note: 'a=b' });
    expect(parseRequestFiltersInput('items=[one, two]')).toEqual({ items: ['one', 'two'] });
    expect(parseRequestFiltersInput('{{owner._id}} = customer')).toEqual({ customer: '{{owner._id}}' });
    expect(parseRequestFiltersInput('status==active\rquantity=0')).toEqual({ status: 'active', quantity: 0 });
  });

  it.each(['', '   ', '{broken json}', 'no equation', 'a!=2', 'a>=2', '=1', 'a=', 'a=[]', 'a=""'])('omits empty or invalid input %s', input => {
    expect(parseRequestFiltersInput(input)).toBeUndefined();
  });

  it('cleans JSON filters without dropping false or zero and canonicalizes template whitespace', () => {
    expect(cleanSourceRequestFilters({ empty: '', missing: null, absent: undefined, blank: ' ', zero: 0, flag: false, list: [], values: [' {{ owner . _id }} ', ' x ', 2] }))
      .toEqual({ zero: 0, flag: false, values: ['{{owner._id}}', 'x', 2] });
    expect(parseRequestFiltersInput('{"zero":0,"flag":false,"blank":" "}')).toEqual({ zero: 0, flag: false });
    expect(cleanSourceRequestFilters(null as unknown as Record<string, unknown>)).toBeUndefined();
    expect(cleanSourceRequestFilters([] as unknown as Record<string, unknown>)).toBeUndefined();
    expect(hasRequestFilterTemplates({ ids: [1, '{{owner}}'] })).toBe(true);
    expect(hasRequestFilterTemplates({ ids: [1, 2], name: 'x' })).toBe(false);
    expect(hasRequestFilterTemplates()).toBe(false);
  });

  it('preserves distinct input keys when entity-prefix normalization collides', () => {
    expect(cleanSourceRequestFilters({ name: '{{a}}', 'product.name': '{{b}}' }, { sourceSchemaName: 'product' }))
      .toEqual({ name: '{{a}}', 'product.name': '{{b}}' });
    expect(parseRequestFiltersInput('name={{a}}; product.name={{b}}', { sourceSchemaName: 'product' }))
      .toEqual({ name: '{{a}}', 'product.name': '{{b}}' });
    expect(formatRequestFiltersInput({ enabled: false })).toBe('{\n  "enabled": false\n}');
    expect(formatRequestFiltersInput({})).toBe('');
  });
});
