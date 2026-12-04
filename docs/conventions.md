# Verse Box 工程规范

> 目的：在实现具体功能前，先固定目录结构、依赖方向和代码边界，避免启动器功能变复杂后出现循环依赖、重复 DTO、页面直连 Tauri 等问题。
>
> 适用范围：`src/`、`src-tauri/src/`、测试与脚本。

## 1. 依赖方向

依赖只能单向流动，禁止反向或跨层引用：

```text
routes  →  pages  →  features  →  components / lib  →  puxel / 第三方库
                         │
                         └──→  lib/tauri (IPC)
```

约束：

- `routes` 不能包含业务逻辑，只能声明路由和引入页面。
- `pages` 负责页面组合，不能直接 `invoke` Tauri，也不能写下载/启动等逻辑。
- `features` 承载业务逻辑，可依赖 `components`、`lib`。
- `components` 必须与具体业务无关，不能 import `features` 或 `pages`。
- `lib` 提供基础设施，不能 import `features`、`pages`、`routes`。
- 跨 feature 调用只能通过目标 feature 的 `index.ts` 公共出口。

## 2. 前端目录

当前已有目录：

```text
src/
  components/          跨功能通用 UI
  i18n/                Lingui 初始化、语言列表与切换
  layouts/             应用骨架（header、sider、AppLayout）
  locales/             语言包（en、zh-CN）
  lib/                 基础设施（Tauri 启动、路由辅助等）
  pages/               页面 UI
  routes/              文件路由定义
  router.tsx           router 实例
  routeTree.gen.ts     自动生成，禁止手改
  main.tsx             应用入口
  app.css              全局样式
```

功能开发时按 feature 扩展，不为每个功能平铺页面和逻辑：

```text
src/
  features/
    profiles/
      api/             离线档案查询与修改
      components/      档案表单、档案列表
      hooks/           use-profiles 等
      store/           需要全局状态时才创建
      types.ts
      utils.ts
      index.ts         仅导出公共 API
    instances/
      api/
      components/
      hooks/
      types.ts
      index.ts
    launcher/
    marketplace/
    skins/
    screenshots/
    settings/
```

规则：

- 一个功能只在自己的 `features/<name>/` 内实现，不把业务代码散落到 `pages/`。
- `features/<name>/index.ts` 是对外入口；其他 feature 不允许深层引用 `features/x/internal/...`。
- 只为确实需要的子目录创建文件，不提前造空目录。

## 3. 命名规范

| 类型             | 规则                      | 示例                                    |
| ---------------- | ------------------------- | --------------------------------------- |
| 文件 / 目录      | kebab-case                | `instance-card.tsx`、`use-instances.ts` |
| React 组件       | PascalCase                | `InstanceCard`、`PlayPage`              |
| Hook             | `use` + PascalCase        | `useAccounts`                           |
| 类型 / 接口      | PascalCase                | `MinecraftInstance`                     |
| 常量             | UPPER_SNAKE_CASE          | `DEFAULT_MEMORY_MB`                     |
| 路由文件         | 对应 URL 的 kebab-case    | `play.tsx`、`$instanceId.tsx`           |
| CSS 类           | 小写 + 连字符，带模块前缀 | `page-head`、`instance-card`            |
| Rust 模块 / 函数 | snake_case                | `launch_game`                           |
| Rust 类型 / 枚举 | PascalCase                | `InstanceConfig`                        |

## 4. 路由规范

- 路由目录是 `src/routes/`，页面目录是 `src/pages/`。
- 路由文件只允许：
  - `createFileRoute(...)`
  - `component` / `loader` / `beforeLoad` 等路由配置
  - import 对应页面或 feature 的 loader 函数
- 路由文件不写 JSX 业务 UI，不写状态管理，不直接 `invoke`。
- 所有跳转使用 `useNavigate` / `<Link>`，禁止 `window.location`。
- 保持 `createHashHistory()`，确保 Tauri 生产环境可直接加载子路由。
- 动态路由使用 `$` 前缀，例如 `src/routes/worlds/$worldId.tsx`。
- 非路由文件不得放在 `src/routes/`；确实需要时使用 `-` 前缀（TanStack 约定）。
- `src/routeTree.gen.ts` 由插件生成：
  - 提交到 Git
  - 不手改
  - 不参与 lint / format（已配置 `bunfig.toml` 与 `.prettierignore`）
