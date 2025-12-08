# 图片上传功能设计文档

**状态**: 设计中（第二阶段功能）
**优先级**: P1（第一阶段完成后实施）
**前置条件**: 完成 Firecrawl 移除和纯文本输入模式
**估计工时**: 2-3 天
**创建日期**: 2025-12-07

## 背景

在第一阶段（纯文本输入模式）完成后，用户可能需要上传参考图片来帮助 AI 更好地理解设计需求。图片可以包含：
- UI 设计草图
- 现有网站的截图
- 设计参考
- 品牌风格指南

## 目标

允许用户上传 1-3 张参考图片，结合文本描述，让 AI 生成更符合预期的应用。

### 核心特性

1. **图片上传**: 支持点击和拖拽上传
2. **多格式支持**: jpeg, png, webp, gif
3. **文件大小限制**: 最大 5MB/张
4. **图片预览**: 显示缩略图
5. **删除功能**: 可移除已上传的图片
6. **AI Vision 集成**: 发送给支持视觉的 AI 模型（Claude、GPT-4V、Gemini）

## 用户流程

```
┌─────────────────────────────────────┐
│ 首页 - 输入描述                    │
│                                     │
│ 📝 "一个待办应用..."                │
│                                     │
│ 📸 上传参考图片（可选）            │
│ ┌───┐ ┌───┐ ┌───┐                │
│ │img│ │img│ │ + │                │
│ └───┘ └───┘ └───┘                │
│                                     │
│ [开始创建]                          │
└─────────────┬───────────────────────┘
              ↓
┌─────────────────────────────────────┐
│ 后端 - 上传到服务器                │
│                                     │
│ POST /api/upload-image              │
│ - 验证文件类型和大小                │
│ - 保存到 public/uploads/            │
│ - 返回图片 URL                      │
└─────────────┬───────────────────────┘
              ↓
┌─────────────────────────────────────┐
│ 生成页 - 构建提示词                │
│                                     │
│ 1. 读取文本描述                     │
│ 2. 如果有图片，转换为 base64        │
│ 3. 构建包含图片的 AI 消息           │
│ 4. 发送给 AI 模型                   │
└─────────────┬───────────────────────┘
              ↓
┌─────────────────────────────────────┐
│ AI 分析图片并生成代码               │
│ - 提取颜色方案                      │
│ - 分析布局结构                      │
│ - 识别 UI 组件                      │
│ - 结合文本描述生成代码              │
└─────────────────────────────────────┘
```

## 技术实现

### 1. 图片上传 API

**新建文件**: `/app/api/upload-image/route.ts`

```typescript
import { NextRequest, NextResponse } from 'next/server';
import { writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { nanoid } from 'nanoid';

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json({ error: 'No file uploaded' }, { status: 400 });
    }

    // 验证文件类型
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json({ error: 'Invalid file type. Allowed: JPEG, PNG, WebP, GIF' }, { status: 400 });
    }

    // 验证文件大小（5MB）
    const maxSize = 5 * 1024 * 1024;
    if (file.size > maxSize) {
      return NextResponse.json({ error: 'File too large. Maximum size: 5MB' }, { status: 400 });
    }

    // 生成唯一文件名
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const fileId = nanoid();
    const ext = file.name.split('.').pop();
    const fileName = `${fileId}.${ext}`;

    // 保存到 public/uploads
    const uploadsDir = join(process.cwd(), 'public', 'uploads');
    await mkdir(uploadsDir, { recursive: true });
    const filePath = join(uploadsDir, fileName);
    await writeFile(filePath, buffer);

    // 返回 URL
    const url = `/uploads/${fileName}`;

    return NextResponse.json({
      success: true,
      url,
      fileId,
      fileName: file.name,
      size: file.size,
      type: file.type
    });

  } catch (error) {
    console.error('[upload-image] Error:', error);
    return NextResponse.json({
      success: false,
      error: (error as Error).message
    }, { status: 500 });
  }
}

// 删除图片（可选）
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const fileId = searchParams.get('fileId');

    if (!fileId) {
      return NextResponse.json({ error: 'No fileId provided' }, { status: 400 });
    }

    // 实现删除逻辑
    // ...

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[upload-image] Delete error:', error);
    return NextResponse.json({
      success: false,
      error: (error as Error).message
    }, { status: 500 });
  }
}
```

### 2. ImageUploader 组件

**新建文件**: `/components/ImageUploader.tsx`

