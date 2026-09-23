# a2ui-vue 进度跟踪 (PROGRESS)

> 每个 Phase / 任务完成后更新此文件，方便下次会话直接续做。
> 启动新会话第一句: "读 AGENTS.md + docs/QUALITY.md + PROGRESS.md。当前 Phase [X]，续做。"

**最后更新: 2026-09-21** · 分支 `main` · 参照仓库 `C:/Users/Jason/Documents/github/a2ui` (只读)

---

## 当前状态

- **Phase 0 (脚手架): ✅ 完成**
- **Phase 1 (最小闭环: Text / Column / Button): ✅ 完成 + change-reviewer 审查「通过」+ tag `phase-1-minimal-loop`**
- **Phase 2 (其余 16 组件, 分三层逐层验收): ✅ 全部完成 + change-reviewer 审查「通过」+ commit `98b9108` + tag `phase-2-all-components`**
- **Phase 3 (高级特性, 分三层逐层验收): ✅ 全部完成** — 结论: 6 项全部是「宿主集成验收测试 + 文档」, **0 新渲染组件 / 0 协议层代码 / 0 新公开导出** (与 React 渲染器对齐: Phase 3 六项在 React 侧同样只是工厂导出 + 宿主/web_core 职责)。
  - **层 A (宿主集成 API 验收): ✅** — `tests/custom-catalog.test.ts` (4 例, 首次验证宿主自定义 zod API 经 `types.ts` 本地类型复刻的泛型推断路径, **types.ts 零改动**) + `tests/custom-functions.test.ts` (2 例, `createFunctionImplementation('is_admin')` 注册进 catalog 函数槽) + `adapter.ts` RenderWrapper 收口 (删 `!binder` 守卫 + 修 binder 重建泄漏, `src/v0_9/adapter.test.ts` 回归证明)。`package.json` **devDependencies** 加 `zod` (宿主自定义 API 必须, 与 React 参照一致, 不进产物)。
  - **层 B (协议特性验收): ✅** — `tests/multi-surface.test.ts` (3 例) + `tests/send-data-model.test.ts` (2 例, `getClientDataModel('v0.9')`, `sendDataModel` 默认 false 均从源码确认) + `tests/set-value-boundary.test.ts` (1 例, 静态字面量 setValue no-op)。0 源文件改动。
  - **层 C (主题验收 + 收尾): ✅** — `tests/theme.test.ts` (2 例: token sheet 注入 + `.a2ui-dark`/`.a2ui-light`/`color-scheme` + 幂等; 暗色机制 = web_core `color-scheme` + 根元素类, 非 `.dark` 类方案)。

  > ✅ **组件数核对 (2026-09-21, change-reviewer 已裁定 = 18)**: React 参照 `catalog/basic/components/` 与 `basicComponents` 数组均为 **18 个注册组件** (+ `ChildList` 渲染辅助件, 非注册组件)。本包 18 个 SFC 与 React **逐一对齐**。「19」系文档把 `ChildList` 误计 —— **已更正** `docs/QUALITY.md`、`docs/COMPLIANCE_CHECKLIST.md`、`docs/CONVENTIONS.md` 三处「19」→「18」。
  - **层 1 (简单组件: Divider / Icon / Image / Card / Row): ✅ 完成, 构建门全绿**
  - **层 2 (中等组件: List / Tabs / Modal / Video / AudioPlayer): ✅ 完成, 构建门全绿**
  - **层 3 (复杂表单: CheckBox / Slider / TextField / ChoicePicker / DateTimeInput): ✅ 完成, 构建门全绿**
