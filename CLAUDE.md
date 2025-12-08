# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

Open Lovable 是一个 AI 驱动的代码生成平台，允许用户通过纯文本描述来即时构建 React 应用。用户描述他们想要的应用，AI 会在隔离的沙箱环境中生成完整的 React 应用并提供实时预览。

**技术栈：**
- Next.js 15 (App Router) + React 19
- TypeScript
- Tailwind CSS + 自定义设计系统
- Vercel AI SDK（支持多 LLM 提供商）
- 沙箱提供商：Vercel Sandbox（默认）或 E2B

## 常用命令

### 开发
```bash
pnpm dev          # 启动 Next.js 开发服务器（带 Turbopack）
pnpm build        # 构建生产版本
pnpm start        # 启动生产服务器
pnpm lint         # 运行 ESLint
```

### 测试
```bash
pnpm test:api     # 测试 API 端点
pnpm test:code    # 测试代码执行
pnpm test:all     # 运行所有测试
```

注意：测试是基础的 Node.js 脚本，不是完整的测试框架。

## 环境配置

必需的环境变量（参见 `.env.example`）：
- 至少一个 AI 提供商密钥：`GEMINI_API_KEY`、`ANTHROPIC_API_KEY`、`OPENAI_API_KEY`、`MOONSHOT_API_KEY` 或 `GROQ_API_KEY`
- `SANDBOX_PROVIDER` - 'vercel'（默认）或 'e2b'
- 基于所选提供商的沙箱凭证（详见 `.env.example`）

可选：
- `MORPH_API_KEY` - 启用基于 Morph LLM 的"快速应用"模式进行代码编辑

## 架构

### 沙箱系统 (`lib/sandbox/`)

应用通过工厂模式支持两种沙箱提供商：

- **SandboxFactory** (`factory.ts`) - 根据 `SANDBOX_PROVIDER` 环境变量创建提供商实例
- **E2BProvider** (`providers/e2b-provider.ts`) - 使用 E2B 代码解释器，端口 5173，工作目录 `/home/user/app`
- **VercelProvider** (`providers/vercel-provider.ts`) - 使用 Vercel Sandbox，端口 3000，工作目录 `/app`
- **SandboxManager** (`sandbox-manager.ts`) - 全局单例，管理沙箱生命周期、重连和清理

关键方法：
- `executeCommand(command, workingDirectory)` - 在沙箱中执行 shell 命令
- `writeFile(filePath, content)` - 向沙箱写入文件
- `readFile(filePath)` - 从沙箱读取文件
- `readDir(dirPath)` - 列出目录内容
- `getFiles()` - 获取所有沙箱文件
- `terminate()` - 清理沙箱资源

### AI 提供商系统 (`lib/ai/provider-manager.ts`)

使用 Vercel AI SDK 支持多个 LLM 提供商：

- **getProviderForModel(modelId)** - 为任何模型 ID 返回 `{ client, actualModel }`
- 支持模型前缀：`anthropic/`、`openai/`、`google/`、`moonshotai/`，默认使用 Groq
- 自定义模型可在 `config/app.config.ts` 的 `ai.modelApiConfig` 中配置
- 通过 `AI_GATEWAY_API_KEY` 环境变量支持 AI Gateway（通过 Vercel 网关路由所有请求）
- 客户端缓存避免重复创建提供商实例

### API 路由 (`app/api/`)

主要 API 路由处理各种操作：

**沙箱管理：**
- `/api/create-ai-sandbox` & `/api/create-ai-sandbox-v2` - 初始化沙箱
- `/api/kill-sandbox` - 终止沙箱
- `/api/sandbox-status` - 检查沙箱健康状态
- `/api/sandbox-logs` - 流式传输沙箱日志
- `/api/get-sandbox-files` - 检索文件结构

**代码生成与应用：**
- `/api/generate-ai-code-stream` - 基于纯文本描述流式生成 AI 代码
- `/api/apply-ai-code` & `/api/apply-ai-code-stream` - 将代码应用到沙箱
- `/api/analyze-edit-intent` - 分析用户意图以确定编辑策略
- `/api/detect-and-install-packages` - 自动检测并安装缺失的 npm 包

**包与命令管理：**
- `/api/install-packages` & `/api/install-packages-v2` - 安装 npm 包
- `/api/run-command` & `/api/run-command-v2` - 执行任意命令
- `/api/restart-vite` - 重启开发服务器
- `/api/check-vite-errors` - 检查构建错误
- `/api/monitor-vite-logs` - 监控开发服务器日志

**工具：**
- `/api/create-zip` - 打包沙箱文件供下载
- `/api/conversation-state` - 持久化聊天状态
- `/api/search` - 搜索功能

### 快速应用（Morph 集成）

`lib/morph-fast-apply.ts` 提供优化的代码编辑：
- 使用 Morph 的基于差异的 LLM 进行更快的代码修改
- `applyMorphEdit(sandbox, editBlock)` - 应用针对性编辑
- `normalizeProjectPath(path)` - 规范化沙箱路径（在需要时添加 `src/` 前缀）
- 仅在设置 `MORPH_API_KEY` 时启用

### 文件管理

- **上下文选择器** (`lib/context-selector.ts`) - 为 AI 上下文智能选择文件
- **文件解析器** (`lib/file-parser.ts`) - 解析和结构化文件内容
- **文件搜索执行器** (`lib/file-search-executor.ts`) - 在沙箱文件中搜索
- **构建验证器** (`lib/build-validator.ts`) - 验证生成的代码构建

