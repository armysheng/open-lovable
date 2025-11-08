'use client';

import React from 'react';
import { useWorkspaceStore, responsiveConfigs } from '@/app/stores/workspace.store';
import { cn } from '@/lib/utils';

interface ResponsiveFrameProps {
  src: string;
  className?: string;
  onLoad?: (event: React.SyntheticEvent<HTMLIFrameElement>) => void;
  onError?: (event: React.SyntheticEvent<HTMLIFrameElement>) => void;
}

export function ResponsiveFrame({ 
  src, 
  className = '', 
  onLoad, 
  onError 
}: ResponsiveFrameProps) {
  const { responsiveMode, isLoading } = useWorkspaceStore();
  const config = responsiveConfigs[responsiveMode];

  // 响应式容器样式
  const getContainerStyles = () => {
    if (responsiveMode === 'desktop') {
      return {
        width: '100%',
        height: '100%',
      };
    }
    
    return {
      width: config.width,
      height: config.height,
      minWidth: config.width,
      minHeight: config.height,
    };
  };

  return (
    <div className="flex-1 bg-gray-50 p-4 overflow-auto" style={{height: '100%', minHeight: 0}}>
      <div 
        className={cn(
          "relative bg-white overflow-hidden transition-all duration-300 ease-in-out responsive-frame",
          responsiveMode === 'desktop' ? "w-full" : "device-frame shadow-lg border border-gray-200 mx-auto",
          responsiveMode === 'mobile' && "mobile rounded-3xl",
          responsiveMode === 'tablet' && "tablet rounded-xl",
          className
        )}
        style={responsiveMode === 'desktop' ? {width: '100%', height: '100%'} : getContainerStyles()}
      >
        {/* 响应式标签 */}
        {responsiveMode !== 'desktop' && (
          <div className="absolute -top-6 left-0 z-10">
            <div className="bg-gray-800 text-white text-xs px-2 py-1 rounded-t-md">
              {config.icon} {config.label} ({config.width} × {config.height})
            </div>
          </div>
        )}

        {/* 加载状态遮罩 */}
        {isLoading && (
          <div className="absolute inset-0 bg-white bg-opacity-90 flex items-center justify-center z-20">
            <div className="text-center">
              <div className="animate-spin w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full mx-auto mb-2"></div>
              <p className="text-sm text-gray-600">加载中...</p>
            </div>
          </div>
        )}

        {/* iframe */}
        <iframe
          id="preview-iframe"
          src={src}
          className="w-full h-full border-0"
          title="预览"
          onLoad={(e) => {
            // 检测编译错误
            try {
              const iframe = e.target as HTMLIFrameElement;
              const iframeDoc = iframe.contentDocument;
              if (iframeDoc) {
                const errorOverlay = iframeDoc.querySelector('#vite-error-overlay');
                if (errorOverlay) {
                  useWorkspaceStore.getState().setHasErrors(true);
                } else {
                  useWorkspaceStore.getState().setHasErrors(false);
                }
              }
            } catch (error) {
              // Cross-origin restrictions, ignore
            }
            onLoad?.(e);
          }}
          onError={onError}
          sandbox="allow-scripts allow-same-origin allow-forms allow-downloads allow-modals"
        />

        {/* 响应式辅助线 */}
        {responsiveMode !== 'desktop' && (
          <>
            {/* 顶部尺寸标尺 */}
            <div className="absolute -top-4 left-0 right-0 h-2 bg-gradient-to-r from-blue-200 to-purple-200 opacity-30"></div>
            {/* 左侧尺寸标尺 */}
            <div className="absolute -left-4 top-0 bottom-0 w-2 bg-gradient-to-b from-blue-200 to-purple-200 opacity-30"></div>
          </>
        )}
      </div>
    </div>
  );
}