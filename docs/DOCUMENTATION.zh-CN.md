# 文档索引

> [English](./DOCUMENTATION.md) | 中文

本项目是 [A2UI](https://github.com/a2ui-project/a2ui)（一个由 Google LLC 最初开发的社区协议）的
**派生实现**。**A2UI 协议的权威文档托管在官网**，本仓库不复制文档副本，
因此永远不会出现"文档过期"的问题。

- 🌐 官方文档：**<https://a2ui.org>**
- 📦 源码仓库：<https://github.com/a2ui-project/a2ui>（协议文档位于 [`docs/public`](https://github.com/a2ui-project/a2ui/tree/main/docs/public) 目录）
- 📜 规格版本：**v0.9.1（当前）** · v1.0（候选） · v0.9 · v0.8（旧版）

本仓库中的包分别实现/扩展了：

| 包 | 对应的规格 |
| --- | --- |
| [`a2ui-vue`](../packages/a2ui-vue) | A2UI **v0.9** 协议 + basic catalog（见 `packages/a2ui-vue/v0_9`） |
| [`agent-sdk-ts`](../packages/a2ui-agent-ts) | Agent 侧提示词生成 / 响应解析（移植自官方 Python SDK） |

## 常用链接（Quick links）

- [什么是 A2UI？](https://a2ui.org/introduction/what-is-a2ui/)
- [快速上手（Quickstart）](https://a2ui.org/quickstart/)
- [A2UI v0.9.1 协议规格](https://a2ui.org/specification/v0.9.1-a2ui/)（当前版本）
- [Basic Catalog 实现指南（v0.9.1）](https://a2ui.org/specification/v0.9.1-basic-catalog-implementation-guide/)
- [组件画廊（Component Gallery）](https://a2ui.org/reference/components/)
- [消息参考（Message Reference）](https://a2ui.org/reference/messages/)

## 官方文档完整目录

### 介绍与常见问题
- [什么是 A2UI？](https://a2ui.org/introduction/what-is-a2ui/)
- [适用人群（Who is it For?）](https://a2ui.org/introduction/who-is-it-for/)
- [如何使用（How Can I Use It?）](https://a2ui.org/introduction/how-to-use/)
- [A2UI 与同类方案对比](https://a2ui.org/introduction/agent-ui-ecosystem/)

### 快速上手
- [Quickstart](https://a2ui.org/quickstart/)

### A2UI Composer
- [Composer 简介](https://a2ui.org/composer/)
- [Composer 渲染器集成](https://a2ui.org/composer/composer_renderer_integration/)

### 核心概念
- [概述（Overview）](https://a2ui.org/concepts/overview/)
- [术语表（Glossary）](https://a2ui.org/concepts/glossary/)
- [数据流（Data Flow）](https://a2ui.org/concepts/data-flow/)
- [组件与结构（Components & Structure）](https://a2ui.org/concepts/components/)
- [数据绑定（Data Binding）](https://a2ui.org/concepts/data-binding/)
- [目录（Catalogs）](https://a2ui.org/concepts/catalogs/)
- [传输层（Transports）](https://a2ui.org/concepts/transports/)
- [动作（Actions）](https://a2ui.org/concepts/actions/)

### 指南（Guides）
- [客户端搭建（Client Setup）](https://a2ui.org/guides/client-setup/)
- [Agent 开发（Agent Development）](https://a2ui.org/guides/agent-development/)
- [搭配任意 Agent 框架 / Harness 使用 A2UI](https://a2ui.org/guides/a2ui-with-any-agent-framework/)
- [渲染器开发（Renderer Development）](https://a2ui.org/guides/renderer-development/)
- [定义你自己的 Catalog](https://a2ui.org/guides/defining-your-own-catalog/)
- [编写自定义组件](https://a2ui.org/guides/authoring-components/)
- [主题与样式（Theming & Styling）](https://a2ui.org/guides/theming/)
- **A2UI + MCP**
  - [A2UI over MCP](https://a2ui.org/guides/a2ui_over_mcp/)
  - [MCP Apps in A2UI](https://a2ui.org/guides/mcp-apps-in-a2ui/)
  - [A2UI in MCP Apps](https://a2ui.org/guides/a2ui-in-mcp-apps/)

### 参考（Reference）
- [组件画廊](https://a2ui.org/reference/components/)
- [消息参考](https://a2ui.org/reference/messages/)
- [渲染器（客户端）](https://a2ui.org/reference/renderers/)
- [Agents（服务端）](https://a2ui.org/reference/agents/)

### 规格说明（Specifications）
- **v1.0（候选）**
  - [A2UI 协议](https://a2ui.org/specification/v1.0-a2ui/)
  - [A2A 扩展](https://a2ui.org/specification/v1.0-a2ui-extension-specification/)
  - [演进指南](https://a2ui.org/specification/v1.0-evolution-guide/)
  - [Basic Catalog 指南](https://a2ui.org/specification/v1.0-basic-catalog-implementation-guide/)
- **v0.9.1（当前）**
  - [A2UI 协议](https://a2ui.org/specification/v0.9.1-a2ui/)
  - [A2A 扩展](https://a2ui.org/specification/v0.9.1-a2ui-extension-specification/)
  - [演进指南](https://a2ui.org/specification/v0.9.1-evolution-guide/)
  - [Basic Catalog 指南](https://a2ui.org/specification/v0.9.1-basic-catalog-implementation-guide/)
- **v0.9（上一稳定版）** — `a2ui-vue` 所实现的规格
  - [A2UI 协议](https://a2ui.org/specification/v0.9-a2ui/)
  - [演进指南](https://a2ui.org/specification/v0.9-evolution-guide/)
- **v0.8（旧版）**
  - [A2UI 协议](https://a2ui.org/specification/v0.8-a2ui/)
  - [A2A 扩展](https://a2ui.org/specification/v0.8-a2a-extension/)

### 生态与路线图
- [A2UI in the World](https://a2ui.org/ecosystem/a2ui-in-the-world/)
- [社区渲染器](https://a2ui.org/ecosystem/renderers/)
- [社区](https://a2ui.org/ecosystem/community/)
- [路线图（Roadmap）](https://a2ui.org/roadmap/)

### 贡献（上游项目）
- [发布流程（Releases）](https://github.com/a2ui-project/a2ui/blob/main/docs/contributing/release.md)
- [Issue 分诊（Triage）](https://github.com/a2ui-project/a2ui/blob/main/docs/contributing/triage.md)

---

本项目自身的文档见各包的 README：
[`packages/a2ui-vue/README.md`](../packages/a2ui-vue/README.md) ·
[`packages/a2ui-agent-ts/README.md`](../packages/a2ui-agent-ts/README.md)。