`config/app.config.ts` 中的配置：
- 排除模式：`node_modules/`、`.git/`、`.next/`、`dist/`、`build/`
- 最大文件大小：1MB
- 文本文件扩展名：`.js`、`.jsx`、`.ts`、`.tsx`、`.css`、`.html`、`.json`、`.md` 等

### 设计系统 (`styles/`)

支持 P3 色彩空间的火焰主题设计系统：

**结构：**
- `main.css` - 现有页面的主要样式
- `dashboard.css` - Dashboard v2 专用样式
- `design-system/` - 核心设计令牌、排版、工具类
- `components/` - 组件特定 CSS（button、modal、spinner）

**主要特性：**
- 自定义颜色变量：`--heat-*`、`--accent-*`、`--black-alpha-*`、`--white-alpha-*`
- 排版类：`.title-h1` 到 `.title-h5`、`.body-*`、`.label-*`、`.mono-*`
- 渐变工具：`.gradient-fire`、`.gradient-heat`、`.gradient-sunset`、`.gradient-ocean`
- 布局工具：`.container-prose`、`.center-absolute`、`.stack-*`、`.layout-sidebar`
- 效果工具：`.blur-backdrop`、`.border-gradient`、`.mask-fade-*`、`.focus-ring`
- 动画类：`.animate-flicker`、`.animate-glow`、`.cursor`
- 支持广色域显示的 P3 颜色（带 sRGB 后备）

**Tailwind 扩展：**
- 自定义尺寸工具：0-1000px（例如 `w-720`、`h-470`）
- 自定义宽度/高度：`cw-*`、`ch-*`
- 不透明度：0-100（例如 `opacity-56`）
- 过渡时长：0-60 × 50ms 增量

### 火焰效果 (`components/shared/effects/flame/`)

数据驱动的 ASCII 艺术动画：

- **CoreFlame** - 80ms 帧，背景纹理
- **AsciiExplosion** - 40ms 帧，戏剧性强调（热橙色）
- **HeroFlame** - 85ms 帧，镜像双火焰
- **FlameBackground** - 基于强度的包装器（0-100），动态颜色和速度
- 帧存储在组件旁的 `data.json` 文件中
- 使用 `setIntervalOnVisible` 工具进行基于视口的动画
- 性能：视口检测、GPU 加速、帧缓存、间隔清理

## 配置 (`config/app.config.ts`)

集中式应用配置：

**沙箱设置：**
- Vercel：15 分钟超时，端口 3000，7 秒启动延迟，`/app` 工作目录
- E2B：30 分钟超时，端口 5173，10 秒启动延迟，`/home/user/app` 工作目录

**AI 设置：**
- 默认模型：`google/gemini-3-pro-preview`
- 可用模型：GPT-5、Kimi K2、Claude Sonnet 4、Gemini 3 Pro
- 默认温度：0.7
- 最大令牌数：8000（生成）、4000（截断恢复）
- 截断恢复：已禁用（误报太多）

**代码应用：**
- 默认刷新延迟：2 秒
- 包安装刷新延迟：5 秒
- 最大截断恢复尝试：1 次

**UI：**
- 最大聊天消息：100 条
- 最大最近消息上下文：20 条
- Toast 持续时间：3 秒

**包管理：**
- npm install 使用 `--legacy-peer-deps`
- 安装超时：60 秒
- 安装后自动重启 Vite

## 页面路由

- `/` - 落地页（营销）
- `/generation` - 主要代码生成界面（沙箱、聊天、文件浏览器、实时预览）
- `/builder` - 网站构建器演示（模拟实现）

## 状态管理

- **Jotai** 用于全局状态（`atoms/` 中的原子）
- **React Context** 用于组件级状态（例如 `HeaderContext`）
- 通过 `/api/conversation-state` 持久化对话状态

## 关键开发模式

1. **沙箱操作**：始终使用 `SandboxManager.getOrCreateProvider()` 访问沙箱。管理器处理重连和生命周期。

2. **AI 流式传输**：使用 Vercel AI SDK 的流式工具。通过 `/api/generate-ai-code-stream` 生成代码，通过 `/api/apply-ai-code-stream` 应用。

3. **路径规范化**：处理沙箱文件时，使用 `morph-fast-apply.ts` 中的 `normalizeProjectPath()` 确保正确路径（自动添加 `src/` 前缀）。

4. **提供商解析**：使用 `getProviderForModel(modelId)` 获取正确的 AI 提供商客户端。不要直接实例化提供商。

5. **错误处理**：代码更改后使用 `/api/check-vite-errors` 检查 Vite 构建错误。通过 `/api/detect-and-install-packages` 自动安装缺失的包。

6. **自定义 CSS**：仅在 Tailwind 工具类不足时创建组件 CSS 文件。始终提供带 sRGB 后备的 P3 颜色。使用 `styles/design-system/` 中的设计系统变量。

7. **火焰效果**：仅在可见时动画（视口检测）。背景保持低不透明度（10-30%）。考虑在移动端禁用以提高性能。

## 重要注意事项

- 应用使用 Next.js 15 App Router - 所有路由都在 `app/` 目录中，而非 `pages/`
- 启用 Turbopack 以加快开发构建（`--turbopack` 标志）
- 测试是简单的 Node.js 脚本，不是 Jest/Vitest
- 火焰主题是设计的核心 - 适当使用热色调和火焰效果
- 沙箱提供商已抽象 - 代码应同时适用于 Vercel 和 E2B
- AI 提供商已抽象 - 代码应适用于任何配置的 LLM
