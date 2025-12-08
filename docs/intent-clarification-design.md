# 意图识别交互系统设计文档

**状态**: 设计中（暂不实施）
**优先级**: P2（未来增强）
**前置条件**: 完成 Firecrawl 移除任务
**估计工时**: 3-4 天
**创建日期**: 2025-12-07

## 背景

在纯文本输入模式下，用户可能会提供模糊或不完整的描述，例如：
- "做个网站"（过于笼统）
- "任务管理"（缺少细节）
- "电商平台"（需求不明确）

这会导致 AI 生成的代码不符合用户预期，需要多次迭代修改。

## 目标

通过 AI 生成的交互式问题卡片，引导用户明确需求，提高首次生成的代码质量。

### 核心特性

1. **智能触发**: 自动检测描述是否清晰
2. **动态问题**: AI 根据描述生成针对性问题
3. **交互式组件**: 多种类型的问题卡片（选择器、输入框、滑块等）
4. **无缝集成**: 融入现有生成流程，不打断用户体验
5. **可跳过**: 用户可选择跳过澄清环节

## 用户流程

```
┌─────────────────────────────────────┐
│ 用户输入描述: "做个任务管理应用"   │
└─────────────┬───────────────────────┘
              ↓
┌─────────────────────────────────────┐
│ AI 分析: 描述不够清晰               │
└─────────────┬───────────────────────┘
              ↓
┌─────────────────────────────────────┐
│ 显示意图识别对话框                  │
│                                     │
│ 问题 1: 应用类型？                  │
│ □ 个人使用  □ 团队协作  □ 企业级   │
│                                     │
│ 问题 2: 核心功能？（多选）          │
│ ☑ 任务创建  ☑ 截止日期  ☐ 评论     │
│                                     │
│ 问题 3: 设计风格？                  │
│ ○ 简洁明亮  ● 深色模式  ○ 多彩     │
│                                     │
│ [跳过] [提交答案]                   │
└─────────────┬───────────────────────┘
              ↓
┌─────────────────────────────────────┐
│ 合并答案到原始描述                  │
│                                     │
│ "做个任务管理应用，用于个人使用，   │
│  支持任务创建和截止日期提醒，       │
│  使用深色模式设计。"                │
└─────────────┬───────────────────────┘
              ↓
┌─────────────────────────────────────┐
│ 继续正常的代码生成流程              │
└─────────────────────────────────────┘
```

## 技术设计

### 1. 触发条件检测

在 `/app/page.tsx` 的 `handleSubmit()` 中添加检测逻辑：

```typescript
const needsClarification = (description: string): boolean => {
  // 条件 1: 字数太少
  if (description.length < 20) return true;

  // 条件 2: 包含模糊词汇
  const vagueTerms = ['网站', '应用', '系统', '平台', '工具'];
  const hasVagueTerm = vagueTerms.some(term => description.includes(term));
  const hasSpecificDetails = /功能|特性|需要|支持|包含/.test(description);

  if (hasVagueTerm && !hasSpecificDetails) return true;

  // 条件 3: 缺少关键要素
  const hasAppType = /博客|电商|管理|社交|游戏|工具/.test(description);
  const hasFeatures = description.split(/[,，。、]/).length > 2;

  if (!hasAppType || !hasFeatures) return true;

  return false;
};
```

### 2. AI 意图分析 API

**新建文件**: `/app/api/analyze-intent/route.ts`

```typescript
import { NextRequest, NextResponse } from 'next/server';
import { getProviderForModel } from '@/lib/ai/provider-manager';
import { appConfig } from '@/config/app.config';

export async function POST(request: NextRequest) {
  try {
    const { description, model } = await request.json();

    // 构建分析提示词
    const analysisPrompt = `You are an expert at understanding user requirements for web applications.

Analyze this user description: "${description}"

Determine if the description is clear enough to build an application, or if clarifying questions are needed.

Consider these aspects:
1. Application type (blog, e-commerce, dashboard, social, game, tool, etc.)
2. Core features (what the app should do)
3. Target users (personal, team, enterprise, public)
4. Design preferences (style, theme, complexity)

