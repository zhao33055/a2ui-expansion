# a2ui-vue

Vue 3 renderer for A2UI (Agent-to-User Interface) — enables AI agents to
generate rich, interactive user interfaces through declarative JSON.

`a2ui-vue` is the Vue port of [`@a2ui/react`](https://github.com/a2ui/renderers/tree/main/renderers/react).
It does exactly three things, and leaves everything else to
`@a2ui/web_core`:

1. **Maps A2UI component types to Vue components** — the `basicCatalog` of 18
   components, plus `createComponentImplementation` for your own.
2. **Subscribes to `web_core` state and drives Vue re-renders** — via
   `shallowRef` + `web_core`'s `effect`, never a deep `reactive()` proxy of the
   surface model.
3. **Forwards user actions back to the server** — each surface emits an
   `action` event carrying the resolved payload.

It never writes protocol code. JSONL parsing, message dispatch, the data model,
JSON Pointer resolution, expression evaluation, and schema validation all come
from `@a2ui/web_core`.

## Features

- **v0.9 Native** — built specifically for the A2UI v0.9 protocol.
- **Deep Reactivity** — powered by the A2UI Generic Binder (from `web_core`)
  for automatic, fine-grained updates; bridged into Vue with `shallowRef`.
- **Strongly Typed** — inferred prop types from the Zod component schemas.
- **Extensible** — define custom component catalogs with `createComponentImplementation`.
- **Multi-Surface** — render independent UI surfaces side by side.
- **Self-Contained Styles** — the basic catalog injects its own structural CSS
  at runtime (no CSS Modules, no build-config requirement).

## Installation

```bash
npm install @zhao33055/a2ui-vue @a2ui/web_core
```

`vue` (≥ 3.4) is a peer dependency — add it if you don't have it:

```bash
npm install vue
```

`@a2ui/web_core` must be **pinned to the same version the renderer resolves to**
(0.10.x). The renderer and the host app must share a single protocol-core
instance — install exactly one copy of `@a2ui/web_core`.

## Protocol Versioning

To use the v0.9 implementation, import from the versioned path (the root export
`a2ui-vue` re-exports the same surface):

```typescript
import {A2uiSurface, basicCatalog} from '@zhao33055/a2ui-vue/v0_9';
```

## Quick Start

The Vue renderer works alongside the `MessageProcessor` from
`@a2ui/web_core`. The processor interprets JSON messages from an AI agent and
manages the resulting UI state. The core concepts are:

- **Processor** — receives and interprets the agent's messages.
- **Surface** — an independent rendering area, uniquely identified by a string
  ID, that the agent creates and populates with components.
- **Catalog** — the set of components (e.g. `Text`, `Column`, `Button`)
  available for a surface to use.

The example below creates a processor with the built-in `basicCatalog`, feeds it
a sequence of hardcoded messages, and renders the resulting surface.

```vue
<script setup lang="ts">
import {onBeforeUnmount, onMounted, shallowRef} from 'vue';
import {MessageProcessor} from '@a2ui/web_core/v0_9';
import {A2uiSurface, basicCatalog} from '@zhao33055/a2ui-vue/v0_9';

// 1. Create the processor once.
const processor = new MessageProcessor([basicCatalog], action => {
  console.log('User action:', action); // actions from rendered components
});

// 2. Keep the surface list in a shallowRef (never a deep reactive proxy).
const surfaces = shallowRef(
  Array.from(processor.model.surfacesMap.values()),
);

const sync = () => {
  surfaces.value = Array.from(processor.model.surfacesMap.values());
};

let createdSub: {unsubscribe: () => void};
let deletedSub: {unsubscribe: () => void};

onMounted(() => {
  processor.processMessages(sampleAgentMessages);
  createdSub = processor.onSurfaceCreated(sync);
  deletedSub = processor.onSurfaceDeleted(sync);
});

onBeforeUnmount(() => {
  createdSub?.unsubscribe();
  deletedSub?.unsubscribe();
  processor.model.dispose();
});
</script>

<template>
  <div>
    <div v-if="surfaces.length === 0">Waiting for agent…</div>
    <A2uiSurface v-for="surface in surfaces" :key="surface.id" :surface="surface" />
  </div>
</template>
```

```typescript
// In a real app these messages arrive over WebSocket / SSE from an agent.
// Hardcoded here to show the message format.
const sampleAgentMessages = [
  {
    version: 'v0.9',
    createSurface: {surfaceId: 'main-chat', catalogId: basicCatalog.id},
  },
  {
    version: 'v0.9',
    updateComponents: {
      surfaceId: 'main-chat',
      components: [
        {id: 'root', component: 'Column', children: ['greeting', 'description']},
        {id: 'greeting', component: 'Text', text: {path: '/title'}},
        {id: 'description', component: 'Text', text: {path: '/body'}},
      ],
    },
  },
  {
    version: 'v0.9',
    updateDataModel: {
      surfaceId: 'main-chat',
      path: '/',
      value: {
        title: 'Hello from A2UI!',
        body: 'Replace these messages with real agent responses to build interactive UIs.',
      },
    },
  },
];
```

This renders "Hello from A2UI!". The example demonstrates three message types:

- `createSurface` initializes the rendering surface.
- `updateComponents` defines the UI tree — a `Column` containing two `Text`
  components.
- `updateDataModel` provides the data the components reference via `path`
  bindings (`{path: '/title'}` resolves to the `title` field in the data model).

> The full, runnable end-to-end loop (agent → envelopes → this renderer) lives
> in the sibling [`a2ui-agent-ts` example](../a2ui-agent-ts/examples/minimal_agent/),
> which renders live agent output in a zero-build browser client.

## Defining Custom Components

A2UI v0.9 strictly separates a component's **API** (Zod schema) from its
**implementation** (a presentational Vue SFC).

### 1. Define the component API

Use Zod to define the properties. `CommonSchemas` from `web_core` enables
automatic binding for A2UI primitives.

```typescript
import {z} from 'zod';
import {CommonSchemas} from '@a2ui/web_core/v0_9';

export const MyProfileApi = {
  name: 'Profile',
  schema: z.object({
    username: CommonSchemas.DynamicString, // literal "Alice" or {path: "/user/name"}
    bio: CommonSchemas.DynamicString,
    avatarUrl: CommonSchemas.DynamicString,
    onEdit: CommonSchemas.Action, // resolves to a clickable () => void
    isEditable: CommonSchemas.DynamicBoolean,
    // Add 'checks' for validation support (standard in v0.9 interactive components)
    checks: CommonSchemas.Checkable.shape.checks,
  }),
};
```

### 2. Create the Vue implementation

The SFC is purely presentational. It receives
`VueA2uiComponentProps<T>` — a `{props, buildChild, context}` bag where `props`
is **already resolved** (the Generic Binder ran before the SFC renders).

```vue
<!-- MyProfile.vue -->
<script setup lang="ts">
import type {MyProfileApi} from './MyProfileApi';
import type {ResolvedProps, VueA2uiComponentProps} from '@zhao33055/a2ui-vue/v0_9';

const props = defineProps<VueA2uiComponentProps<ResolvedProps<typeof MyProfileApi>>>();

// props.props.username is a 'string' (resolved from DynamicString)
// props.props.onEdit is '() => void' (resolved from Action)
</script>

<template>
  <div class="profile-widget">
    <img :src="props.props.avatarUrl ?? ''" :alt="props.props.username" />
    <h2>{{ props.props.username }}</h2>
    <p>{{ props.props.bio }}</p>

    <button
      v-if="props.props.isEditable"
      :disabled="props.props.isValid === false"
      @click="props.props.onEdit"
    >
      Edit Profile
    </button>

    <div v-for="(err, i) in props.props.validationErrors ?? []" :key="i" class="error-hint">
      {{ err }}
    </div>
  </div>
</template>
```

Wrap the SFC in `createComponentImplementation` so the node layer can render it:

```typescript
import {createComponentImplementation} from '@zhao33055/a2ui-vue/v0_9';
import {MyProfileApi} from './MyProfileApi';
import MyProfileSFC from './MyProfile.vue';

export const MyProfile = createComponentImplementation(MyProfileApi, MyProfileSFC);
```

`buildChild` (on `props`) renders child nodes by id — call `buildChild(id)` for
each child reference and it returns a VNode.

### Binderless components

For advanced cases where you want direct access to the raw
`ComponentContext` (no automatic binding), use
`createBinderlessComponentImplementation`. Its SFC receives
`{context, buildChild}` — no resolved `props` bag — and reads values from the
context itself.

```typescript
import {createBinderlessComponentImplementation} from '@zhao33055/a2ui-vue/v0_9';

export const RawInspector = createBinderlessComponentImplementation(
  InspectorApi,
  RawInspectorSFC, // SFC with props {context, buildChild}
);
```

### Defining catalogs

Group your components and logic functions into a `Catalog` and pass it to the
`MessageProcessor`:

```typescript
import {Catalog, createFunctionImplementation} from '@a2ui/web_core/v0_9';
import {z} from 'zod';

const myCheckFunc = createFunctionImplementation(
  {
    name: 'is_admin',
    returnType: 'boolean',
    schema: z.object({role: z.string()}),
  },
  args => args.role === 'admin',
);

export const myCatalog = new Catalog(
  'https://example.com/catalogs/v1.json',
  [MyProfile, RawInspector], // VueComponentImplementation[]
  [myCheckFunc], // FunctionImplementation[]
);
```

## Basic Catalog Components

The `a2ui-vue` package ships a `basicCatalog` with standard components:

- **Layout**: `Row`, `Column`, `List`, `Card`, `Tabs`, `Modal`, `Divider`
- **Content**: `Text`, `Image`, `Icon`, `Video`, `AudioPlayer`
- **Input**: `Button`, `TextField`, `CheckBox`, `ChoicePicker`, `Slider`,
  `DateTimeInput`

(18 components, a 1:1 port of the React basic catalog.)

## Styling

The basic catalog is self-contained. On mount, the first component injects two
style sheets via `adoptedStyleSheets` (idempotent, guarded by a `Set<Document>`):

- `web_core`'s `:root` theme variables, and
- this package's consolidated structural stylesheet (`.a2ui-*` class
  selectors).

