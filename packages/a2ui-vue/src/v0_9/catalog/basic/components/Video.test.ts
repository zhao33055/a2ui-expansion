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
 * Video (← React `catalog-components.test.tsx` → "Video renders video element
 * with source and controls").
 */

import {describe, it, expect} from 'vitest';
import {renderA2uiComponent} from '../../../../../tests/utils';
import {Video} from '../index';

describe('Video', () => {
  it('renders video element with source and controls', () => {
    const {view} = renderA2uiComponent(Video, {url: 'vid.mp4'});
    const video = view.find('video').element as HTMLVideoElement;
    expect(video.src).toContain('vid.mp4');
    expect(video.controls).toBe(true);
  });
});