```typescript
"use client";

import { useState, useRef } from 'react';
import Image from 'next/image';
import { toast } from 'sonner';
import { FiUpload, FiX } from 'react-icons/fi';

interface UploadedImage {
  id: string;
  url: string;
  file: File;
  preview: string;
}

interface ImageUploaderProps {
  images: UploadedImage[];
  onImagesChange: (images: UploadedImage[]) => void;
  maxImages?: number;
  maxSizeMB?: number;
}

export default function ImageUploader({
  images,
  onImagesChange,
  maxImages = 3,
  maxSizeMB = 5
}: ImageUploaderProps) {
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);

    if (images.length + files.length > maxImages) {
      toast.error(`最多只能上传 ${maxImages} 张图片`);
      return;
    }

    for (const file of files) {
      // 验证文件大小
      if (file.size > maxSizeMB * 1024 * 1024) {
        toast.error(`${file.name} 超过 ${maxSizeMB}MB 限制`);
        continue;
      }

      // 验证文件类型
      if (!file.type.startsWith('image/')) {
        toast.error(`${file.name} 不是有效的图片文件`);
        continue;
      }

      setIsUploading(true);

      try {
        // 创建预览
        const preview = URL.createObjectURL(file);

        // 上传到服务器
        const formData = new FormData();
        formData.append('file', file);

        const response = await fetch('/api/upload-image', {
          method: 'POST',
          body: formData
        });

        if (!response.ok) {
          throw new Error('上传失败');
        }

        const data = await response.json();

        if (data.success) {
          const newImage: UploadedImage = {
            id: data.fileId,
            url: data.url,
            file,
            preview
          };

          onImagesChange([...images, newImage]);
          toast.success('图片上传成功');
        } else {
          throw new Error(data.error || '上传失败');
        }
      } catch (error) {
        console.error('Upload error:', error);
        toast.error('图片上传失败');
      } finally {
        setIsUploading(false);
      }
    }

    // 重置 input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleRemove = (id: string) => {
    const image = images.find(img => img.id === id);
    if (image) {
      URL.revokeObjectURL(image.preview);
    }
    onImagesChange(images.filter(img => img.id !== id));
  };

  return (
    <div className="w-full">
      <div className="flex items-center gap-12 mb-12">
        <h3 className="text-label-medium text-accent-black">
          参考图片（可选）
        </h3>
        <span className="text-label-small text-black-alpha-48">
          最多 {maxImages} 张，每张不超过 {maxSizeMB}MB
        </span>
      </div>

      <div className="grid grid-cols-3 gap-12">
        {images.map((image) => (
          <div
            key={image.id}
            className="relative aspect-square rounded-12 overflow-hidden border border-black-alpha-8 group"
          >
            <Image
              src={image.preview}
              alt="参考图片"
              fill
              className="object-cover"
            />
            <button
              onClick={() => handleRemove(image.id)}
              className="absolute top-8 right-8 bg-accent-black/80 text-accent-white rounded-8 p-4 opacity-0 group-hover:opacity-100 transition-opacity"
            >
              <FiX size={16} />
            </button>
          </div>
        ))}

        {images.length < maxImages && (
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
            className="aspect-square rounded-12 border-2 border-dashed border-black-alpha-12 hover:border-black-alpha-24 transition-colors flex flex-col items-center justify-center gap-8 text-black-alpha-48 hover:text-black-alpha-64"
          >
            {isUploading ? (
              <div className="animate-spin">⏳</div>
            ) : (
              <>
                <FiUpload size={24} />
                <span className="text-label-small">上传图片</span>
              </>
            )}
          </button>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleFileSelect}
        className="hidden"
      />
    </div>
  );
}
```

### 3. AI Vision 集成

**修改文件**: `/app/generation/page.tsx`

在 `buildTextBasedPrompt()` 函数中添加图片支持：

```typescript
async function buildPromptWithImages(
  description: string,
  images: Array<{id: string; url: string; file: File}>,
  style?: string,
  context?: string
): Promise<any> {
  // 基础文本提示词
  let textPrompt = `Build a React application based on this description:\n\n${description}\n\n`;

  if (images.length > 0) {
    textPrompt += `\nREFERENCE IMAGES PROVIDED:\n`;
    textPrompt += `I've uploaded ${images.length} reference image(s). Please analyze:\n`;
    textPrompt += `- Visual style and design patterns\n`;
    textPrompt += `- Color scheme and typography\n`;
    textPrompt += `- Layout structure and component organization\n`;
    textPrompt += `- UI elements and interactions\n\n`;
    textPrompt += `Use these images as visual inspiration while implementing the description.\n\n`;
  }

  if (style) {
    textPrompt += `\nDESIGN STYLE: ${style}\n`;
    textPrompt += `Apply this style throughout the application.\n\n`;
  }

  textPrompt += `
CRITICAL REQUIREMENTS:
- Create a COMPLETE, working React application
- Use Tailwind CSS for all styling
- Make it fully responsive
- Ensure clean, modern UI
${context ? `\nADDITIONAL CONTEXT:\n${context}\n` : ''}`;

  // 如果支持视觉输入，构建消息数组
  if (images.length > 0 && supportsVision(aiModel)) {
    const content = [
      {
        type: 'text',
        text: textPrompt
      }
    ];

    // 添加图片
    for (const image of images) {
      const base64 = await fileToBase64(image.file);
      content.push({
        type: 'image',
        source: {
          type: 'base64',
          media_type: image.file.type,
          data: base64
        }
      });
    }

    return { content };
  }

  // 不支持视觉，返回纯文本
  return { text: textPrompt };
}

