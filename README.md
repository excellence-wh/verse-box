# Verse Box

像素风 Minecraft 桌面启动器，基于 Tauri 2 + React 19 构建，支持 Windows / macOS / Linux。

> 当前状态：早期开发中。窗口、布局、启动过渡、路由和功能根页面已完成，离线档案已可用，版本管理与游戏启动等核心能力尚未接入。

## 功能

已完成：

- 无边框窗口与自绘标题栏（最小化、最大化、关闭）
- 系统托盘：左键显示/隐藏主窗口，菜单支持显示与退出
- Splash 启动过渡，主窗口就绪后再显示
- 像素风侧边栏导航与 Settings 入口
- 主题切换（paper / midnight / arcade / terminal）
- 文件路由与各功能根页面
- 离线档案创建、切换与本地持久化，无需登录
- 游戏实例创建、切换与删除（本地持久化）
- 无实例时显示创建引导；创建实例使用类型选择弹窗（支持 `N` 快捷键）
- Minecraft 版本从 Mojang 正式版列表下拉选择，默认最新版
- 首次启动引导创建离线档案
- 原版实例自动安装：版本数据、客户端、依赖库、资源与 Java 运行时
- 离线启动原版 Minecraft，并实时收集游戏日志
- Fabric 实例安装与离线启动
- Marketplace：Modrinth 搜索、版本匹配、Fabric Mod 与资源包安装
- 皮肤市场：从 MineSkin 搜索、预览并导入公开皮肤
- 本地皮肤上传、预览与档案切换
- 种子大全：按分类筛选、搜索并一键复制 Java 版种子

规划中：

- 内存 / JVM 参数配置与崩溃分析
- Forge / NeoForge / Quilt 加载器支持
- 光影与整合包安装
- Marketplace 更新、卸载与依赖处理
- 截图管理
- 自动更新与崩溃上报

