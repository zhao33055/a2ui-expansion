/*
 * Copyright 2024 Google LLC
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
 *
 * This file is adapted from @a2ui/react (A2UI, https://github.com/a2ui-project/a2ui) and modified by JasonZhao <heqizhao@aliyun.com>.
 */

/**
 * A2UI v0.9 renderer entry.
 *
 * Public surface: the surface + node components, the adapter factories and the
 * component-implementation type, the surface context, and the basic catalog.
 * The protocol layer (message processing, state, validation) stays in
 * `@a2ui/web_core` and is deliberately not re-exported here.
 */

export {default as A2uiSurface} from './A2uiSurface.vue';
export {default as A2uiNode} from './A2uiNode.vue';
export {
  createComponentImplementation,
  createBinderlessComponentImplementation,
  type VueComponentImplementation,
} from './adapter';
export {SURFACE_KEY, useA2uiSurface} from './context/surfaceContext';
export {
  basicCatalog,
  Text,
  Column,
  Button,
  Divider,
  Icon,
  Image,
  Card,
  Row,
  List,
  Tabs,
  Modal,
  Video,
  AudioPlayer,
  CheckBox,
  Slider,
  TextField,
  ChoicePicker,
  DateTimeInput,
} from './catalog/basic';
export type {
  ResolvedProps,
  ResolvedChildRef,
  SfcBuildChild,
  VueA2uiComponentProps,
} from './types';
export type {NodeBuildChild, NodeViewHandle} from './node-view';
export {LoadingPlaceholder, UnresolvedChildReference} from './placeholders';
