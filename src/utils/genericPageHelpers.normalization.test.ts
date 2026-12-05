import { describe, expect, it } from 'vitest';
import { getFieldLabel, normalizeContainer, normalizeField } from './genericPageHelpers';

describe('legacy collection metadata normalization', () => {
  it('retains authorization and nested action input settings from PascalCase responses', () => {
    const result = normalizeContainer({
      ID: 'records-id', SchemaName: 'records',
      Fields: [{ Name: 'enabled', Type: 'boolean', IsAuthorized: true, AuthorizeRole: ['viewer'],
        Frontend: { DisplayName: 'Enabled', Actions: [{ ID: 'edit', Kind: 'update', Enabled: false,
          FormFields: [{ FormKey: 'enabled', Type: 'checkbox', Required: false, DefaultValue: false }],
        }], FilterPanel: { Inputs: [{ FormKey: 'query', Type: 'text', Label: 'Search' }] } },
      }],
      Frontend: { Actions: [{ Kind: 'delete', Enabled: false }], FilterPanel: { Inputs: [{ FormKey: 'status', Type: 'select' }] } },
    });
    expect(result).toMatchObject({ id: 'records-id', schemaName: 'records',
      fields: [{ name: 'enabled', type: 'boolean', isAuthorized: true, authorizeRole: ['viewer'], frontend: {
        displayName: 'Enabled', actions: [{ id: 'edit', kind: 'update', enabled: false, formFields: [{ formKey: 'enabled', type: 'checkbox', required: false, defaultValue: false }] }],
        filterPanel: { inputs: [{ formKey: 'query', type: 'text', label: 'Search' }] },
      } }],
      frontend: { actions: [{ kind: 'delete', enabled: false }], filterPanel: { inputs: [{ formKey: 'status', type: 'select' }] } },
    });
  });

  it('prefers explicitly supplied camelCase metadata, including false authorization flags', () => {
    const result = normalizeField({ name: 'current', Name: 'legacy', type: 'number', Type: 'string',
      isAuthorized: false, IsAuthorized: true,
      children: [{ name: 'child', type: 'string' }],
      frontend: { displayName: 'Current', actions: [{ kind: 'update', enabled: false, formFields: [{ formKey: 'amount', type: 'number', required: false }] }], filterPanel: { inputs: [{ formKey: 'owner', type: 'text' }] } },
      Frontend: { DisplayName: 'Legacy' },
    });
    expect(result).toMatchObject({ name: 'current', type: 'number', isAuthorized: false, children: [{ name: 'child' }], frontend: { displayName: 'Current', actions: [{ enabled: false, formFields: [{ formKey: 'amount', required: false }] }], filterPanel: { inputs: [{ formKey: 'owner' }] } } });
    expect(getFieldLabel(result)).toBe('Current');
  });

  it('provides usable empty collection defaults and human-readable labels for unconfigured fields', () => {
    expect(normalizeContainer({})).toMatchObject({ id: '', schemaName: '', fields: [], pipelines: [], workflows: [], isAuthContainer: false });
    expect(normalizeField({})).toMatchObject({ name: '', type: '', children: [] });
    expect(getFieldLabel({ name: 'order_total-value', type: 'number' })).toBe('Order total value');
  });
});
