/*
 * Copyright 2024 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import {describe, expect, it} from 'vitest';

import {ResponsePart} from '../../src/parser/response_part.js';

describe('ResponsePart', () => {
  it('defaults to an empty text-only part', () => {
    const part = new ResponsePart();
    expect(part.text).toBe('');
    expect(part.a2uiRaw).toBeNull();
    expect(part.a2uiJson).toBeNull();
    expect(part.isFinal).toBe(true);
    expect(part.hasA2ui).toBe(false);
  });

  it('marks a part as A2UI when raw content is present', () => {
    const part = new ResponsePart('', '[{"id":"a"}]', null, true);
    expect(part.hasA2ui).toBe(true);
  });
});