If the description is CLEAR and detailed: return { "isClear": true, "questions": [] }

If the description is VAGUE or incomplete: generate 2-4 clarifying questions.

Each question should have:
- type: "single-choice" | "multiple-choice" | "text-input" | "slider"
- question: The question text
- options: Array of choices (for choice types)
- placeholder: Hint text (for text-input)
- min/max: Range (for slider)

Return ONLY valid JSON in this exact format:
{
  "isClear": boolean,
  "reasoning": "Brief explanation",
  "questions": [
    {
      "id": "app_type",
      "type": "single-choice",
      "question": "What type of application are you building?",
      "options": ["Personal Tool", "Team Collaboration", "Public Website", "Enterprise System"]
    }
  ]
}`;

    // 调用 AI
    const { client, actualModel } = getProviderForModel(
      model || appConfig.ai.defaultModel
    );

    const response = await client.chat.completions.create({
      model: actualModel,
      messages: [
        {
          role: 'system',
          content: 'You are a requirements analyst helping users clarify their app ideas. Always respond with valid JSON.'
        },
        {
          role: 'user',
          content: analysisPrompt
        }
      ],
      temperature: 0.3,
      max_tokens: 1000
    });

    const content = response.choices[0].message.content;
    const analysis = JSON.parse(content);

    return NextResponse.json({
      success: true,
      ...analysis
    });

  } catch (error) {
    console.error('[analyze-intent] Error:', error);

    // 失败时返回"清晰"，让用户继续
    return NextResponse.json({
      success: true,
      isClear: true,
      questions: [],
      reasoning: 'Analysis failed, proceeding with original description'
    });
  }
}
```

### 3. 问题卡片类型定义

**新建文件**: `/types/intent-clarification.ts`

```typescript
export type QuestionType =
  | 'single-choice'    // 单选
  | 'multiple-choice'  // 多选
  | 'text-input'       // 文本输入
  | 'slider';          // 滑块

export interface Question {
  id: string;
  type: QuestionType;
  question: string;
  options?: string[];
  placeholder?: string;
  min?: number;
  max?: number;
  step?: number;
  required?: boolean;
}

export interface QuestionAnswer {
  questionId: string;
  answer: string | string[] | number;
}

export interface IntentAnalysis {
  isClear: boolean;
  reasoning: string;
  questions: Question[];
}
```

### 4. 意图识别对话框组件

**新建文件**: `/components/IntentClarificationDialog.tsx`

