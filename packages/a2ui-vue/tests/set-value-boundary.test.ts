/**
 * Phase 3 Layer B: the `setValue` static-literal no-op boundary.
 *
 * A form component whose `value` is a STATIC literal (not a `{path}` binding)
 * has no `setValue` key in its resolved view props (see `node-view.ts`
 * `toViewProps` — the setter is installed only for resolved bindings), so the
 * component's `props.props.setValue?.(...)` optional call is a no-op. This test
 * pins the observable contract: toggling does not throw and no data-model path
 * is created, because there is no binding to write to.
 */

import {describe, it, expect} from 'vitest';
import {renderA2uiComponent} from './utils';
import {CheckBox} from '../src/v0_9/catalog/basic';

describe('setValue static-literal no-op boundary', () => {
  it('toggling a statically-valued checkbox does not throw or create a data path', async () => {
    // Static literal `value` — deliberately NOT a `{path}` binding.
    const {surface, view} = renderA2uiComponent(CheckBox, {
      label: 'Static',
      value: false,
    });

    const input = view.find('input[type="checkbox"]').element as HTMLInputElement;
    input.checked = true;

    // Toggling must not throw (the `setValue?.(...)` optional call is a no-op
    // for a static literal — no setter is installed for non-binding values).
    expect(() => {
      input.dispatchEvent(new Event('change'));
    }).not.toThrow();
    await new Promise(resolve => setTimeout(resolve, 0));

    // No binding was written: the data model still has no leaf paths.
    expect(surface.dataModel.get('/')).toEqual({});

    view.unmount();
  });
});