So there is **no CSS Modules and no build-config requirement** to render the
basic catalog — just mount a component and the styles appear.

Customize by overriding the exposed CSS custom properties:

```css
/* Override the theme tokens web_core declares on :root. */
.a2ui-surface {
  --a2ui-color-primary: #1a7f37;
  --a2ui-spacing-m: 8px;
  --a2ui-color-on-background: #1b1b1f;
}
```

The structural stylesheet uses low-specificity `.a2ui-*` selectors so host
page CSS can override them without `!important` where needed.

## Security

> The sample code is for demonstration and illustrates the mechanics of A2UI.
> When building production applications, treat any agent operating outside your
> direct control as a potentially untrusted entity.

All operational data received from an external agent — including its messages
and UI definitions — should be handled as untrusted input. Malicious agents
could attempt to spoof legitimate interfaces (phishing), inject malicious
scripts via property values (XSS), or generate excessive layout complexity to
degrade client performance (DoS). If your application supports optional
embedded content (iframes, web views), additional care must be taken to prevent
exposure to malicious external sites.

**Developer responsibility**: failing to properly validate data and strictly
sandbox rendered content can introduce severe vulnerabilities. Developers are
responsible for implementing appropriate security measures — input
sanitization, Content Security Policies (CSP), and secure credential handling —
to protect their systems and users.

## Development

This package is built with **Rolldown** (not Vite) and produces dual ESM/CJS
output.

```bash
npm install         # pnpm in the monorepo workspace
npm run build       # rolldown build (dist/: ESM + CJS + .d.ts)
npm run typecheck   # vue-tsc --noEmit (zero errors)
npm test            # vitest run
npm run lint        # eslint src
```

Testing uses **Vitest** + `@vue/test-utils`. Component behavior tests are
ported 1:1 from the official `web_core` / React reference suites. A separate
conformance run (`conformance.vitest.config.ts`) executes the A2UI
`conformance/` vectors that exercise the rendering layer (accessibility,
validator).

### Package layout

```
src/v0_9/
├── A2uiSurface.vue          # surface entry (← React A2uiSurface.tsx)
├── A2uiNode.vue             # recursive component-tree renderer (← node-view.tsx)
├── adapter.ts               # createComponentImplementation (← adapter.tsx)
├── index.ts                 # public surface
└── catalog/basic/
    ├── components/          # 18 .vue SFCs
    ├── composables/         # useMarkdown, useBasicCatalogStyles
    ├── context/             # provide/inject surface context
    └── index.ts             # assembles basicCatalog
```