- **Phase 4 (合规验证, 分四层逐层验收): ✅ 完成 + change-reviewer 审查「通过」(0 阻塞, 3 条非阻塞已处理 2 条) + commit `cd7b8f1` + tag `phase-4-compliance`** — conformance **92/92** 全过 + visual parity 降级收口 + e2e 录制流回放 + checklist 逐条打勾 + memory 沉淀。
  - **L0 (conformance 主干): ✅** — `conformance.vitest.config.ts` + `tests/conformance/` harness (读只读参照仓 `C:/Users/Jason/Documents/github/a2ui/conformance/` 的 YAML)。data_model 37 (web_core 侧, 天然通过) + message_processor 2 (真实 basicCatalog)。
  - **L1 (validator 域): ✅** — `validator-conformance.test.ts` **45 case 全过** (Ajv2020 + by-key 分支选择 + v0.8 in-place 注入 + Python-jsonschema 消息重渲染 + 路径 append `missingProperty`/`additionalProperty`)。校验逻辑在 harness，渲染器不重实现协议层。
  - **L2 (accessibility 域): ✅** — `accessibility-conformance.test.ts` **4 case 全过**。ARIA 桥 `nodeRootAttrs` (`label`/`description`/`live`/`hidden`，`src/v0_9/node-view.ts`；adapter 两条 render 路径透传) + `accessibility_tree` (`data-a2ui-id` 派生) + axe-core (jsdom, 4 规则可判定)。role gap (dialog/tablist/list) **记录+推迟** (React 参照同样未置，总原则 6)。
  - **L3 (e2e 录制流回放): ✅** — `tests/e2e/restaurant-replay.test.ts`: 4 条官方 v0.9 录制流 + shell-mock list；流式三段 (骨架→控件空值→数据绑定) + action 往返 + `sendDataModel:false` 负例。不依赖 live LLM。
  - **L4 (visual 降级收口): ✅** — `tests/css-policy.test.ts` (`.a2ui-*` 命名空间 / 无 `:host`/`:where()` / `--a2ui-*`+`--_a2ui-*` 覆盖通道 / token 级联) + `tests/visual-parity/PARITY.md` (人工 checklist) + docs 打勾 + `.ai/memory/known-issues.md` 7 条沉淀。像素级 diff 推迟 Phase 5。
  - **change-reviewer 整体审查 (2026-09-21): ✅ 通过 (0 阻塞)** — 8 维度全过 (翻译保真度 / 职责边界零越界 / 响应式桥无泄漏 / Vue 约定 / v0.9.1 命名 / 类型安全无 any / 测试全绿 / 合规无悬空打勾)。3 条非阻塞建议: ① 补 "React v0.9 无 ARIA 桥, Vue 按 spec 补齐, 供上游提 issue" 保真度记录 → **已处理** (`.ai/memory/known-issues.md` 新增条目); ② `change-reviewer.md` 维度 4 CSS 条目 (`:where()`/`:host`) 过期 → 留后续修订子代理 prompt (非本 Phase 范围); ③ `adapter.ts` `as unknown as` cast 加注释 → **已处理**。
  - **commit `cd7b8f1` + tag `phase-4-compliance`** (2026-09-21)。提交范围: a2ui-vue Phase 4 文件 (11 改 + 13 新) + 完整根 `pnpm-lock.yaml` (3 个 test-only devDeps: ajv/axe-core/yaml 必须进 lockfile 才可复现)。`README.md` (误含 `claude --resume` 行) 与 playground / a2ui-agent-ts 工作区改动**未纳入**本 commit。
  - 下一步: **Phase 5 (工程化与发布)** — README 对齐 React 渲染器结构 + 安全章节 (XSS/iframe/CSP) + 截图像素对比 (playwright 双渲染器) + Modal 焦点行为验证 (Phase 4 标「待验证」项)。

构建门 `.ai/checks/build.sh` 当前结果: **全绿** (lint 0 error / vue-tsc 0 error / **60 unit tests pass** / **conformance 92/92 pass** / rolldown build OK)。

### change-reviewer 审查结论 (Phase 1): ✅ 通过 (2026-09-21)
8 维度全过 (翻译保真度 / 职责边界零越界 / 响应式桥无泄漏 / Vue 约定 / v0.9.1 命名 / 类型安全无 any / 测试全绿 / 合规 I.1–I.4+II 可打勾)。
- 已处理: 维度 4 文档漂移 → **已更新 `docs/CONVENTIONS.md` 的 CSS 策略 + SFC 示例** (运行时样式表方案，不再写 `<style scoped>`)。
- 遗留 (非阻塞, 留 Phase 2): ① `adapter.ts` RenderWrapper binder 重建守卫 `if (ctx && !binder)` 对 context 引用变化不重建 (React 是引用变化即重建) — 该 render 自绑定路径 Phase 1 不可达，属前瞻一致性；② `.a2ui-*` 全局选择器宿主覆盖风险 (组件累积后再评估)；③ visual-parity 未建 (Phase 4)。

