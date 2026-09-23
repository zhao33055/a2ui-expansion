# Visual Parity — 人工 Checklist (Phase 4, 降级)

> Phase 4 的 visual parity 从「对 Lit 参考实现做截图像素对比」**降级**为
> 「parity 页面 + 本 checklist + 确定性 CSS 策略单测」。像素级 diff（playwright
> 双渲染器截图像素对比）推迟到 **Phase 5** 的 `visual-parity/` 工程化阶段。
>
> 本文是「人工 checklist」部分：给一个有浏览器的人用的逐项核对单。
> 确定性部分（选择器命名空间、覆盖通道、主题 token 注入、暗色模式）已由
> `tests/css-policy.test.ts` 和 `tests/theme.test.ts` 锁定，无需人工。

## 参照

- React/Lit 参考实现（视觉真相）: `C:/Users/Jason/Documents/github/a2ui/renderers/react/visual-parity/`
  - fixtures（组件级 + 嵌套布局）: `fixtures/components/*.ts`, `fixtures/nested/layouts.ts`
  - 主题: `fixtures/themes/visualParityTheme.ts`, `minimalTheme.ts`
- Vue 渲染器: 本仓库 `packages/a2ui-vue`，host 侧用 `playground` 或任意 Vue 壳
  （`<A2uiSurface :surface>` 驱动 `MessageProcessor`，见 `tests/e2e/`）。

## 1. 搭建 parity 页面

1. 起两个页面（同一浏览器相邻标签，同视口、同缩放）：
   - **参考**: React `visual-parity/` 起 dev server（或 Lit 参考实现），逐个渲染 `fixtures/components/*.ts` 的 fixture。
   - **Vue**: 用一个壳页面把**同一批 fixture 消息**喂给 `<A2uiSurface>`（消息结构即 fixture 里的 `createSurface` + `updateComponents` + `updateDataModel`）。
2. 两侧应用**同一份主题**（复制 `visualParityTheme.ts` 的 `--a2ui-*` token 到两侧 `<html>`/`:root`）。
3. 两侧切换 **light / dark**（设 `color-scheme` + `.a2ui-light`/`.a2ui-dark`，机制见 `tests/theme.test.ts`）。

## 2. 逐组件人工比对

对每个组件，两侧并排看，确认下列**可感知的视觉属性**一致。记录任何肉眼可见的偏差。

| 组件 | 重点比对项 |
|------|-----------|
| Text | 字号阶梯 (h1..h5/caption/body)、行高、颜色、`--_a2ui-text-margin` 继承 |
| Button | 主/边框/无边框三 variant、hover、disabled 半透明、内嵌 Text 的 margin/color 被 `--_a2ui-text-*` 覆盖 |
| Column / Row | `justify`/`align` 三态、`weight` 撑高、gap 用 `--a2ui-*spacing` |
| Card / Divider / Icon / Image | 边框、圆角、间距、图片 `alt` 占位 |
| List | 垂直/水平、scoped 模板逐项渲染、gap |
| Tabs | 选中态、切换、面板显隐 |
| Modal | 打开遮罩、焦点、关闭 |
| Video / AudioPlayer | 控件样式、尺寸 |
| TextField | label 字号/字重、input 边框、hover/focus 边框色、invalid 红框 + error 文案 |
| CheckBox / Slider / ChoicePicker / DateTimeInput | 选中/滑杆/选项 chip（list vs chips 两形态）/原生控件样式 |

判定标准：**布局位置、尺寸、颜色、字体**在两侧一致或差异可解释（如平台原生控件差异）。像素级一致不在本阶段要求（Phase 5 才用像素 diff）。

## 3. CSS 策略（已被单测锁定，此处仅说明机制供核对）

- 选择器全部以 `.a2ui-*` 类命名（`tests/css-policy.test.ts` 断言无裸元素/`global` 选择器、无 `:host`、无 `:where()`）。
- 宿主覆盖**只走 custom property**：
  - `--a2ui-*` token 通道（主题层，`tests/theme.test.ts`）。
  - `--_a2ui-*` 局部通道（组件内覆盖，如 `.a2ui-button` → `--_a2ui-text-color` 继承到内嵌 Text）。
- 每个颜色属性都是 `var(--a2ui-<token>, <fallback>)`：设 token 则宿主生效，不设则用内置视觉。

> 与 `docs/CONVENTIONS.md` 早期「`.a2ui-surface` + `:where()` 低特异性」方案的差异：
> Rolldown 1.2.7 移除了 `<style scoped>`，结构样式改为单张运行时样式表 + 纯类名选择器。
> 低特异性/可覆盖性改由「命名空间 + custom-property 级联」达成，而非 `:where()`。
> 这是**有意的、已记录**的偏离，不是回退。

## 4. 主题 / 暗色

- [ ] 设 `--a2ui-*` token 后，Vue 侧颜色/间距跟随（与参考一致）。
- [ ] light/dark 切换后，`light-dark()` 与 token 两侧表现一致。
- [ ] 未设主题时，两侧都用内置 fallback 视觉，外观基本一致。

## 5. 结论记录

- 无肉眼可见的不可解释偏差 → 视觉 parity（降级口径）✅。
- 有偏差 → 记录组件 + 现象 + 截图，评估是否 React 参照 bug（提 issue）或 Vue 侧待修，沉淀到 `.ai/memory/`。