```typescript
"use client";

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FiX, FiChevronRight } from 'react-icons/fi';
import type { Question, QuestionAnswer } from '@/types/intent-clarification';

interface IntentClarificationDialogProps {
  questions: Question[];
  onSubmit: (answers: QuestionAnswer[]) => void;
  onSkip: () => void;
  isOpen: boolean;
}

export default function IntentClarificationDialog({
  questions,
  onSubmit,
  onSkip,
  isOpen
}: IntentClarificationDialogProps) {
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);

  const currentQuestion = questions[currentQuestionIndex];
  const isLastQuestion = currentQuestionIndex === questions.length - 1;
  const canProceed = answers[currentQuestion?.id] !== undefined;

  const handleAnswer = (questionId: string, answer: any) => {
    setAnswers(prev => ({ ...prev, [questionId]: answer }));
  };

  const handleNext = () => {
    if (isLastQuestion) {
      // 提交所有答案
      const answerArray: QuestionAnswer[] = questions.map(q => ({
        questionId: q.id,
        answer: answers[q.id]
      }));
      onSubmit(answerArray);
    } else {
      // 下一题
      setCurrentQuestionIndex(prev => prev + 1);
    }
  };

  const handleBack = () => {
    if (currentQuestionIndex > 0) {
      setCurrentQuestionIndex(prev => prev - 1);
    }
  };

  const renderQuestion = (question: Question) => {
    switch (question.type) {
      case 'single-choice':
        return (
          <div className="space-y-8">
            {question.options?.map((option, idx) => (
              <button
                key={idx}
                onClick={() => handleAnswer(question.id, option)}
                className={`
                  w-full p-16 text-left rounded-12 border-2 transition-all
                  ${answers[question.id] === option
                    ? 'border-heat-100 bg-heat-4'
                    : 'border-black-alpha-12 hover:border-black-alpha-24'
                  }
                `}
              >
                <div className="flex items-center gap-12">
                  <div className={`
                    w-20 h-20 rounded-full border-2 flex items-center justify-center
                    ${answers[question.id] === option
                      ? 'border-heat-100 bg-heat-100'
                      : 'border-black-alpha-24'
                    }
                  `}>
                    {answers[question.id] === option && (
                      <div className="w-8 h-8 rounded-full bg-white" />
                    )}
                  </div>
                  <span className="text-body-medium">{option}</span>
                </div>
              </button>
            ))}
          </div>
        );

      case 'multiple-choice':
        const selectedOptions = answers[question.id] || [];
        return (
          <div className="space-y-8">
            {question.options?.map((option, idx) => {
              const isSelected = selectedOptions.includes(option);
              return (
                <button
                  key={idx}
                  onClick={() => {
                    const newSelection = isSelected
                      ? selectedOptions.filter((o: string) => o !== option)
                      : [...selectedOptions, option];
                    handleAnswer(question.id, newSelection);
                  }}
                  className={`
                    w-full p-16 text-left rounded-12 border-2 transition-all
                    ${isSelected
                      ? 'border-heat-100 bg-heat-4'
                      : 'border-black-alpha-12 hover:border-black-alpha-24'
                    }
                  `}
                >
                  <div className="flex items-center gap-12">
                    <div className={`
                      w-20 h-20 rounded-4 border-2 flex items-center justify-center
                      ${isSelected
                        ? 'border-heat-100 bg-heat-100'
                        : 'border-black-alpha-24'
                      }
                    `}>
                      {isSelected && (
                        <svg width="12" height="10" viewBox="0 0 12 10" fill="white">
                          <path d="M1 5L4.5 8.5L11 1.5" stroke="white" strokeWidth="2" fill="none" />
                        </svg>
                      )}
                    </div>
                    <span className="text-body-medium">{option}</span>
                  </div>
                </button>
              );
            })}
          </div>
        );

      case 'text-input':
        return (
          <textarea
            value={answers[question.id] || ''}
            onChange={(e) => handleAnswer(question.id, e.target.value)}
            placeholder={question.placeholder || '请输入...'}
            className="w-full min-h-80 p-16 rounded-12 border-2 border-black-alpha-12 focus:border-heat-100 outline-none resize-none text-body-medium"
          />
        );

      case 'slider':
        return (
          <div className="space-y-16">
            <input
              type="range"
              min={question.min || 0}
              max={question.max || 100}
              step={question.step || 1}
              value={answers[question.id] || question.min || 0}
              onChange={(e) => handleAnswer(question.id, parseInt(e.target.value))}
              className="w-full"
            />
            <div className="flex justify-between text-label-small text-black-alpha-56">
              <span>{question.min || 0}</span>
              <span className="text-heat-100 font-medium">
                {answers[question.id] || question.min || 0}
              </span>
              <span>{question.max || 100}</span>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            className="bg-white rounded-24 shadow-2xl max-w-600 w-full mx-24 overflow-hidden"
          >
            {/* Header */}
            <div className="p-24 border-b border-black-alpha-8">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-title-h3 mb-4">
                    帮我们更好地理解你的需求
                  </h2>
                  <p className="text-body-small text-black-alpha-56">
                    问题 {currentQuestionIndex + 1} / {questions.length}
                  </p>
                </div>
                <button
                  onClick={onSkip}
                  className="p-8 hover:bg-black-alpha-4 rounded-8 transition-colors"
                >
                  <FiX size={24} />
                </button>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="h-4 bg-black-alpha-4">
              <motion.div
                className="h-full bg-heat-100"
                initial={{ width: 0 }}
                animate={{ width: `${((currentQuestionIndex + 1) / questions.length) * 100}%` }}
                transition={{ duration: 0.3 }}
              />
            </div>

            {/* Question */}
            <div className="p-24">
              <h3 className="text-title-h4 mb-24">
                {currentQuestion?.question}
              </h3>

              {currentQuestion && renderQuestion(currentQuestion)}
            </div>

            {/* Footer */}
            <div className="p-24 border-t border-black-alpha-8 flex items-center justify-between">
              <button
                onClick={handleBack}
                disabled={currentQuestionIndex === 0}
                className="px-16 py-8 text-label-medium disabled:opacity-40 disabled:cursor-not-allowed hover:bg-black-alpha-4 rounded-8 transition-colors"
              >
                上一题
              </button>

              <div className="flex gap-12">
                <button
                  onClick={onSkip}
                  className="px-16 py-8 text-label-medium hover:bg-black-alpha-4 rounded-8 transition-colors"
                >
                  跳过
                </button>

                <button
                  onClick={handleNext}
                  disabled={!canProceed}
                  className="px-24 py-12 bg-heat-100 text-white rounded-12 text-label-medium disabled:opacity-40 disabled:cursor-not-allowed hover:bg-heat-200 transition-colors flex items-center gap-8"
                >
                  {isLastQuestion ? '完成' : '下一题'}
                  <FiChevronRight size={16} />
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
```

