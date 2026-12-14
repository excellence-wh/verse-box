# Verse Box 项目文档

> Minecraft 桌面启动器 · 技术架构与功能规划
>
> 文档状态：草案 · 更新时间：2026-12-04

## 1. 项目定位

Verse Box 是一款像素风/复古风的 Minecraft 桌面启动器，面向 Windows / macOS / Linux。

核心职责：

- 管理本地离线档案（当前不接入 Microsoft 登录）
- 管理 Minecraft 版本、实例和 Java 运行时
- 下载并校验游戏文件、资源与依赖库
- 启动游戏进程并收集日志
- 浏览和安装 Mod、整合包、资源包（Marketplace）
- 管理皮肤与游戏截图

目前原版实例的安装与离线启动链路已接通，加载器、Marketplace、皮肤与截图等功能仍待完善。

## 2. 技术栈

| 层级     | 选型                  | 说明                                                         |
| -------- | --------------------- | ------------------------------------------------------------ |
| 桌面容器 | Tauri 2               | 无边框窗口、自绘标题栏、原生能力调用                         |
| 前端     | React 19 + TypeScript | 函数组件、严格类型                                           |
| 构建     | Vite 8 + Bun          | 开发/构建/格式化/静态检查                                    |
| 路由     | TanStack Router       | 文件路由、hash history，适配 Tauri 静态资源                  |
| UI       | puxel                 | 像素风组件库，支持 paper / midnight / arcade / terminal 主题 |
| 图标     | lucide-react          | 菜单与页面图标                                               |
| 样式     | 原生 CSS + puxel 变量 | 主题色通过 `--px-*` CSS 变量继承                             |

设计约束：

- 重 IO、下载、进程管理、哈希校验全部放在 Rust 侧，前端只做状态展示和交互。
- 不在前端持久化敏感凭据（Access Token / Refresh Token）。
- 路由使用 `createHashHistory()`，避免 Tauri 生产环境子路由刷新 404。

## 3. 当前实现状态

| 模块                    | 状态                                          | 位置                                                              |
| ----------------------- | --------------------------------------------- | ----------------------------------------------------------------- |
| 启动 splash 窗口        | 已完成                                        | `public/splashscreen.html`、`src-tauri/src/lib.rs`                |
| 主窗口延迟显示          | 已完成                                        | `src/lib/window-loader.ts`                                        |
| 无边框标题栏 + 窗口控制 | 已完成                                        | `src/layouts/header/`、`src/components/windows-controls.tsx`      |
| 系统托盘                | 已完成                                        | `src-tauri/src/tray.rs`、`src-tauri/icons/tray.png`               |
| 侧边栏导航              | 已完成                                        | `src/layouts/sider-menu/`                                         |
| 主题切换                | 已完成                                        | puxel `ThemeProvider` + `ThemeSwitcher`                           |
| 文件路由                | 已完成                                        | `src/routes/`、`src/router.tsx`                                   |
| 页面占位                | 已完成                                        | `src/pages/<page>/index.tsx`                                      |
| 离线档案                | 已完成                                        | `src/features/profiles/`、`src-tauri/src/services/profiles.rs`    |
| 实例管理                | 基础 CRUD + 引导式创建弹窗已完成              | `src/features/instances/`、`src-tauri/src/services/instances.rs`  |
| Marketplace             | Modrinth 搜索与 Fabric Mod / 资源包安装已完成 | `src/features/marketplace/`、`src-tauri/src/services/modrinth.rs` |
| 版本/实例管理           | Vanilla 安装与实例管理已完成                  | `src-tauri/src/services/install.rs`                               |
| Java 运行时管理         | Mojang JRE 自动下载已完成                     | `src-tauri/src/services/java_runtime.rs`                          |
| 游戏启动                | 离线启动与日志收集已完成                      | `src-tauri/src/services/launch.rs`                                |
| Mod / 整合包            | 待开发                                        | —                                                                 |
| 皮肤管理                | 本地皮肤上传、预览与切换已完成                | `src/pages/skins/`、`src-tauri/src/services/profiles.rs`          |
| 云端存储                | GitHub 世界备份上传、恢复与删除已完成         | `src/features/cloud/`、`src-tauri/src/services/cloud.rs`          |
| 截图管理                | 占位页                                        | `src/pages/screenshot/`                                           |

