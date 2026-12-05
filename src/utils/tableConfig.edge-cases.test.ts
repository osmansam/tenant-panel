import { describe, expect, it } from 'vitest';
import type { TableComponentConfig } from '../types/page';
import { evaluateRowCondition } from './genericPageHelpers';
import {
  applyTableArraySource, applyTableNestedRows, collectTableLookupConfigs, getArraySourceMutationTarget,
  getComputedLabelValue, getLookupLabelValue, getProgressBarValue, getTableCellClassName,
  getTableDisplayName, getTableLinkConfig, isTableArraySourceEnabled,
} from './tableConfig';

describe('configured table presentation', () => {
  it('uses column display, classes and links while retaining field link fallbacks', () => {
    const config: TableComponentConfig = { columns: [{ field: 'name', displayName: 'Customer', cellClassName: [{ condition: '', className: 'font-bold' }], link: { template: '/people/{{_id}}', labelField: 'name', type: 'internal' } }] };
    expect(getTableDisplayName(config, { name: 'name', type: 'string' })).toBe('Customer');
    expect(getTableCellClassName(config, { name: 'name', type: 'string' })).toEqual([{ condition: '', className: 'font-bold' }]);
    expect(getTableLinkConfig(config, { name: 'name', type: 'string' })).toEqual({ linkTemplate: '/people/{{_id}}', linkLabelField: 'name', linkType: 'internal' });
    const frontend = { linkTemplate: '/fallback', linkType: 'internal' as const };
    expect(getTableLinkConfig(undefined, { name: 'name', type: 'string', frontend })).toEqual(frontend);
    expect(getTableDisplayName(config, { name: 'missing', type: 'string' })).toBeUndefined();
  });

  it('selects the first matching computed label and falls back when no condition matches', () => {
    const config: TableComponentConfig = { columns: [{ field: 'label', type: 'computedLabel', fallbackValue: 'Waiting', computedLabelRules: [{ condition: ' ', value: 'bad' }, { condition: 'count >= 2', value: 'Ready' }, { condition: 'count >= 1', value: 'One' }] }] };
    expect(getComputedLabelValue(config, 'label', { count: 2 }, evaluateRowCondition)).toBe('Ready');
    expect(getComputedLabelValue(config, 'label', { count: 0 }, evaluateRowCondition)).toBe('Waiting');
    expect(getComputedLabelValue(undefined, 'label', {}, evaluateRowCondition)).toBe('');
    expect(getComputedLabelValue({ columns: [{ field: 'label', type: 'computedLabel' }] }, 'label', {}, evaluateRowCondition)).toBe('');
  });

  it('normalizes numeric progress, clamps bounds and applies conditional presentation', () => {
    const config: TableComponentConfig = { columns: [{ field: 'progress', type: 'progressBar', progressBar: { sourceField: 'done', maxField: 'total', max: 4, color: '#000', colorRules: [{ condition: ' ', color: 'bad' }, { condition: 'progress >= 4', color: '#080' }], trackColor: '#eee', height: 8, width: 100, showValue: false } }] };
    expect(getProgressBarValue(config, 'progress', { done: '8', total: '4' }, evaluateRowCondition)).toEqual({ value: 8, max: 4, percent: 100, color: '#080', trackColor: '#eee', height: 8, width: 100, showValue: false });
    expect(getProgressBarValue(config, 'progress', { done: -2, total: 'invalid' }, evaluateRowCondition)).toMatchObject({ value: -2, max: 4, percent: 0, color: '#000' });
    expect(getProgressBarValue(config, 'progress', { done: Infinity, total: 0 }, evaluateRowCondition)).toMatchObject({ value: 0, max: 0, percent: 0 });
    expect(getProgressBarValue({ columns: [{ field: 'progress', type: 'progressBar' }] }, 'progress', {}, evaluateRowCondition)).toEqual({ value: 0, max: 0, percent: 0, color: '#4d9f24', trackColor: '#e7e5df', height: 12, width: 260, showValue: true });
    expect(getProgressBarValue(undefined, 'progress', {}, evaluateRowCondition)).toBeUndefined();
  });
});