### 5. 集成到首页

**修改文件**: `/app/page.tsx`

```typescript
import IntentClarificationDialog from '@/components/IntentClarificationDialog';
import type { Question, QuestionAnswer } from '@/types/intent-clarification';

export default function HomePage() {
  // ... 现有状态

  const [showIntentDialog, setShowIntentDialog] = useState(false);
  const [intentQuestions, setIntentQuestions] = useState<Question[]>([]);
  const [isAnalyzingIntent, setIsAnalyzingIntent] = useState(false);

  const handleSubmit = async () => {
    const description = textInput.trim();

    if (!description) {
      toast.error("请描述你想要构建的应用");
      return;
    }

    // 分析用户意图
    setIsAnalyzingIntent(true);

    try {
      const response = await fetch('/api/analyze-intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description,
          model: selectedModel
        })
      });

      const { isClear, questions } = await response.json();

      if (!isClear && questions.length > 0) {
        // 显示意图识别对话框
        setIntentQuestions(questions);
        setShowIntentDialog(true);
      } else {
        // 直接进入生成流程
        proceedToGeneration(description);
      }
    } catch (error) {
      console.error('Intent analysis failed:', error);
      // 失败时直接继续
      proceedToGeneration(description);
    } finally {
      setIsAnalyzingIntent(false);
    }
  };

  const handleIntentAnswers = (answers: QuestionAnswer[]) => {
    // 合并答案到原始描述
    const enhancedDescription = buildEnhancedDescription(textInput, answers);

    // 关闭对话框
    setShowIntentDialog(false);

    // 继续生成流程
    proceedToGeneration(enhancedDescription);
  };

  const buildEnhancedDescription = (
    original: string,
    answers: QuestionAnswer[]
  ): string => {
    let enhanced = original + '\n\n补充信息：\n';

    answers.forEach(({ questionId, answer }) => {
      const question = intentQuestions.find(q => q.id === questionId);
      if (!question) return;

      if (Array.isArray(answer)) {
        enhanced += `- ${question.question}: ${answer.join(', ')}\n`;
      } else {
        enhanced += `- ${question.question}: ${answer}\n`;
      }
    });

    return enhanced;
  };

  const proceedToGeneration = (description: string) => {
    // 保存到 sessionStorage
    sessionStorage.setItem('userDescription', description);
    sessionStorage.setItem('selectedStyle', selectedStyle);
    sessionStorage.setItem('selectedModel', selectedModel);

    if (additionalInstructions) {
      sessionStorage.setItem('additionalInstructions', additionalInstructions);
    }

    if (uploadedImages.length > 0) {
      sessionStorage.setItem('uploadedImages', JSON.stringify(uploadedImages));
    }

    // 导航到生成页
    router.push('/generation');
  };

  return (
    <div>
      {/* ... 现有 UI */}

      <button
        onClick={handleSubmit}
        disabled={isAnalyzingIntent}
        className="submit-button"
      >
        {isAnalyzingIntent ? '分析中...' : '开始创建'}
      </button>

      {/* 意图识别对话框 */}
      <IntentClarificationDialog
        questions={intentQuestions}
        onSubmit={handleIntentAnswers}
        onSkip={() => {
          setShowIntentDialog(false);
          proceedToGeneration(textInput);
        }}
        isOpen={showIntentDialog}
      />
    </div>
  );
}
```