### change-reviewer 审查结论 (Phase 2 全部 16 组件): ✅ 通过 (2026-09-21, 含 4 条非阻塞)
8 维度全过。构建门复跑确认全绿 (lint 0 / vue-tsc 0 / **40 tests** / build OK)。
- **Q1 组件数 19 vs 18 → 裁定 18**: Vue `basicComponents` 与 React 逐一对齐 (18)；「19」系文档把 `ChildList` 辅助件误计。→ **已更正** 三处文档 `docs/QUALITY.md`、`docs/COMPLIANCE_CHECKLIST.md`、`docs/CONVENTIONS.md`。
- **Q2 `adapter.ts` RenderWrapper `if (ctx && !binder)` 守卫 → 裁定 Phase 2 死路径**: 16 组件都有 `view` → 走 NodeView，从不走 `render`/RenderWrapper。非真实缺陷，**不阻塞**；留 Phase 3 adapter 收口 (删 `!binder` 对齐 React，或整段删除死代码，二选一)。
- **已修 (随本次提交)**: ③ `ChoicePicker.vue` `listClass` 改 `computed` (setup 期 const 读可动态 `displayStyle` 的同类 bug)；④ `TextField.vue` `isLong`/`type` 改 `computed` (同类)。
- **非阻塞备忘 (Phase 4)**: accessibility 若干条目 (Tabs `role`/Modal `dialog`/List `list`) 与 React 参照均有既有缺口，Vue 忠实继承非回归；conformance 时若补需同时向 React 参照提 issue (总原则 6)。

---

## Phase 1 交付清单

### 源文件 (src/v0_9)
| 文件 | 职责 | 对照 React 参照 |
|------|------|----------------|
| `types.ts` | `VueA2uiComponentProps` / `ResolveA2uiProps` 类型族 (npm 0.10.7 未发布，本地复刻) | React `types` (内联于各组件) |
| `context/surfaceContext.ts` | `SURFACE_KEY` InjectionKey + `useA2uiSurface()` | React context |
| `node-view.ts` | `useSignalValue` (web_core signal→shallowRef 桥) + `toViewProps`/`toViewValue` | React `node-view.tsx` |
| `placeholders.ts` | `LoadingPlaceholder` + `UnresolvedChildReference` (WeakMap 去重 dispatchError) | React placeholders |
| `adapter.ts` | `createComponentImplementation` / `createBinderlessComponentImplementation`，`markRaw` impl | React `adapter.tsx` |
| `A2uiSurface.vue` | NodeResolver + `effect` 桥 rootNode→shallowRef | React `A2uiSurface.tsx` |
| `A2uiNode.vue` | 递归渲染，稳定 `computed` buildChild (细粒度重渲染) | React `NodeView`/`RenderFallback` |
| `catalog/basic/index.ts` | 组装 `basicCatalog` (Text/Column/Button) | React `catalog/basic/index.ts` |
| `catalog/basic/utils.ts` | `mapJustify`/`mapAlign`/`getWeightStyle` 纯函数 | React `utils.ts` |
| `catalog/basic/composables/useMarkdown.ts` | Markdown 渲染 composable (race-guard) | React `useMarkdown` |
| `catalog/basic/composables/useBasicCatalogStyles.ts` | 运行时注入 web_core 主题 + 本包结构样式 | React `useBasicCatalogStyles` |
| `catalog/basic/context/markdownContext.ts` | `MARKDOWN_RENDERER_KEY` | React `MarkdownContext` |
| `catalog/basic/styles/basicCatalogStyles.ts` | **单一运行时样式表** (Text+Button 结构 CSS) | React 各 `.module.css` 合并 |
| `catalog/basic/components/{Text,Column,Button,ChildList}.vue` | 3 组件 + ChildList | React 对应 `.tsx` |
| `index.ts` (v0_9 + 包根) | 公开出口 | — |

