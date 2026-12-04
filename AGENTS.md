# Verse Box 工程约定

本文件是本仓库所有代码改动的硬性约束，详细说明见 `docs/conventions.md`。

## 目录与依赖

- `src/routes/` 只声明路由，不写业务 UI。
- `src/pages/` 负责页面组合，不写下载、启动、认证等业务逻辑。
- 业务逻辑放 `src/features/<feature>/`，通过该目录的 `index.ts` 对外暴露。
- 通用 UI 放 `src/components/`，基础设施放 `src/lib/`。
- 依赖方向：`routes → pages → features → components/lib`，禁止反向引用。
- 跨目录导入统一使用 `@/` 别名，同目录兄弟文件可用相对路径。

## Tauri IPC

- 只有 `src/features/*/api/` 与 `src/lib/tauri/` 可以直接 `invoke`。
- `pages/`、`routes/`、`components/` 禁止直接 import `@tauri-apps/api/core`。
- Rust command 保持薄；业务逻辑放 `services/` / `domain/`。
- Rust 启动与窗口逻辑放 `bootstrap` / `infra`，不要塞回 `lib.rs`。
- 当前只做离线档案；未来若接入在线登录，token 等敏感信息只能通过 Rust 写入系统钥匙串。

## 生成文件

- 禁止手改 `src/routeTree.gen.ts` 与未来的 `src/lib/tauri/bindings.ts`。
- 生成文件需要提交，但要加入 lint / format 忽略列表。

## 样式

- 每个组件一个同目录 CSS 文件。
- 全局样式只放 `src/app.css`。
- 颜色与间距使用 `--px-*` 变量，不硬编码颜色。

## 多语言

- 所有 UI 文案通过 Lingui 的 `t` / `Trans` 宏输出，禁止写死中英文。
- 新增文案后运行 `bun i18n:extract`，并补齐 `src/locales/zh-CN/messages.po`。
- 语言切换使用 `src/i18n/index.ts` 的 `activateLocale()`。

## 提交前检查

```sh
npx tsc --noEmit
bun lint
bun fmt --check
cd src-tauri && cargo check
cd src-tauri && cargo clippy --all-targets
```
