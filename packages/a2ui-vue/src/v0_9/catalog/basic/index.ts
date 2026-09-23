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
 * A2UI v0.9 basic catalog (← React `catalog/basic/index.ts`).
 *
 * Phase 1 registers the three components in the minimal loop (Text, Column,
 * Button). The remaining 16 land in Phase 2. The catalog id matches the React
 * renderer's constant so `createSurface` payloads that reference the basic
 * catalog resolve against this one.
 *
 * Each `.vue` SFC is the innermost presentational component. Here we wrap it in
 * `createComponentImplementation` to produce the `VueComponentImplementation`
 * objects the `Catalog` / node layer consume — the exact point where the React
 * renderer's `export const Text = createComponentImplementation(TextApi, jsx)`
 * lives.
 */

import {Catalog} from '@a2ui/web_core/v0_9';
import {
  AudioPlayerApi,
  ButtonApi,
  CardApi,
  CheckBoxApi,
  ChoicePickerApi,
  ColumnApi,
  DateTimeInputApi,
  DividerApi,
  IconApi,
  ImageApi,
  ListApi,
  ModalApi,
  RowApi,
  SliderApi,
  TabsApi,
  TextApi,
  TextFieldApi,
  VideoApi,
  BASIC_FUNCTIONS,
} from '@a2ui/web_core/v0_9/basic_catalog';
import {createComponentImplementation, type VueComponentImplementation} from '../../adapter';

import TextSFC from './components/Text.vue';
import ColumnSFC from './components/Column.vue';
import ButtonSFC from './components/Button.vue';
import DividerSFC from './components/Divider.vue';
import IconSFC from './components/Icon.vue';
import ImageSFC from './components/Image.vue';
import CardSFC from './components/Card.vue';
import RowSFC from './components/Row.vue';
import ListSFC from './components/List.vue';
import TabsSFC from './components/Tabs.vue';
import ModalSFC from './components/Modal.vue';
import VideoSFC from './components/Video.vue';
import AudioPlayerSFC from './components/AudioPlayer.vue';
import CheckBoxSFC from './components/CheckBox.vue';
import SliderSFC from './components/Slider.vue';
import TextFieldSFC from './components/TextField.vue';
import ChoicePickerSFC from './components/ChoicePicker.vue';
import DateTimeInputSFC from './components/DateTimeInput.vue';

export * from './context/markdownContext';

export const Text: VueComponentImplementation = createComponentImplementation(TextApi, TextSFC);
export const Column: VueComponentImplementation = createComponentImplementation(ColumnApi, ColumnSFC);
export const Button: VueComponentImplementation = createComponentImplementation(ButtonApi, ButtonSFC);
export const Divider: VueComponentImplementation = createComponentImplementation(DividerApi, DividerSFC);
export const Icon: VueComponentImplementation = createComponentImplementation(IconApi, IconSFC);
export const Image: VueComponentImplementation = createComponentImplementation(ImageApi, ImageSFC);
export const Card: VueComponentImplementation = createComponentImplementation(CardApi, CardSFC);
export const Row: VueComponentImplementation = createComponentImplementation(RowApi, RowSFC);
export const List: VueComponentImplementation = createComponentImplementation(ListApi, ListSFC);
export const Tabs: VueComponentImplementation = createComponentImplementation(TabsApi, TabsSFC);
export const Modal: VueComponentImplementation = createComponentImplementation(ModalApi, ModalSFC);
export const Video: VueComponentImplementation = createComponentImplementation(VideoApi, VideoSFC);
export const AudioPlayer: VueComponentImplementation = createComponentImplementation(
  AudioPlayerApi,
  AudioPlayerSFC,
);
export const CheckBox: VueComponentImplementation = createComponentImplementation(
  CheckBoxApi,
  CheckBoxSFC,
);
export const Slider: VueComponentImplementation = createComponentImplementation(SliderApi, SliderSFC);
export const TextField: VueComponentImplementation = createComponentImplementation(
  TextFieldApi,
  TextFieldSFC,
);
export const ChoicePicker: VueComponentImplementation = createComponentImplementation(
  ChoicePickerApi,
  ChoicePickerSFC,
);
export const DateTimeInput: VueComponentImplementation = createComponentImplementation(
  DateTimeInputApi,
  DateTimeInputSFC,
);

const basicComponents: VueComponentImplementation[] = [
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
];

export const basicCatalog = new Catalog<VueComponentImplementation>(
  'https://a2ui.org/specification/v0_9/catalogs/basic/catalog.json',
  basicComponents,
  BASIC_FUNCTIONS,
);