### 测试文件
| 文件 | 覆盖 |
|------|------|
| `tests/utils.ts` | `renderA2uiComponent` helper (镜像 React `tests/utils.tsx`，StubChild 用 data-testid) |
| `src/v0_9/catalog/basic/components/Text.test.ts` | 静态文本 / 数据模型响应 / heading variant |
| `src/v0_9/catalog/basic/components/Column.test.ts` | flex-column + 子节点解析 |
| `src/v0_9/catalog/basic/components/Button.test.ts` | 点击 dispatch action / checks→isValid 禁用 / 渲染子节点 |
| `src/v0_9/A2uiSurface.test.ts` | 端到端渲染 / 数据变更重渲染 / unmount 后惰性 (无泄漏) |

---

## Phase 2 层 1 交付清单 (Divider / Icon / Image / Card / Row)

> 全部为「纯展示」组件, 参照 React 源码**纯内联 `:style`**, 无 `.module.css` → **未新增** 运行时样式表条目。

### 新增源文件 (src/v0_9/catalog/basic/components)
| 文件 | 职责 | 对照 React 参照 |
|------|------|----------------|
| `Divider.vue` | 主题分隔线, `axis` 控制横/竖 (border-width token 定厚度) | `Divider.tsx` |
| `Icon.vue` | Material Symbols 图标; 名称 camelCase→snake_case + override 表; `{svgPath}` 走内联 `<svg>` | `Icon.tsx` |
| `Image.vue` | `<img>`; `fit`→`object-fit` (`scaleDown`→`scale-down`); `variant` 尺寸预设; `description`→`alt` | `Image.tsx` |
| `Card.vue` | 边框容器, 渲染单个 `child`, `--a2ui-card-*` 变量通道 | `Card.tsx` |
| `Row.vue` | 横向 flex 容器, `justify`/`align`/`weight`, `--a2ui-row-gap` | `Row.tsx` |

### 登记 / 出口
- `catalog/basic/index.ts`: 5 个 `createComponentImplementation(XApi, XSFC)` + 加入 `basicComponents`。
- `src/v0_9/index.ts`: 追加 5 个具名导出 (对齐 React catalog 出口)。

### 测试文件 (与组件同目录)
| 文件 | 覆盖 (移植自 React `tests/v0_9/catalog-components.test.tsx`) |
|------|------|
| `Divider.test.ts` | 横向线厚度 (border-width token) + 纵向线 (width token + height 100%) |
| `Icon.test.ts` | 按名渲染 + `.material-symbols-outlined`; camelCase→snake; 4 组 override |
| `Image.test.ts` | url+object-fit; description→alt; avatar 变体 (50% + avatar-size token) |
| `Row.test.ts` | 横向 flex + 双 `child-c1`/`child-c2` testid |
| `Card.test.ts` | `.a2ui-card` + `child-c1` testid |

### 构建门结果 (2026-09-21)
`./.ai/checks/build.sh` **全绿**: lint 0 error / vue-tsc 0 error / **25 tests pass** (Phase 1 的 12 + 层 1 新增 13) / conformance SKIP / rolldown build OK。

---

## Phase 2 层 2 交付清单 (List / Tabs / Modal / Video / AudioPlayer)

> 本层首次引入**本地 UI 状态** (Tabs `selectedIndex` / Modal `isOpen`, `useState`→`ref`) 与**条件渲染子树**；List 验证了 scoped `{componentId, path}` 模板经 ChildList 的解析。全部参照 React 源码内联 `:style`, 无 `.module.css`。

### 新增源文件 (src/v0_9/catalog/basic/components)
| 文件 | 职责 | 对照 React 参照 |
|------|------|----------------|
| `List.vue` | flex 列表, `direction` 切轴 + 溢出滚动, `children` 走 ChildList | `List.tsx` |
| `Tabs.vue` | 本地 `selectedIndex` 状态, 仅渲染激活 tab 的 `child` | `Tabs.tsx` |
| `Modal.vue` | 本地 `isOpen` 状态, 触发器 + overlay (点背景/× 关闭) | `Modal.tsx` |
| `Video.vue` | `<video controls>`, `url` 动态值 | `Video.tsx` |
| `AudioPlayer.vue` | 可选 `description` 字幕 + `<audio controls>` | `AudioPlayer.tsx` |

