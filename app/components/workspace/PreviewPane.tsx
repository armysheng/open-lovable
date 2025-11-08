'use client';

import React from 'react';
import { useWorkspaceStore } from '@/app/stores/workspace.store';
import { ResponsiveFrame } from './ResponsiveFrame';
import { AlertCircle, Rocket } from 'lucide-react';
import { cn } from '@/lib/utils';

interface PreviewPaneProps {
  className?: string;
}

export function PreviewPane({ className = '' }: PreviewPaneProps) {
  const { 
    previewUrl, 
    hasErrors, 
    isLoading, 
    sandboxData,
    setLoading 
  } = useWorkspaceStore();

  // 处理iframe加载事件
  const handleIframeLoad = (event: React.SyntheticEvent<HTMLIFrameElement>) => {
    setLoading(false);
  };

  // 处理iframe错误事件
  const handleIframeError = (event: React.SyntheticEvent<HTMLIFrameElement>) => {
    setLoading(false);
    console.error('Preview iframe error:', event);
  };

  // 如果没有预览URL，显示空状态
  if (!previewUrl || !sandboxData) {
    return (
      <div className={cn("flex-1 flex items-center justify-center bg-gray-50", className)}>
        <div className="text-center max-w-md">
          <Rocket className="w-16 h-16 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-gray-700 mb-2">
            准备开发环境
          </h3>
          <p className="text-gray-500 text-sm mb-4">
            正在设置您的开发沙盒环境，请稍候...
          </p>
          <div className="animate-pulse flex space-x-1 justify-center">
            <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
            <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
            <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col h-full", className)} style={{height: '100%', minHeight: 0}}>
      {/* 错误提示栏 */}
      {hasErrors && (
        <div className="bg-red-50 border-b border-red-200 px-4 py-3">
          <div className="flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 text-red-500" />
            <span className="text-sm text-red-700">
              检测到编译错误！代码可能生成不完整，您可以通过对话框请求AI修复问题。
            </span>
          </div>
        </div>
      )}

      {/* 响应式预览框架 */}
      <ResponsiveFrame
        src={previewUrl}
        onLoad={handleIframeLoad}
        onError={handleIframeError}
        className="flex-1"
      />

      {/* 预览信息栏 */}
      <div className="bg-gray-50 border-t border-gray-200 px-4 py-2">
        <div className="flex items-center justify-between text-xs text-gray-500">
          <div className="flex items-center space-x-4">
            <span>沙盒ID: {sandboxData.sandboxId.slice(-8)}</span>
            <span className={`flex items-center space-x-1 ${hasErrors ? 'text-red-500' : 'text-green-500'}`}>
              <div className={`w-2 h-2 rounded-full ${hasErrors ? 'bg-red-500' : 'bg-green-500'}`}></div>
              <span>{hasErrors ? '编译错误' : '运行正常'}</span>
            </span>
          </div>
          <div>
            <span>预览模式</span>
          </div>
        </div>
      </div>
    </div>
  );
}