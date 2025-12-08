# 工作交接文档 - Firecrawl 移除项目

## 项目背景

Open Lovable 正在进行架构转型，从"网站克隆模式"转变为"纯文本描述模式"。

**之前的流程**：
```
用户输入 URL → Firecrawl 抓取网站 → AI 生成克隆
```

**新的流程**：
```
用户描述应用 → AI 理解需求 → 生成 React 应用
```

## 已完成的工作 ✅

### 1. 首页改造 (`/app/page.tsx`)
- ✅ 将 URL 输入框改为 textarea 文本输入
- ✅ 移除了所有搜索功能和搜索结果轮播
- ✅ 更新提交逻辑，验证文本描述（10-5000字符）
- ✅ 添加 URL 误输入警告
- ✅ 数据保存到 `sessionStorage.userDescription`

### 2. 核心逻辑更新 (`/app/generation/page.tsx`)
- ✅ 删除 `ScrapeData` 接口
- ✅ 更新 `ChatMessage` 接口（移除 Firecrawl 相关字段）
- ✅ 状态变量重构：
  - `homeUrlInput` → `homeTextInput`
  - 删除：`urlInput`, `urlScreenshot`, `isCapturingScreenshot`, `isPreparingDesign`, `targetUrl`, `screenshotError`, `screenshotCollapsed`
- ✅ `conversationContext` 重构：`scrapedWebsites` → `userDescriptions`
- ✅ 添加 `buildTextBasedPrompt()` 辅助函数
- ✅ 完全重写 `startGeneration()` 函数
- ✅ 更新 useEffect 依赖项
- ✅ 删除 `captureUrlScreenshot()` 函数
- ✅ 更新加载阶段：`gathering` → `analyzing`

### 3. API 路由清理
删除的 4 个 Firecrawl API 路由：
- ✅ `/app/api/scrape-website`
- ✅ `/app/api/scrape-url-enhanced`
- ✅ `/app/api/scrape-screenshot`
- ✅ `/app/api/extract-brand-styles`

### 4. 配置文件更新
- ✅ `package.json`: 移除 `@mendable/firecrawl-js` 依赖
- ✅ `.env.example`: 移除 `FIRECRAWL_API_KEY`
- ✅ `README.md`: 更新项目描述和环境变量
- ✅ `CLAUDE.md`: 更新架构文档

### 5. UI 部分更新
- ✅ 预览加载状态中文化（analyzing/planning/generating）
- ✅ 移除截图预览相关 UI
- ✅ 更新用户需求历史显示（替代了抓取网站历史）
- ✅ 注释掉 SidebarInput 组件（URL输入相关）

## 当前问题 ⚠️

### TypeScript 编译错误

`/app/generation/page.tsx` 文件在删除 brandingData 相关代码时出现了 JSX 结构破坏。

**错误信息**：
```
app/generation/page.tsx(2886,6): error TS17008: JSX element 'HeaderProvider' has no corresponding closing tag.
app/generation/page.tsx(2887,8): error TS17008: JSX element 'div' has no corresponding closing tag.
...（多个未闭合标签错误）
```

**根本原因**：
使用 awk 命令删除 `msg.metadata?.brandingData` 相关的大块 JSX 代码时，可能删除了过多或过少的内容，导致 JSX 标签不匹配。

**问题位置**：
文件末尾被截断，只剩下部分代码：
```jsx
{/* Show branding data if this is a brand extraction message */}
// 文件在这里被截断
```

## 待完成的工作 🔧

### 紧急任务：修复 JSX 结构

1. **恢复 `/app/generation/page.tsx` 文件**
   - 方法1: 从 git 恢复文件，手动重新应用之前的修改
   - 方法2: 找到正确的 brandingData 块结尾，正确删除

2. **需要删除的 brandingData UI 代码块**
   位置：约 3030-3200 行

   查找标记：
   ```jsx
   {msg.metadata?.brandingData && (
     // 这里是一个大的条件渲染块，显示品牌颜色、字体、间距等
     // 需要完整删除整个块，包括所有嵌套的 div 和条件判断
   )}
   ```

   这个块包含：
   - Brand Guidelines 标题
   - Color Scheme Mode
   - Colors 展示（primary, accent, background, textPrimary）
   - Typography 展示
   - Spacing 展示
   - Button Styles 展示

3. **正确的删除方法**：
   ```typescript
   // 找到完整的条件块：
   {msg.metadata?.brandingData && (
     <div className="mt-3 bg-gradient-to-br from-gray-50 to-white ...">
       // ... 所有内容 ...
     </div>
   )}

   // 完全删除，不要留下任何部分
   ```