- `/welcome` 是独立页面，不套应用壳；其余页面放在 `src/routes/_app/`，共享 `AppLayout`。

新增页面步骤：

1. 在 `src/pages/<page>/index.tsx` 写页面组件（或直接使用 feature 组件），页面局部样式放同目录。
2. 在 `src/routes/` 写一个轻量路由文件。
3. 运行 `bun dev` 或 `bun build` 让路由树自动更新。

## 5. 页面与功能边界

- 页面负责：布局组合、路由参数读取、feature hook 调用、空状态/加载态展示。
- 页面不负责：文件下载、哈希校验、进程管理、令牌刷新等逻辑。
- 功能组件放 `features/<name>/components/`，页面只引用 feature 的公共出口。
- 通用无业务组件放 `src/components/`，例如 `PageShell`、`WindowControls`。
- 只有被两个以上 feature 复用的组件才允许上移到 `src/components/`。

## 6. Tauri IPC 规范

### 6.1 调用位置

- 允许调用 `invoke` 的位置：
  - `src/features/<name>/api/`
  - `src/lib/tauri/`
- 禁止在 `pages/`、`routes/`、`components/` 中直接 import `@tauri-apps/api/core`。

### 6.2 命令命名

- Rust command 使用 `snake_case`，例如 `launch_game`。
- 前端封装函数使用 `camelCase`，例如 `launchGame()`。
- 前端参数使用 `camelCase`（Tauri 会映射到 Rust 的 snake_case 参数）。

### 6.3 返回值与错误

- Rust command 统一返回 `Result<T, AppError>`。
- `AppError` 序列化结构固定为：

```ts
export interface AppError {
  code: string
  message: string
  details?: unknown
}
```

- 前端不得吞掉错误；至少转换为 toast 或页面错误态。

### 6.4 长任务与进度

- 下载、安装、启动等长任务：command 立即返回 `taskId`，后续通过事件推送进度。
- 事件命名固定为：
  - `task://progress`：`{ taskId, stage, current, total, message? }`
  - `task://finished`：`{ taskId, result }`
  - `task://failed`：`{ taskId, error }`
- 前端必须支持取消与错误展示。

### 6.5 类型来源

- IPC DTO 只在 Rust 定义一次。
- 引入 `tauri-specta`（或等价工具）后，生成 `src/lib/tauri/bindings.ts`：
  - 自动生成，禁止手改
  - 加入 lint / format 忽略列表
- 在生成方案落地前，手写类型统一放在 `src/features/<name>/types.ts` 或 `src/lib/tauri/types.ts`，禁止在页面内重复声明。

### 6.6 安全

- 当前离线模式不涉及在线凭据。
- 未来若接入在线登录，Token 不得写入 `localStorage`、`sessionStorage` 或普通配置文件，必须由 Rust 侧写入系统钥匙串。
- 下载文件必须校验 SHA-1 / SHA-256；解压必须防路径穿越。

## 7. 状态管理

- 优先使用组件内部状态（`useState` / `useReducer`）。
- 跨页面服务端数据使用 TanStack Query（引入后），按 feature 建 query key。
- 只有真正全局且跨 feature 的客户端状态才进入 `src/stores/`（如当前离线档案、启动任务）。
- 不引入 Redux；不把可推导状态重复存两份。
- 全局 store 必须提供类型化 selector，禁止在组件里直接改 store 内部结构。

## 8. 样式规范

- 每个组件 / feature 一个同目录 CSS 文件，例如 `instance-card.tsx` + `instance-card.css`。
- 全局样式只放 `src/app.css`（reset、根布局）；feature 样式不得写进全局文件。
- 颜色、边框、间距优先使用 puxel 变量：`--px-bg`、`--px-ink`、`--px-border-color`、`--px-space-*` 等。
- 除主题定义与 splash 外，不硬编码颜色值。
- 保持像素风：直角、2–3px 边框、偏移阴影；动画必须兼容 `prefers-reduced-motion`。
- 不使用 CSS Modules（当前项目约定为原生 CSS + 命名前缀）。

## 9. Rust 结构

当前结构：

```text
src-tauri/src/
  main.rs              程序入口，调用 verse_box_lib::run
  lib.rs               Builder、插件、command 注册
  bootstrap.rs         启动编排（窗口尺寸、Splash 兜底）
  commands/            薄命令层：参数校验、调用 service、错误转换
  infra/               外部能力（当前含 window；后续 http/fs/keychain/process）
  error.rs             统一错误类型 AppError
```