## 问题类型示例

### 单选题示例

```json
{
  "id": "app_type",
  "type": "single-choice",
  "question": "这个应用主要用于什么场景？",
  "options": [
    "个人使用（待办、笔记等）",
    "团队协作（项目管理、沟通）",
    "公开网站（博客、作品集）",
    "企业系统（CRM、ERP等）"
  ]
}
```

### 多选题示例

```json
{
  "id": "core_features",
  "type": "multiple-choice",
  "question": "需要包含哪些核心功能？",
  "options": [
    "用户注册/登录",
    "数据搜索和筛选",
    "数据导入/导出",
    "实时通知",
    "评论/反馈",
    "文件上传",
    "数据统计/图表"
  ]
}
```

### 文本输入示例

```json
{
  "id": "target_users",
  "type": "text-input",
  "question": "主要的目标用户是谁？",
  "placeholder": "例如：小型团队的项目经理、学生、自由职业者等"
}
```

### 滑块示例

```json
{
  "id": "complexity",
  "type": "slider",
  "question": "期望的功能复杂度？",
  "min": 1,
  "max": 5,
  "step": 1
}
```

## AI 提示词示例

### 分析提示词

```
Analyze this user description: "任务管理应用"

Determine if the description is clear enough to build an application.

Consider:
1. Application type ✗ (not specified: personal? team? enterprise?)
2. Core features ✗ (only basic "task management")
3. Target users ✗ (not mentioned)
4. Design preferences ✗ (not mentioned)

CONCLUSION: Not clear enough.

Generate questions:
1. Application scope (personal/team/enterprise)
2. Core features (beyond basic tasks)
3. Design style preference

Return JSON:
{
  "isClear": false,
  "reasoning": "描述过于简单，缺少应用类型、核心功能和设计偏好的信息",
  "questions": [
    {
      "id": "app_scope",
      "type": "single-choice",
      "question": "这个任务管理应用主要用于？",
      "options": ["个人使用", "团队协作", "企业级系统"]
    },
    {
      "id": "features",
      "type": "multiple-choice",
      "question": "需要包含哪些功能？",
      "options": ["优先级设置", "截止日期", "标签分类", "子任务", "评论", "文件附件"]
    },
    {
      "id": "design_style",
      "type": "single-choice",
      "question": "偏好的设计风格？",
      "options": ["简洁明亮", "深色模式", "多彩渐变", "专业商务"]
    }
  ]
}
```

## 用户体验优化

### 1. 动画过渡

- 对话框淡入/淡出
- 问题切换滑动动画
- 进度条平滑过渡
- 选项选中状态动画

### 2. 智能建议

- 根据应用类型预选常见功能
- 显示"其他人也选择了..."提示
- 提供"快速模板"选项（直接填充答案）

### 3. 错误处理

- 网络失败时直接跳过意图分析
- AI 分析超时（5 秒）后继续
- 解析 JSON 失败时使用原始描述

### 4. 可访问性

- 键盘导航支持（Tab、Enter、Esc）
- ARIA 标签
- 屏幕阅读器友好

## 性能考虑

### 1. 缓存策略

```typescript
// 缓存相似描述的分析结果
const analysisCache = new Map<string, IntentAnalysis>();

function getCachedAnalysis(description: string): IntentAnalysis | null {
  // 简单的相似度匹配
  for (const [cached, analysis] of analysisCache.entries()) {
    if (similarity(description, cached) > 0.8) {
      return analysis;
    }
  }
  return null;
}
```

### 2. 超时控制

```typescript
const controller = new AbortController();
const timeoutId = setTimeout(() => controller.abort(), 5000);

try {
  const response = await fetch('/api/analyze-intent', {
    signal: controller.signal,
    // ...
  });
} catch (error) {
  if (error.name === 'AbortError') {
    // 超时，跳过意图分析
    proceedToGeneration(description);
  }
} finally {
  clearTimeout(timeoutId);
}
```

