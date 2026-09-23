# CLAUDE.md — A2UI Agent SDK (TypeScript)

> 此文件是 Claude Code 的主上下文入口。每次会话启动时自动读取。

## 项目概述

将 Python `agent_sdks/python/a2ui_agent/` 重写为 TypeScript SDK，技术栈：

- **构建**：Rolldown（dual ESM/CJS）
- **测试**：Vitest（unit + conformance 两个 project）
- **Lint**：ESLint flat config（继承根 `eslint.preset.mjs` / gts）
- **格式化**：Prettier（继承根 `.prettierrc`）
- **包管理**：pnpm（workspace，根目录 `pnpm-workspace.yaml`）

源仓库：`C:\Users\Jason\Documents\github\a2ui`
本包路径：`agent_sdks/typescript/a2ui_agent/`

## 关键约束

1. **不重复造轮子**：zod schema、MessageProcessor 复用 `@a2ui/web_core`
2. **目录镜像 Python**：`src/{schema/, parser/, inference_formats/direct_json/, a2a/}`
3. **硬尺子**：`conformance/agent/*.yaml` 是 P2/P3/P4 的验收依据
4. **增量验证**：conformance runner 使用 handler 注册表，未注册的 action 自动 skip

## 工作流程

1. 读取 `harness/phases/phase-N.md` 了解当前阶段的交付物和验收标准
2. 读取 `harness/conformance-spec.md` 了解 conformance 向量格式
3. 实现 `src/` 中的代码
4. 在 `test/conformance/handlers.ts` 注册对应 handler
5. 运行验收命令（见各 phase 文件）
6. 全部 pass 后标记阶段完成，进入下一阶段

## 五个标准脚本

```bash
pnpm build           # tsc --emitDeclarationOnly → rolldown dual ESM/CJS
pnpm lint            # eslint . (继承根 gts preset)
pnpm test            # vitest run (unit + conformance)
pnpm format:check    # prettier --check .
pnpm test:conformance # vitest run --project conformance
```

## 阶段依赖

```
P0 → P1 → P2 → P3 → P4 → (P5 可选) → P6
          └──── 校验内核是 P2–P4 的公共地基 ────┘
```

## 目录结构

详见 `harness/structure.md`