## 4. 信息架构

| 路径           | 页面          | 说明                    |
| -------------- | ------------- | ----------------------- |
| `/`            | 重定向        | 跳转到 `/play`          |
| `/welcome`     | Welcome       | 无档案时进入首次引导    |
| `/play`        | Play          | 游戏实例管理与启动入口  |
| `/marketplace` | Marketplace   | Mod、整合包、资源包浏览 |
| `/skins`       | Skin selector | 皮肤预览与切换          |
| `/screenshot`  | Screenshot    | 截图画廊                |
| `/cloud`       | Cloud storage | GitHub 世界备份与恢复   |
| `/new`         | New           | 创建实例 / 导入整合包   |
| `/settings`    | Settings      | 离线档案与启动器设置    |

路由结构：

- `src/routes/__root.tsx`：根路由，渲染 `AppLayout` 与 `<Outlet />`
- `src/routes/_app.tsx`：应用壳布局；`src/routes/_app/*.tsx` 为各功能路由
- `src/routes/welcome.tsx`：独立首次引导页，不套应用壳
- `src/pages/<page>/index.tsx`：页面 UI
- `src/routeTree.gen.ts`：TanStack Router 自动生成，禁止手改，也不参与 lint/format

## 5. 功能规划

### 5.1 离线档案

目标：

- 创建、切换、删除本地离线档案
- 用户名校验（3–16 位字母、数字、下划线）
- 生成 Java 兼容的离线 UUID
- 本地持久化，无需任何登录流程

当前实现：

- `src/features/profiles/` + `src-tauri/src/services/profiles.rs`
- Settings 页面管理离线档案；首次启动由 Welcome 引导创建
- 不接入 Microsoft 登录；后续如需要再单独评估 Mojang 白名单审批

离线模式注意：

- 离线 UUID 需按 `OfflinePlayer:<name>` 的 MD5 规则生成，保证与常见服务端兼容。
- 正版服务器会拒绝离线会话，需要在 UI 上明确提示。

### 5.2 版本与实例管理

目标：

- 拉取 Mojang 版本清单并按版本安装
- 支持原版、Fabric、Forge、NeoForge、Quilt
- 每个实例独立配置：版本、加载器、内存、JVM 参数、游戏目录
- 导入/导出整合包

数据来源：

- 版本清单：`https://piston-meta.mojang.com/mc/game/version_manifest_v2.json`
- 版本 JSON：包含 libraries、assets、mainClass、arguments 等
- 资源索引：`assets/indexes/*.json`

安装流程：

1. 解析版本 JSON
2. 下载 client jar、libraries、assets，并做 SHA-1 校验
3. 解压 natives 到实例目录
4. 合并加载器（Fabric/Forge）生成的版本 JSON
5. 生成启动参数

当前实现：

- 支持 Vanilla 版本自动安装，文件写入实例目录并做 SHA-1 校验。
- 下载源为 Mojang 官方版本清单、资源服务器与库文件。
- 创建实例时版本从 Mojang 正式版清单下拉选择，默认最新正式版。
- Vanilla 与 Fabric 已支持；Forge/NeoForge/Quilt 仍在 UI 中标记为 Coming soon。

### 5.3 Java 运行时管理

目标：

- 自动检测系统 Java
- 按 Minecraft 版本要求下载对应 JRE（Java 8 / 17 / 21）
- 支持用户手动指定 Java 路径

注意：

- 不同版本对 Java 主版本要求不同，需要在实例级别记录。
- 启动前校验 `java -version` 输出，失败时给出明确提示。

当前实现：