describe('array rows and lookup fallbacks', () => {
  it('preserves disabled array sources and gives primitive or unidentified children stable index identities', () => {
    const rows = [{ id: 'parent', items: [3, null, { key: { id: 2 } }] }];
    expect(isTableArraySourceEnabled(undefined)).toBe(false);
    expect(isTableArraySourceEnabled({ arraySource: { enabled: true, field: ' ', rowIdentityField: 'key' } })).toBe(false);
    expect(applyTableArraySource(rows, undefined)).toBe(rows);
    expect(applyTableArraySource(rows, { arraySource: { enabled: false, field: 'items', rowIdentityField: 'key' } })).toBe(rows);
    const result = applyTableArraySource(rows, { arraySource: { enabled: true, field: 'items', rowIdentityField: 'key' } });
    expect(result).toMatchObject([{ _id: 'parent:items:0' }, { _id: 'parent:items:1' }, { _id: 'parent:items:{"id":2}' }]);
    expect(getArraySourceMutationTarget(result[2])).toMatchObject({ parentId: 'parent', rowIdentity: { id: 2 }, index: 2 });
    expect(getArraySourceMutationTarget(undefined)).toBeUndefined();
    expect(applyTableArraySource([{ items: null }], { arraySource: { enabled: true, field: 'items', rowIdentityField: 'key' } })).toEqual([]);
  });

  it('collects unique valid lookups from visible and nested columns', () => {
    const lookup = { schemaName: 'people', labelField: 'name' };
    expect(collectTableLookupConfigs({ columns: [{ field: 'owner', type: 'lookupLabel', lookup }, { field: 'bad', type: 'lookupLabel', lookup: { schemaName: '', labelField: '' } }], nestedRows: { columns: [{ field: 'owner', type: 'lookupLabel', lookup }] } })).toEqual([lookup]);
    expect(collectTableLookupConfigs(undefined)).toEqual([]);
    const column = { field: 'owner', type: 'lookupLabel' as const, fallbackValue: 'Unknown', lookup };
    for (const value of [undefined, null, 'missing']) expect(getLookupLabelValue(column, { owner: value })).toBe('Unknown');
    expect(getLookupLabelValue(column, { owner: 1 }, new Map([['people::_id::name', [{ _id: 1, name: 0 }]]]))).toBe('0');
    expect(getLookupLabelValue(column, { owner: 1 }, new Map([['people::_id::name', [{ _id: 1, name: '' }]]]))).toBe('Unknown');
    expect(getLookupLabelValue({ field: 'owner' }, {})).toBe('');
    expect(getLookupLabelValue({ field: 'owner' }, { owner: 'raw' })).toBe('raw');
  });

  it('normalizes primitive nested rows and supplies date metadata without requiring a translator', () => {
    const rows = [{ _id: 'p', items: [4, null, { createdAt: '2026-12-01' }] }];
    expect(applyTableNestedRows(rows, undefined)).toBe(rows);
    const [row] = applyTableNestedRows(rows, { nestedRows: { enabled: true, field: 'items', header: 'Entries', columns: [{ field: ' ' }, { field: 'createdAt', type: 'date', dateFormat: 'YYYY-MM-DD' }] } });
    expect(row.collapsible?.collapsibleHeader).toBe('Entries');
    expect(row.collapsible?.collapsibleRows).toEqual([{ value: 4 }, { value: null }, { createdAt: '2026-12-01' }]);
    expect(row.collapsible?.collapsibleColumns).toEqual([{ key: 'createdAt', isSortable: false }]);
    expect(row.collapsible?.collapsibleRowKeys).toEqual([{ key: 'createdAt', isDate: true, dateFormat: 'YYYY-MM-DD' }]);
  });
});