> 皮肤市场数据来自 [MineSkin](https://mineskin.org) 的公开皮肤 API（MIT 开源项目）。

## 技术栈

| 层级     | 选型                                       |
| -------- | ------------------------------------------ |
| 桌面容器 | Tauri 2（Rust）                            |
| 前端     | React 19 + TypeScript                      |
| 构建     | Vite 8 + Bun                               |
| 路由     | TanStack Router（文件路由 + hash history） |
| UI       | puxel（像素风组件库）                      |
| 图标     | lucide-react                               |
| 多语言   | Lingui（英文 / 简体中文）                  |
| 样式     | 原生 CSS + puxel 主题变量                  |

## 快速开始

### 环境要求

- [Bun](https://bun.sh/) 1.4+
- [Rust](https://www.rust-lang.org/tools/install) stable
- Tauri 2 平台依赖（Windows 需要 WebView2 与 MSVC 工具链，macOS 需要 Xcode Command Line Tools，Linux 需要 WebKitGTK 等）

### 安装与运行

```sh
git clone <repo-url>
cd verse-box
bun install
cp .env.example .env
bun dev
```

Windows PowerShell：

```powershell
Copy-Item .env.example .env
bun dev
```

只启动前端（不启动 Tauri）：

```sh
bun dev:web
```

## 常用命令

| 命令               | 说明                   |
| ------------------ | ---------------------- |
| `bun dev`          | 启动 Tauri 开发环境    |
| `bun dev:web`      | 只启动 Vite 开发服务器 |
| `bun build`        | 类型检查 + 前端构建    |
| `bun tauri build`  | 打包桌面应用           |
| `bun preview`      | 预览前端构建产物       |
| `bun cargo check`  | Rust 编译检查          |
| `bun lint`         | Bun 内置静态检查       |
| `bun fmt`          | Bun 内置格式化         |
| `bun i18n:extract` | 提取 Lingui 文案       |
| `bun i18n:compile` | 编译语言包             |
| `bun icon`         | 从源图生成应用图标     |

## 环境变量

复制 `.env.example` 为 `.env` 后按需修改。通过 `bun dev` / `bun tauri build` 运行时会自动应用这些值。

| 变量                       | 说明                             |
| -------------------------- | -------------------------------- |
| `PORT`                     | Vite 开发服务器端口，默认 `1420` |
| `TAURI_DEV_HOST`           | 开发服务器绑定地址与 HMR 主机    |
| `APP_DEV_URL`              | 显式指定 Tauri 开发地址          |
| `APP_PRODUCT_NAME`         | 应用名称                         |
| `APP_VERSION`              | 应用版本                         |
| `APP_IDENTIFIER`           | 应用标识（Bundle ID）            |
| `VITE_APP_TITLE`           | 窗口标题与页面标题               |
| `APP_WIDTH` / `APP_HEIGHT` | 初始窗口尺寸                     |
| `APP_DECORATIONS`          | 是否使用系统原生窗口边框         |

## 目录结构

```text
verse-box/
  public/
    splashscreen.html      启动过渡窗口
  src/
    components/            通用组件（窗口控制、页面骨架）
    features/              业务功能模块（离线档案等）
    i18n/                  Lingui 初始化与语言切换
    layouts/               布局（header、sider、AppLayout）
    locales/               语言包（en / zh-CN）
    lib/                   Tauri 启动辅助
    pages/                 页面 UI（每个页面一个目录）
    routes/                文件路由定义（_app 为应用壳布局）
    router.tsx             router 实例
    routeTree.gen.ts       TanStack Router 自动生成
    main.tsx               应用入口
    app.css                全局样式
  src-tauri/               Rust 侧与 Tauri 配置
  docs/                    项目文档
  scripts/                 开发与构建脚本
```

## 页面与路由

| 路径           | 页面                                      |
| -------------- | ----------------------------------------- |
| `/`            | 重定向到 `/play`（无档案时到 `/welcome`） |
| `/welcome`     | 首次启动引导                              |
| `/play`        | 游戏实例管理与启动入口                    |
| `/marketplace` | Mod 与整合包浏览                          |
| `/skins`       | 皮肤选择                                  |
| `/screenshot`  | 截图画廊                                  |
| `/new`         | 创建实例 / 导入整合包                     |
| `/settings`    | 离线档案与启动器设置                      |

路由约定：

- `src/routes/` 只放路由定义，页面 UI 放在 `src/pages/`。
- `/welcome` 不套应用壳；其余页面位于 `src/routes/_app/`，共享侧栏与标题栏。
- 所有用户可见文案通过 Lingui 的 `t` / `Trans` 宏输出，不写死中文或英文。
- 首次启动按操作系统语言选择 `en` / `zh-CN`，用户切换后的选择会持久化。
- `src/routeTree.gen.ts` 由 TanStack Router 自动生成，**不要手动修改**。
- 该生成文件应提交到 Git，但已被 `bunfig.toml` 与 `.prettierignore` 排除在 lint / format 之外。

## 架构说明

前端负责页面、状态与交互；下载、哈希校验、解压、进程管理、离线档案等重逻辑放在 Rust 侧，通过 Tauri command 与前端通信。

开发前请先阅读：

- [工程规范](docs/conventions.md)：目录、依赖方向、命名、IPC、样式与质量门禁
- [项目文档](docs/verse-box-launcher.md)：功能规划、数据流与里程碑

## 路线图

| 阶段 | 目标                                  |
| ---- | ------------------------------------- |
| M0   | UI 骨架、路由、Splash、主题（已完成） |
| M1   | 原版版本安装与启动                    |
| M2   | 离线档案与离线游玩准备                |
| M3   | 实例管理、Java 配置、日志             |
| M4   | 加载器与 Marketplace                  |
| M5   | 皮肤与截图管理                        |
| M6   | 打包、自动更新、崩溃上报              |

## 免责声明

Verse Box 是第三方开源项目，与 Mojang Studios、Microsoft 无隶属关系。项目不重新分发 Minecraft 游戏资源，用户需自行拥有正版 Minecraft 账号。
