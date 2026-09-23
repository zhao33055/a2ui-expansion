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
 *
 * Ported to TypeScript and modified by JasonZhao <heqizhao@aliyun.com>.
 */

/**
 * Core A2UI message types.
 *
 * These mirror the four server-to-client envelope variants defined in
 * `specification/v0_9_1/json/server_to_client.json`:
 * `createSurface`, `updateComponents`, `updateDataModel`, and
 * `deleteSurface`.
 */

/** The protocol version carried on every server-to-client message. */
export type A2uiWireVersion = 'v0.9' | 'v0.9.1';

/** A single UI component instance within a surface. */
export interface ComponentNode {
  /** The component's unique id within its surface. */
  id: string;
  /** The component type and its props (e.g. `{Text: {...}}`). */
  [key: string]: unknown;
}

/**
 * A single component in an `updateComponents` message: an id plus a mapping
 * of component type name to its property object.
 */
export interface SurfaceComponent {
  id: string;
  component: Record<string, unknown>;
}

/**
 * The data model for a surface: a nested object tree that components bind to.
 */
export interface DataModel {
  [key: string]: unknown;
}

export interface CreateSurfaceMessage {
  version: A2uiWireVersion;
  createSurface: {
    surfaceId: string;
    catalogId: string;
    theme?: Record<string, unknown>;
    sendDataModel?: boolean;
  };
}

export interface UpdateComponentsMessage {
  version: A2uiWireVersion;
  updateComponents: {
    surfaceId: string;
    components: SurfaceComponent[];
  };
}

export interface UpdateDataModelMessage {
  version: A2uiWireVersion;
  updateDataModel: {
    surfaceId: string;
    path?: string;
    value?: unknown;
  };
}

export interface DeleteSurfaceMessage {
  version: A2uiWireVersion;
  deleteSurface: {
    surfaceId: string;
  };
}

/**
 * The four-variant server-to-client envelope. Exactly one of the four message
 * keys must be present alongside `version`.
 */
export type A2uiEnvelope =
  CreateSurfaceMessage | UpdateComponentsMessage | UpdateDataModelMessage | DeleteSurfaceMessage;

/** A raw A2UI message as parsed from the wire (before narrowing). */
export type A2uiMessage = Record<string, unknown>;