- 安装时按版本 JSON 的 `javaVersion.component` 自动下载 Mojang JRE。
- 已缓存的运行时会复用；缺失时回退到系统 Java。

### 5.4 游戏启动

目标：

- 组装 classpath、JVM 参数、游戏参数
- 启动 Java 子进程
- 实时收集 stdout/stderr 日志
- 处理退出码、崩溃报告与日志导出

关键点：

- 内存参数（`-Xmx` / `-Xms`）由实例配置生成。
- 支持附加 JVM 参数（如 `-XX:+UseG1GC`）。
- 游戏目录、资源目录、natives 目录必须使用绝对路径。
- 启动失败时保留完整命令行和日志，便于排查。

当前实现：

- 使用离线档案的 UUID / 用户名组装启动参数。
- 通过 Tauri 事件推送 stdout/stderr 日志与退出码。
- 内存参数暂固定为 `-Xmx2G -Xms512M`，后续接入实例配置。

### 5.5 Marketplace

目标：

- 浏览 Mod、整合包、资源包、光影
- 搜索、筛选、排序
- 一键安装到指定实例，并处理依赖
- 检查更新与版本回滚

建议数据源：

- Modrinth API v2（开放、文档完善）
- CurseForge 需要 API Key，需评估合规与配额

安装策略：

- 下载到临时目录 → 校验哈希 → 原子移动到实例目录
- 记录来源、项目 ID、版本 ID，便于更新与卸载

当前实现：

- 使用 Modrinth API v2 搜索 Mod、资源包、光影与整合包。
- 按当前实例的 Minecraft 版本与加载器筛选兼容版本。
- Fabric 实例可安装 Mod；所有实例可安装资源包。
- 安装记录写入实例的 `installedContent`，用于展示已安装状态。
- 光影、整合包安装与依赖处理仍待实现。

### 5.6 Skin selector

目标：

- 展示当前离线档案皮肤
- 上传本地 PNG 皮肤（64x64 / 64x32）
- 切换经典 / 纤细模型
- 离线模式使用本地皮肤

当前实现：

- 按离线档案保存多张本地 PNG 皮肤（64x64 / 64x32）。
- 支持 Classic / Slim 模型选择与头像预览。
- 选择结果写入档案的 `activeSkinId`。
- 离线原版游戏内的皮肤渲染仍需要额外的皮肤支持；当前已完成存储、预览与选择。

接口参考：

- `GET https://api.minecraftservices.com/minecraft/profile/skins`
- `POST https://api.minecraftservices.com/minecraft/profile/skins`

### 5.7 Screenshot

目标：

- 扫描实例 `screenshots/` 目录
- 生成缩略图并展示拍摄时间
- 打开目录、复制、删除、导出

实现建议：

- Rust 侧读取目录并通过 `asset://` 或自定义命令返回缩略图。
- 大量图片使用分页或虚拟列表，避免一次性加载。

### 5.8 Settings

建议分组：

- 离线档案：创建、切换、删除
- Java：运行时路径、内存分配、JVM 参数
- 下载：下载源 / 镜像、并发数、缓存目录
- 外观：主题、语言、窗口行为
- 高级：代理、日志级别、数据目录

### 5.9 云端存储

目标：

- 将实例 `saves/` 下的世界打包为 zip，并通过 GitHub Contents API 上传到指定仓库
- 列出仓库中的备份，并恢复到任意本地实例
- 删除不再需要的远端备份

当前实现：

- `src/features/cloud/` 提供仓库配置、令牌管理、本地世界列表与远端备份操作
- `src-tauri/src/services/cloud.rs` 负责打包、Base64 上传、下载与安全解压
- GitHub Token 只写入系统钥匙串，仓库配置保存在应用数据目录的 `cloud.json`
- 备份文件名包含实例与世界标识，恢复时自动避免覆盖同名世界

## 6. 应用架构