### 登记 / 出口
- `catalog/basic/index.ts`: 5 个 `createComponentImplementation` + 加入 `basicComponents` (累计 13 组件)。
- `src/v0_9/index.ts`: 追加 5 个具名导出。

### 测试文件
| 文件 | 覆盖 |
|------|------|
| `List.test.ts` | scoped 模板 (`itemComp` 绑 `n`, 渲染 A/B) + 横向数组子节点 |
| `Tabs.test.ts` | 默认激活 Home, 点 Settings 切换 child |
| `Modal.test.ts` | 触发器点击开 content + 点 overlay 背景关 |
| `Video.test.ts` | `<video>` src + controls |
| `AudioPlayer.test.ts` | description 文本 + `<audio>` src |

### 关键修复 (测试 helper)
- `tests/utils.ts` 的 `referencedChildIds` **nested 分支只处理了 object, 漏了 array** (Tabs 的 `tabs: [{title, child}...]` 是数组) → 漏建 `home_c`/`settings_c` 桩。已对齐 React helper 的 array 分支 (Phase 1 无 nested-array ref 组件, 故此前未暴露)。

### 构建门结果 (2026-09-21)
`./.ai/checks/build.sh` **全绿**: lint 0 error / vue-tsc 0 error / **32 tests pass** (Phase 1 12 + 层 1 13 + 层 2 7) / conformance SKIP / rolldown build OK。

---

## Phase 2 层 3 交付清单 (CheckBox / Slider / TextField / ChoicePicker / DateTimeInput)

> 表单组件层: 每个都经 `props.setValue(...)` **写回数据模型** (双向绑定)。`setValue` 由 node 层 `toViewProps` 对可写动态 prop 自动安装 (node-view.ts:140) — 本包不写写回逻辑。`sendDataModel:true` 的 action 回传按规划留 Phase 3。

### 新增源文件 (src/v0_9/catalog/basic/components)
| 文件 | 职责 | 对照 React 参照 |
|------|------|----------------|
| `CheckBox.vue` | checkbox + `setValue(checked)`, `validationErrors` 错误态 | `CheckBox.tsx` |
| `Slider.vue` | range + `setValue(Number)`, v0.9.1 `min`/`max` | `Slider.tsx` |
| `TextField.vue` | text/number/password/(longText→textarea) + `setValue`, 校验错误 | `TextField.tsx` + `TextField.module.css` |
| `ChoicePicker.vue` | 多选/互斥(radio) + `setValue(string[])`, 本地 `filter` 状态, chips 变体 | `ChoicePicker.tsx` + `ChoicePicker.module.css` |
| `DateTimeInput.vue` | date/time/datetime-local + `setValue`, ISO 值归一化 | `DateTimeInput.tsx` |

### 关键机制
- **`setValue` 可选调用**: 静态 (非 `{path}`) value 没有写目标 → 一律 `props.props.setValue?.(...)`。
- **`React.useId()` → `utils.ts` 的 `nextUniqueId(prefix)`**: 模块自增, setup 调一次。label`for`/input`id` 配对; ChoicePicker radio `name` 每实例唯一 (radio name 文档级, 防两 surface 合并成一组)。
- **本地 UI 状态不进数据模型**: ChoicePicker `filter` (← `useState('')`)。
- **`.module.css` → 运行时样式表**: TextField/ChoicePicker 的 `.module.css` (含 `:hover`/`:focus`/`.invalid`/`.selected` 伪类) 翻译成 `a2ui-textfield-*`/`a2ui-choicepicker-*` 全局类, 追加进 `basicCatalogStyles.ts`。
- **DateTimeInput webkit 伪元素**: `::-webkit-datetime-edit` 在普通 `<script>` 块按元素 id 幂等注入 (镜像 React 模块级副作用), 不能走 `:style`。