### 3. 渐进增强

- 功能是可选的，失败不影响核心流程
- 在较慢的网络环境下自动跳过
- 提供"永久跳过"选项（保存到 localStorage）

## 测试策略

### 单元测试

```typescript
describe('Intent Analysis', () => {
  it('should detect vague descriptions', () => {
    expect(needsClarification('做个网站')).toBe(true);
    expect(needsClarification('任务管理应用')).toBe(true);
  });

  it('should accept detailed descriptions', () => {
    const detailed = '创建一个团队协作的任务管理应用，支持任务创建、优先级设置、截止日期提醒和评论功能，使用深色模式设计';
    expect(needsClarification(detailed)).toBe(false);
  });
});

describe('Answer Merging', () => {
  it('should merge answers into description', () => {
    const original = '任务管理应用';
    const answers = [
      { questionId: 'scope', answer: '团队协作' },
      { questionId: 'features', answer: ['优先级', '截止日期'] }
    ];
    const enhanced = buildEnhancedDescription(original, answers);
    expect(enhanced).toContain('团队协作');
    expect(enhanced).toContain('优先级');
  });
});
```

### 集成测试

```typescript
describe('Intent Clarification Flow', () => {
  it('should show dialog for vague input', async () => {
    render(<HomePage />);

    const input = screen.getByPlaceholderText('描述你想要的应用');
    fireEvent.change(input, { target: { value: '做个网站' } });

    const submit = screen.getByText('开始创建');
    fireEvent.click(submit);

    await waitFor(() => {
      expect(screen.getByText('帮我们更好地理解你的需求')).toBeInTheDocument();
    });
  });

  it('should skip dialog for detailed input', async () => {
    render(<HomePage />);

    const input = screen.getByPlaceholderText('描述你想要的应用');
    const detailed = '创建一个待办事项应用，支持任务创建、优先级和标签，使用深色模式';
    fireEvent.change(input, { target: { value: detailed } });

    const submit = screen.getByText('开始创建');
    fireEvent.click(submit);

    await waitFor(() => {
      expect(mockRouter.push).toHaveBeenCalledWith('/generation');
    });
  });
});
```

## 后续优化方向

### 短期（完成基础功能后 1-2 周）

1. **问题模板库**: 预定义常见应用类型的问题集
2. **智能默认值**: 根据应用类型自动选择常见选项
3. **快速模板**: "我要做个博客" → 自动填充所有答案

### 中期（1-2 个月）

1. **学习用户偏好**: 记录用户历史选择，优化问题
2. **A/B 测试**: 测试不同问题集的效果
3. **多语言支持**: 支持英文等其他语言

### 长期（3-6 个月）

1. **上下文理解**: 基于对话历史优化问题
2. **视觉化配置**: 通过拖拽组件配置应用
3. **实时预览**: 在回答问题时显示应用草图

## 成功指标

- **问题准确率**: AI 生成的问题是否有助于澄清需求
- **完成率**: 用户完成意图识别的比例（目标 > 60%）
- **跳过率**: 用户选择跳过的比例（目标 < 30%）
- **首次成功率**: 澄清后首次生成的代码符合预期的比例（目标 > 75%）

## 风险和缓解

### 风险 1: AI 生成的问题不相关
**缓解**:
- 提供精确的提示词模板
- 添加问题质量检查
- 允许用户跳过

### 风险 2: 用户体验中断
**缓解**:
- 动画流畅
- 允许随时跳过
- 保存已填答案

### 风险 3: 增加延迟
**缓解**:
- 异步分析
- 5 秒超时
- 缓存结果

## 实施优先级

**P0 - 核心功能**:
- 意图分析 API
- 基础对话框组件
- 单选/多选问题类型

**P1 - 增强体验**:
- 动画效果
- 文本输入/滑块类型
- 答案合并逻辑

**P2 - 优化**:
- 缓存策略
- 智能默认值
- A/B 测试

---

**最后更新**: 2025-12-07
**维护者**: Development Team
**反馈**: 请在 GitHub Issues 中提出建议
