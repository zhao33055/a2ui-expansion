/*
 * Copyright 2026 JasonZhao <heqizhao@aliyun.com>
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

/**
 * Image (← React `catalog-components.test.tsx` → "Image" describe block).
 *
 * Covers: url + object-fit mapping, description → alt text, and the avatar
 * variant's sizing (border-radius 50% + the `--a2ui-image-avatar-size` token).
 */

import {describe, it, expect} from 'vitest';
import {renderA2uiComponent} from '../../../../../tests/utils';
import {Image} from '../index';

describe('Image', () => {
  it('renders image with url and object-fit', () => {
    const {view} = renderA2uiComponent(Image, {
      url: 'https://example.com/img.png',
      fit: 'cover',
    });
    const img = view.find('img').element as HTMLImageElement;
    expect(img.src).toBe('https://example.com/img.png');
    expect(img.style.objectFit).toBe('cover');
  });

  it('renders image with description as alt text', () => {
    const {view} = renderA2uiComponent(Image, {
      url: 'url',
      description: 'A beautiful sunset',
    });
    const img = view.find('img').element as HTMLImageElement;
    expect(img.alt).toBe('A beautiful sunset');
  });

  it('applies variant-specific styling (avatar)', () => {
    const {view} = renderA2uiComponent(Image, {
      url: 'url',
      variant: 'avatar',
    });
    const img = view.find('img').element as HTMLImageElement;
    expect(img.style.borderRadius).toBe('50%');
    expect(img.style.width).toBe('var(--a2ui-image-avatar-size, 40px)');
  });
});