### 次要任务：UI 优化

1. **首屏（Home Screen）组件更新**
   - 检查 `/app/generation/page.tsx` 中的 `showHomeScreen` 部分
   - 确保文本输入框正常工作
   - 验证样式选择器和模型选择器

2. **移除未使用的导入**
   ```typescript
   // /app/generation/page.tsx 第8行
   import SidebarInput from '@/components/app/generation/SidebarInput';
   // 这个导入可以删除，因为组件已被注释掉
   ```

3. **清理未使用的代码**
   - 搜索并删除所有对已删除状态变量的引用
   - 确认没有遗漏的 Firecrawl 相关代码

## 测试检查清单

完成修复后，请测试：

1. **首页功能**
   - [ ] 文本输入框可以正常输入
   - [ ] 字符验证工作（10-5000字符）
   - [ ] URL 输入会显示警告
   - [ ] 样式选择器可以选择
   - [ ] 模型选择器可以选择
   - [ ] "生成应用"按钮可以点击

2. **Generation 页面**
   - [ ] 点击"生成应用"后能正常跳转
   - [ ] 显示"正在理解需求..."加载状态
   - [ ] 显示"正在规划架构..."加载状态
   - [ ] 显示"正在生成代码..."加载状态
   - [ ] AI 开始生成代码
   - [ ] 代码可以正常应用到沙箱
   - [ ] 预览窗口正常显示

3. **编译检查**
   ```bash
   npx tsc --noEmit  # 应该没有错误
   pnpm build        # 应该能成功构建
   ```

## 关键代码片段参考

### buildTextBasedPrompt 函数
位置：`/app/generation/page.tsx` 约 330 行
```typescript
const buildTextBasedPrompt = (description: string, style?: string | null, context?: string): string => {
  let prompt = `Build a React application based on this description:\n\n${description}\n\n`;

  if (style) {
    const styleNames: Record<string, string> = {
      '1': 'Glassmorphism',
      '2': 'Neumorphism',
      // ... 其他样式
    };
    const styleName = styleNames[style] || style;
    prompt += `\nDESIGN STYLE: ${styleName}\n`;
  }

  prompt += `
CRITICAL REQUIREMENTS:
- Create a COMPLETE, working React application
- Use Tailwind CSS for all styling
- Make it fully responsive (mobile-first design)
// ...
  `;

  return prompt;
};
```

### startGeneration 函数核心逻辑
位置：`/app/generation/page.tsx` 约 2614 行
```typescript
const startGeneration = async () => {
  const description = homeTextInput.trim();

  if (!description) {
    addChatMessage('请描述你想要构建的应用', 'error');
    return;
  }

  // 设置加载状态
  setLoadingStage('analyzing');

  // 更新会话上下文
  setConversationContext(prev => ({
    ...prev,
    userDescriptions: [...prev.userDescriptions, {
      description: description,
      style: selectedStyle || undefined,
      timestamp: new Date()
    }]
  }));

  // 构建提示词
  const prompt = buildTextBasedPrompt(description, selectedStyle, homeContextInput);

  // 调用 AI 生成 API
  // ...
};
```

## 恢复步骤建议

如果需要从 git 恢复并重新应用修改：

```bash
# 1. 查看当前改动
git diff app/generation/page.tsx

# 2. 恢复文件
git checkout HEAD -- app/generation/page.tsx

# 3. 重新应用核心修改（按顺序）：
#    a. 删除 ScrapeData 接口
#    b. 更新 ChatMessage 接口
#    c. 更新状态变量声明
#    d. 更新 conversationContext 结构
#    e. 添加 buildTextBasedPrompt 函数
#    f. 重写 startGeneration 函数
#    g. 更新 useEffect 依赖
#    h. 删除 captureUrlScreenshot 函数
#    i. 更新 UI 渲染部分（小心处理 brandingData）
```

## 分阶段实现策略

### Phase 1（当前）：移除 Firecrawl
- 重点：让应用能基于纯文本描述生成代码
- 不实现：图片上传、意图识别

### Phase 2（已设计）：图片上传功能
文档：`/docs/image-upload-feature-design.md`

### Phase 3（已设计）：意图识别系统
文档：`/docs/intent-clarification-design.md`

## 联系信息

如有问题，可以参考：
- `/Users/armysheng/.claude/plans/breezy-doodling-cherny.md` - 完整实现计划
- `/Users/armysheng/workspace/firecrawl/open-lovable/CLAUDE.md` - 项目架构文档
- `/docs/` - Phase 2/3 设计文档

---

**最后更新**: 2025-12-07
**交接人**: Claude Code
**接收人**: Gemini