function supportsVision(modelId: string): boolean {
  const visionModels = [
    'claude-sonnet',
    'claude-opus',
    'gpt-4',
    'gemini'
  ];
  return visionModels.some(m => modelId.includes(m));
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = reader.result as string;
      // 移除 data:image/...;base64, 前缀
      resolve(base64.split(',')[1]);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
```

### 4. 集成到首页

**修改文件**: `/app/page.tsx`

```typescript
import ImageUploader from '@/components/ImageUploader';

export default function HomePage() {
  const [uploadedImages, setUploadedImages] = useState<Array<{
    id: string;
    url: string;
    file: File;
    preview: string;
  }>>([]);

  const handleSubmit = async () => {
    // ... 验证逻辑

    // 保存到 sessionStorage
    sessionStorage.setItem('userDescription', textInput);
    sessionStorage.setItem('selectedStyle', selectedStyle);
    sessionStorage.setItem('selectedModel', selectedModel);

    // 保存图片信息（转换为可序列化的格式）
    if (uploadedImages.length > 0) {
      const imageData = uploadedImages.map(img => ({
        id: img.id,
        url: img.url,
        type: img.file.type,
        name: img.file.name
      }));
      sessionStorage.setItem('uploadedImages', JSON.stringify(imageData));
    }

    router.push('/generation');
  };

  return (
    <div>
      {/* 文本输入 */}
      <textarea
        value={textInput}
        onChange={(e) => setTextInput(e.target.value)}
        placeholder="描述你想要的应用..."
      />

      {/* 图片上传 */}
      <ImageUploader
        images={uploadedImages}
        onImagesChange={setUploadedImages}
        maxImages={3}
        maxSizeMB={5}
      />

      {/* 提交按钮 */}
      <button onClick={handleSubmit}>开始创建</button>
    </div>
  );
}
```

### 5. conversationContext 更新

**修改**: `/app/generation/page.tsx` 中的 conversationContext

```typescript
const [conversationContext, setConversationContext] = useState<{
  userDescriptions: Array<{
    description: string;
    images: Array<{ id: string; url: string; type: string }>;  // 新增
    style?: string;
    timestamp: Date;
  }>;
  // ... 其他字段
}>({
  userDescriptions: [],
  // ...
});

// 更新时包含图片信息
setConversationContext(prev => ({
  ...prev,
  userDescriptions: [...prev.userDescriptions, {
    description: description,
    images: uploadedImages.map(img => ({
      id: img.id,
      url: img.url,
      type: img.file.type
    })),
    style: selectedStyle,
    timestamp: new Date()
  }]
}));
```

## 配置更新

### 1. .env.example
```env
# 图片上传配置（可选）
UPLOADS_DIR=uploads
MAX_UPLOAD_SIZE_MB=5
ALLOWED_IMAGE_TYPES=image/jpeg,image/png,image/webp,image/gif
```

### 2. .gitignore
```
# 用户上传的图片
public/uploads/
```

### 3. next.config.js
```javascript
/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    domains: ['localhost'],
  },

  // 增加请求体大小限制
  api: {
    bodyParser: {
      sizeLimit: '10mb'
    }
  }
}
```

## 性能优化

### 1. 图片压缩（可选）
使用 `sharp` 库：

```typescript
import sharp from 'sharp';

// 在上传 API 中
if (buffer.length > 1024 * 1024) {
  processedBuffer = await sharp(buffer)
    .resize(1920, 1920, {
      fit: 'inside',
      withoutEnlargement: true
    })
    .jpeg({ quality: 85 })
    .toBuffer();
}
```

### 2. 懒加载
```tsx
<Image
  src={image.preview}
  alt="参考图片"
  fill
  loading="lazy"
  quality={85}
/>
```

## 安全考虑

1. **文件类型验证**: 白名单 MIME types
2. **文件大小限制**: 5MB/张
3. **文件名随机化**: 使用 nanoid
4. **路径遍历防护**: 不使用用户提供的文件名
5. **定期清理**: 实现定时任务删除旧图片

## 测试清单

- [ ] 单张图片上传成功
- [ ] 多张图片（最多3张）上传成功
- [ ] 超过大小限制时显示错误
- [ ] 非图片文件被拒绝
- [ ] 删除图片功能正常
- [ ] 上传失败时显示友好错误
- [ ] sessionStorage 正确保存图片信息
- [ ] 生成页正确读取图片数据
- [ ] AI Vision 模型正确接收图片
- [ ] 纯文本模型（不支持Vision）正常工作

## 实施时间

- API 开发: 0.5 天
- 组件开发: 1 天
- 集成和测试: 0.5-1 天

**总计**: 2-2.5 天

## 成功标准

- ✅ 用户可上传 1-3 张参考图片
- ✅ 图片正确保存到服务器
- ✅ 支持 Vision 的 AI 模型能分析图片
- ✅ 不支持 Vision 的模型仍能正常工作
- ✅ 错误处理完善
- ✅ UI 美观易用

---

**最后更新**: 2025-12-07
**维护者**: Development Team
**前置任务**: 完成第一阶段（Firecrawl 移除）