```text
┌──────────────────────────────────┐
│ React                            │
│ routes / pages / layouts         │
└───────────────┬──────────────────┘
                │ invoke(command)
┌───────────────▼──────────────────┐
│ Tauri command layer (Rust)       │
├──────────────────────────────────┤
│ profiles    version / assets     │
│ java        launcher / process   │
│ mods        config / screenshots │
└───────────────┬──────────────────┘
                │
   文件系统 · 网络 · 系统钥匙串 · 子进程
```

职责划分：

| 层             | 职责                                       |
| -------------- | ------------------------------------------ |
| React          | 页面、状态展示、表单、导航、进度反馈       |
| Tauri commands | 参数校验、任务编排、事件推送、错误转换     |
| Rust 领域模块  | 下载、校验、解压、启动、离线档案、文件管理 |
| 系统能力       | 钥匙串、进程、文件系统、网络               |

建议的 Rust 模块：

```text
src-tauri/src/
  lib.rs
  commands/
  profiles/
  minecraft/
    version.rs
    assets.rs
    launch.rs
  java/
  mods/
  config/
  screenshots/
  error.rs
```

数据存储建议：

- SQLite：离线档案、实例、已安装内容、下载记录
- JSON/TOML：应用级设置
- 文件系统：日志、崩溃报告、缩略图缓存

安全要求：

- Token 只存系统钥匙串，不写入 localStorage / 普通配置文件。
- 所有下载文件做 SHA-1/SHA-256 校验。
- 解压时防止路径穿越（`../`）。
- 第三方 API 请求使用 TLS，并限制超时与重试次数。

## 7. 关键流程

### 7.1 启动流程

```text
Splash 窗口显示
      │
主窗口隐藏加载
      │
React 挂载完成
      │
显示主窗口 → 关闭 Splash
      │
恢复离线档案 / 实例
      │
检查 Java 与版本文件
      │
进入 Play 页面
```

### 7.2 启动游戏

1. 校验实例配置
2. 校验 Java 版本
3. 校验 client jar / libraries / assets
4. 合并加载器版本 JSON
5. 生成 classpath 与启动参数
6. 启动 Java 子进程
7. 推送日志与状态事件
8. 游戏退出后清理进程并记录结果

## 8. 目录结构

当前前端结构：

```text
src/
  components/          通用组件（窗口控制、页面骨架）
  layouts/             布局（header、sider、AppLayout）
  lib/                 Tauri 启动辅助
  pages/               页面 UI
  routes/              文件路由
  router.tsx           router 实例
  routeTree.gen.ts     自动生成，禁止手改
  main.tsx             应用入口
  app.css              全局样式
```

## 9. 里程碑

| 阶段 | 目标                                       |
| ---- | ------------------------------------------ |
| M0   | UI 骨架、路由、splash、主题（已完成）      |
| M1   | 原版版本安装与启动（Java 检测 + 进程管理） |
| M2   | 离线档案、档案切换、离线游玩准备           |
| M3   | 实例管理、内存/JVM 配置、日志查看          |
| M4   | Fabric/Forge 加载器、Modrinth 浏览与安装   |
| M5   | 皮肤管理、截图管理                         |
| M6   | 打包、自动更新、崩溃上报                   |

## 10. 风险与合规

- 不得重新分发 Mojang 的游戏资源，必须从官方源下载。
- 第三方平台（Modrinth / CurseForge）需遵守各自 API 条款与速率限制。
- 下载与解压必须做完整性和路径安全校验。
- Windows / macOS / Linux 的 Java 路径、进程管理与文件权限存在差异，需要 CI 覆盖。
- 日志与崩溃报告可能包含用户路径和用户信息，上传前需脱敏。

## 11. 开发命令

```sh
bun dev          # 启动 Tauri 应用
bun dev:web      # 只启动 Vite
bun build        # tsc + vite build
bun tauri build  # 打包桌面应用
bun lint         # Bun 内置 lint
bun fmt          # Bun 内置格式化
bun cargo check  # Rust 编译检查
```
