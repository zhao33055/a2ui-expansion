# Documentation (文档索引)

> English | [中文](./DOCUMENTATION.zh-CN.md)

This project is a **derivative implementation** of [A2UI](https://github.com/a2ui-project/a2ui)
(a community protocol originally developed by Google LLC). The **authoritative
documentation for the A2UI protocol lives on the official site** and is not
vendored into this repository, so it never goes stale.

- 🌐 Official documentation: **<https://a2ui.org>**
- 📦 Source: <https://github.com/a2ui-project/a2ui> (protocol docs under [`docs/public`](https://github.com/a2ui-project/a2ui/tree/main/docs/public))
- 📜 Spec versions: **v0.9.1 (current)** · v1.0 (candidate) · v0.9 · v0.8 (legacy)

The packages in this repository implement/extend:

| Package | Spec target |
| --- | --- |
| [`a2ui-vue`](../packages/a2ui-vue) | A2UI **v0.9** protocol + basic catalog (see `packages/a2ui-vue/v0_9`) |
| [`agent-sdk-ts`](../packages/a2ui-agent-ts) | Agent-side prompt generation / response parsing for A2UI (ported from the official Python SDK) |

## Quick links (most common)

- [What is A2UI?](https://a2ui.org/introduction/what-is-a2ui/)
- [Quickstart](https://a2ui.org/quickstart/)
- [A2UI v0.9.1 Protocol Spec](https://a2ui.org/specification/v0.9.1-a2ui/) (current)
- [Basic Catalog Implementation Guide (v0.9.1)](https://a2ui.org/specification/v0.9.1-basic-catalog-implementation-guide/)
- [Component Gallery](https://a2ui.org/reference/components/)
- [Message Reference](https://a2ui.org/reference/messages/)

## Full official documentation map

### Introduction & FAQ
- [What is A2UI?](https://a2ui.org/introduction/what-is-a2ui/)
- [Who is it For?](https://a2ui.org/introduction/who-is-it-for/)
- [How Can I Use It?](https://a2ui.org/introduction/how-to-use/)
- [How Does A2UI Compare?](https://a2ui.org/introduction/agent-ui-ecosystem/)

### Quickstart
- [Quickstart](https://a2ui.org/quickstart/)

### A2UI Composer
- [Composer](https://a2ui.org/composer/)
- [Composer Renderer Integration](https://a2ui.org/composer/composer_renderer_integration/)

### Concepts
- [Overview](https://a2ui.org/concepts/overview/)
- [Glossary](https://a2ui.org/concepts/glossary/)
- [Data Flow](https://a2ui.org/concepts/data-flow/)
- [Components & Structure](https://a2ui.org/concepts/components/)
- [Data Binding](https://a2ui.org/concepts/data-binding/)
- [Catalogs](https://a2ui.org/concepts/catalogs/)
- [Transports](https://a2ui.org/concepts/transports/)
- [Actions](https://a2ui.org/concepts/actions/)

### Guides
- [Client Setup](https://a2ui.org/guides/client-setup/)
- [Agent Development](https://a2ui.org/guides/agent-development/)
- [Use A2UI with Any Agent Framework & Harness](https://a2ui.org/guides/a2ui-with-any-agent-framework/)
- [Renderer Development](https://a2ui.org/guides/renderer-development/)
- [Defining Your Own Catalog](https://a2ui.org/guides/defining-your-own-catalog/)
- [Authoring Custom Components](https://a2ui.org/guides/authoring-components/)
- [Theming & Styling](https://a2ui.org/guides/theming/)
- **A2UI + MCP**
  - [A2UI over MCP](https://a2ui.org/guides/a2ui_over_mcp/)
  - [MCP Apps in A2UI](https://a2ui.org/guides/mcp-apps-in-a2ui/)
  - [A2UI in MCP Apps](https://a2ui.org/guides/a2ui-in-mcp-apps/)

### Reference
- [Component Gallery](https://a2ui.org/reference/components/)
- [Message Reference](https://a2ui.org/reference/messages/)
- [Renderers (Clients)](https://a2ui.org/reference/renderers/)
- [Agents (Server-side)](https://a2ui.org/reference/agents/)

### Specifications
- **v1.0 (Candidate)**
  - [A2UI Protocol](https://a2ui.org/specification/v1.0-a2ui/)
  - [A2A Extension](https://a2ui.org/specification/v1.0-a2ui-extension-specification/)
  - [Evolution Guide](https://a2ui.org/specification/v1.0-evolution-guide/)
  - [Basic Catalog Guide](https://a2ui.org/specification/v1.0-basic-catalog-implementation-guide/)
- **v0.9.1 (Current)**
  - [A2UI Protocol](https://a2ui.org/specification/v0.9.1-a2ui/)
  - [A2A Extension](https://a2ui.org/specification/v0.9.1-a2ui-extension-specification/)
  - [Evolution Guide](https://a2ui.org/specification/v0.9.1-evolution-guide/)
  - [Basic Catalog Guide](https://a2ui.org/specification/v0.9.1-basic-catalog-implementation-guide/)
- **v0.9 (Previous Stable)** — the spec implemented by `a2ui-vue`
  - [A2UI Protocol](https://a2ui.org/specification/v0.9-a2ui/)
  - [Evolution Guide](https://a2ui.org/specification/v0.9-evolution-guide/)
- **v0.8 (Legacy)**
  - [A2UI Protocol](https://a2ui.org/specification/v0.8-a2ui/)
  - [A2A Extension](https://a2ui.org/specification/v0.8-a2a-extension/)

### Ecosystem & Roadmap
- [A2UI in the World](https://a2ui.org/ecosystem/a2ui-in-the-world/)
- [Community Renderers](https://a2ui.org/ecosystem/renderers/)
- [Community](https://a2ui.org/ecosystem/community/)
- [Roadmap](https://a2ui.org/roadmap/)

### Contributing (upstream project)
- [Releases](https://github.com/a2ui-project/a2ui/blob/main/docs/contributing/release.md)
- [Triage](https://github.com/a2ui-project/a2ui/blob/main/docs/contributing/triage.md)

---

Project-specific documentation lives in each package's README:
[`packages/a2ui-vue/README.md`](../packages/a2ui-vue/README.md) ·
[`packages/a2ui-agent-ts/README.md`](../packages/a2ui-agent-ts/README.md).