按需创建（第一个使用它的功能落地时再建）：

```text
src-tauri/src/
  domain/              纯业务类型与规则（离线档案、实例、版本）
  services/            业务编排（profiles、download、launch、mods）
  state.rs             Tauri managed state
```

约束：

- `commands` 不写复杂业务逻辑，只做编排入口。
- 启动、窗口、Splash 等编排逻辑放 `bootstrap` / `infra`，不要塞回 `lib.rs`。
- `domain` 不依赖 Tauri / HTTP / 文件系统，保持可单测。
- 下载、解压、启动等能力放 `services` / `infra`，不塞进 `lib.rs`。
- 全局可变状态使用 `tauri::State` + `Mutex` / `RwLock` / channel，禁止 `static mut`。
- 所有 command 在 `lib.rs` 集中注册。

## 10. 生成文件

以下文件由工具生成，禁止手改，但需要提交到 Git：

- `src/routeTree.gen.ts`
- 未来的 `src/lib/tauri/bindings.ts`

要求：

- 新增生成文件时，同步加入：
  - `bunfig.toml` 的 `[lint] ignorePatterns`
  - `.prettierignore`
- 生成命令必须写进 `package.json` scripts 或文档，保证可重复生成。

## 11. 质量门禁

提交前至少运行：

```sh
npx tsc --noEmit
bun lint
bun fmt --check
cd src-tauri && cargo check
cd src-tauri && cargo clippy --all-targets
```

规则：

- 新增逻辑要补测试：Rust 纯逻辑用 `cargo test`，前端复杂逻辑用 Vitest（引入后）。
- 不为纯静态占位页面写测试。
- 不使用 `any`；确需使用时必须局限在极小范围并说明原因。
- 应用代码不直接 `console.log`；脚本与调试代码例外。
- IPC 错误必须有用户可见反馈，不允许静默失败。

## 12. Git 与提交

- 一个提交只做一件事，避免“功能 + 重构 + 格式化”混在一起。
- 提交信息使用 Conventional Commits：
  - `feat:` 新功能
  - `fix:` 修复
  - `refactor:` 重构
  - `docs:` 文档
  - `chore:` 构建/依赖/杂项
- 不提交 `.env`、Token、日志、游戏资源、构建产物。
- 生成文件（如 `routeTree.gen.ts`）需要提交，但不要手改。

## 13. 文件放置速查

| 我要写的东西  | 放到哪里                                          |
| ------------- | ------------------------------------------------- |
| 新页面        | `src/pages/<page>/index.tsx`                      |
| 新路由        | `src/routes/<name>.tsx`                           |
| 业务组件      | `src/features/<feature>/components/`              |
| 业务 hook     | `src/features/<feature>/hooks/`                   |
| Tauri 调用    | `src/features/<feature>/api/` 或 `src/lib/tauri/` |
| 通用 UI       | `src/components/`                                 |
| 全局工具      | `src/lib/`                                        |
| 全局样式      | `src/app.css`                                     |
| 组件样式      | 与组件同目录的 `.css`                             |
| Rust command  | `src-tauri/src/commands/`                         |
| Rust 业务逻辑 | `src-tauri/src/services/` 或 `domain/`            |
| Rust 外部能力 | `src-tauri/src/infra/`                            |

## 14. 现有代码迁移约定

- 现有 `src/layouts/`、`src/components/`、`src/lib/` 结构保持不变。
- 新业务优先进入 `src/features/`，不再往 `pages/` 里堆逻辑。
- 页面占位阶段允许 `PageShell` 直接承载 UI；接入真实功能时再拆到 feature。
- 迁移旧代码时单独提交 `refactor:`，不与功能提交混在一起。

## 15. 多语言

- 使用 Lingui，默认语言 `en`，目标语言 `zh-CN`。
- 首次启动按操作系统语言选择（`navigator.languages`）；用户手动切换后以持久化选择为准。
- 所有用户可见文案必须通过 `t` / `Trans` 宏输出，禁止在组件里写死中英文。
- 文案目录：`src/locales/{locale}/messages.po`；新增文案后运行 `bun i18n:extract`。
- 新增语言时同步更新 `lingui.config.js`、`src/i18n/index.ts` 的 `LOCALES`。
- Vite 插件负责编译语言包，不要手改编译产物。
- 语言切换统一通过 `activateLocale()`，不要在组件里直接改 `i18n.locale`。