### 测试文件 (8 例)
| 文件 | 覆盖 |
|------|------|
| `CheckBox.test.ts` | 勾选 → 数据模型 `/agreed === true` |
| `Slider.test.ts` | 拖动 → 数据模型 `/vol === 75` |
| `TextField.test.ts` | 输入写回 + 校验错误显示→清空 (用 0.10.7 `checks:{condition,message}`) |
| `ChoicePicker.test.ts` | 互斥选中 / 过滤 / chips 选中 |
| `DateTimeInput.test.ts` | date 变更 → 数据模型 `/date` |

### 关键修复
- **TextField `hasError` 必须 `computed`**: 首次写成 setup 时 `const`, 校验错误填满后不消失 (React 每 render 重读, Vue const 停在首次)。
- 表单测试统一 **先设 `.value`/`.checked` 再 `dispatchEvent`** (jsdom 不改受控值; 只 `trigger('change')` 拿不到新值)。

### 构建门结果 (2026-09-21)
`./.ai/checks/build.sh` **全绿**: lint 0 error / vue-tsc 0 error / **40 tests pass** (P1 12 + 层1 13 + 层2 7 + 层3 8) / conformance SKIP / rolldown build OK。

---

## 关键技术决策 (本次会话确立)

1. **web_core 来源 = npm `@a2ui/web_core@0.10.7`** (非 monorepo 本地 `@a2ui/core`)。用户已确认。
2. **响应式桥**: web_core 用自己的 signal 系统，不认 Vue 响应式。`useSignalValue` 跑一个 web_core `effect` 写进 `shallowRef`，随组件 scope 自动 dispose。**绝不 `reactive()` 深代理 SurfaceModel。**
3. **impl 对象 `markRaw`**: 否则 `node.impl` 经响应式 prop 读取时会深代理 impl 及其 render/view 组件对象 → 触发 "Component made a reactive object" 警告 + 性能开销。已在 `adapter.ts` 两个工厂 `markRaw`。
4. **细粒度重渲染**: `buildChild` 用稳定 `computed`，未变父节点复用子 A2uiNode (按 instanceId key)。= React `memo` + `useSyncExternalStore` 的 Vue 等价。
5. **构建 = Rolldown 1.2.7**，但 **Rolldown 1.2.7 移除了 CSS bundling** (issue #4271)。
6. **CSS 策略 = 单一运行时样式表** (用户已选)。SFC 不写 `<style scoped>`；结构 CSS 合并进 `basicCatalogStyles.ts`，由 `useBasicCatalogStyles` 经 `adoptedStyleSheets` 运行时注入 (web_core 只注入 `:root` 主题变量，不含组件类)。Column/Row 布局全靠内联 `:style`，无需 CSS。
7. **类型检查 = `vue-tsc`** (非 `tsc`)。SFC 项目 plain tsc 无法解析 `.vue` 模块。已同步改 `package.json` `typecheck` 脚本 + `build.sh` 步骤 2。

## v0.9.1 命名 / API 差异 (对照 React 测试时踩到)
- `checks` 形状: **0.10.7 用 `{condition, message}`**，React 测试里是旧的 `{call, args, message}`。web_core binder 会算出 `isValid` (node 路径也走 GenericBinder，resolver 每节点建 binder)。
- `onAction` emit `A2uiClientAction = {name, surfaceId, sourceComponentId, timestamp, context}`；`EventSource.subscribe` 返回 `Subscription` 对象 (调 `.unsubscribe()`)，不是函数。
- `child` (`componentId()`) 运行时可能是 `{id, basePath}`，schema 推断只是 `string` → 视图侧需 cast `string | ResolvedChildRef`。

## 遗留 lint 警告 (非阻塞，0 error)
`vue/max-attributes-per-line`、`vue/one-component-per-file` (adapter/placeholders 多组件文件是刻意的)、`vue/no-v-html` (Text markdown 渲染必需)、`vue/attributes-order` (Button `<component :is>`) 等。均 warning，不挡构建门。可选: `npm run lint:fix` 修格式类。

---

## 待办 (按顺序)

1. **[x] change-reviewer 审查 Phase 1** — ✅ 通过 (2026-09-21)。
2. **[x] 修复审查建议的文档漂移** — ✅ 已更新 `docs/CONVENTIONS.md` (CSS 策略 + SFC 示例)。
3. **[x] 打 tag `phase-1-minimal-loop`** — ✅ 已 commit `63ce356` + annotated tag (用户确认 2026-09-21)。
4. **[x] knowledge-recorder 沉淀** — ✅ 已写入 `.ai/memory/known-issues.md` (8 条) + `decisions.md` (4 条)，commit `9eeaa09`。
5. **Phase 2: 其余 16 个组件** (分三层逐层验收): ✅ **全部完成 (18 注册组件 + ChildList 辅助件)**
   - **[x] 层 1: Divider / Icon / Image / Card / Row** — ✅ 完成, 构建门全绿 (2026-09-21)。
   - **[x] 层 2: List / Tabs / Modal / Video / AudioPlayer** — ✅ 完成, 构建门全绿 (2026-09-21)。含 `tests/utils.ts` nested-array 桩修复。
   - **[x] 层 3: CheckBox / Slider / TextField / ChoicePicker / DateTimeInput** — ✅ 完成, 构建门全绿 (2026-09-21)。setValue 写回; `sendDataModel:true` 留 Phase 3。
6. **Phase 2 收尾**:
   - **[x] change-reviewer 审查整个 Phase 2** — ✅ 通过 (8 维度全过, 4 条非阻塞; Q1 组件数裁定 18)。
   - **[x] 应用审查非阻塞修复** — ✅ 3 处: `ChoicePicker` `listClass` / `TextField` `isLong`+`type` → `computed`；三处文档 19→18。构建门复跑全绿 (40 tests)。
   - **[x] 核对 `docs/QUALITY.md` Phase 2 DoD** — ✅ 已逐项打勾 (18 组件 / 测试全绿 / basicCatalog 完整导出)。
   - **[x] commit + 打 tag `phase-2-all-components`** — ✅ commit `98b9108` (40 files, +1915) + annotated tag (用户选「先审查，过则提交打 tag」, 审查已通过)。
7. **Phase 3: 高级特性** (见 QUALITY.md): ✅ **全部完成 (2026-09-21, 分三层逐层验收)**
   - **[x] 层 A: 宿主集成 API 验收** — `custom-catalog` (4 例) / `custom-functions` (2 例) / `adapter.test.ts` RenderWrapper 收口回归。构建门全绿 (47 tests)。
   - **[x] 层 B: 协议特性验收** — `multi-surface` (3) / `send-data-model` (2) / `set-value-boundary` (1)。构建门全绿 (53 tests)。
   - **[x] 层 C: 主题验收** — `theme.test.ts` (2 例)。构建门全绿 (55 tests)。
   - **[x] change-reviewer 审查整个 Phase 3** — ✅ 通过 (2026-09-21, 8 维度全过, 4 项裁定全过, 6 条非阻塞建议, 无阻塞项)。
     非阻塞建议备案 (留后续/Phase 4 顺手处理): ① 7 处 `surface as never` cast 收敛为 `tests/utils.ts` 的 `mountSurface()` helper; ② 补 React `adapter.test.tsx` 的 unmount-unsubscribe 例 (view 路径已被 P1/P2 泄漏断言覆盖, 可选); ③ theme.test.ts test2 对 test1 的顺序依赖显式化 (当前同文件串行安全); ④ 两份 `polyfillAdoptedStyleSheets` 可收敛到 `tests/utils.ts` (每文件独立 jsdom env, 保持 module-local 也成立); ⑤ adapter.ts render 函数 `!binder` LoadingPlaceholder 分支不可达, 加注释; ⑥ 本条 (书务, 已完成)。
   - **[x] commit + 打 tag `phase-3-high-level-features`** — ✅ commit `ab0cd37` (11 files, +979) + annotated tag (2026-09-21)。
8. **[ ] Phase 4: 合规验证** (conformance 套件接线 + validator/accessibility 渲染层域 + visual parity + restaurant_finder E2E, 见 QUALITY.md)。

---

## 常用命令
```bash
./.ai/checks/build.sh        # 全量门: lint → vue-tsc → vitest → conformance(skip) → rolldown build
npm run lint                 # eslint src
npx vue-tsc --noEmit         # 类型检查
npx vitest run               # 单元测试
npx vitest run src/v0_9      # 仅 Phase 1 测试
npm run build                # rolldown 生产构建
```
