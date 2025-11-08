'use client';

import React from 'react';
import { useWorkspaceStore, type ViewMode, type ResponsiveMode, responsiveConfigs } from '@/app/stores/workspace.store';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/dropdown-select';
import { Badge } from '@/components/ui/badge';
import { RefreshCw, ExternalLink, Monitor, Smartphone, Tablet, Eye, Code, Split, Copy, Check } from 'lucide-react';

interface WorkspaceHeaderProps {
  className?: string;
}

export function WorkspaceHeader({ className = '' }: WorkspaceHeaderProps) {
  const {
    viewMode,
    responsiveMode,
    previewUrl,
    sandboxData,
    isLoading,
    hasErrors,
    setViewMode,
    setResponsiveMode,
    refreshPreview,
    openInNewTab,
  } = useWorkspaceStore();

  // 视图模式配置
  const viewModeConfig = {
    preview: { icon: Eye, label: '预览', color: 'bg-blue-100 text-blue-700' },
    editor: { icon: Code, label: '编辑', color: 'bg-green-100 text-green-700' },
    split: { icon: Split, label: '分屏', color: 'bg-purple-100 text-purple-700' }
  };

  // 响应式模式图标
  const getResponsiveIcon = (mode: ResponsiveMode) => {
    switch (mode) {
      case 'desktop': return Monitor;
      case 'tablet': return Tablet;
      case 'mobile': return Smartphone;
      default: return Monitor;
    }
  };

  // 复制URL到剪贴板
  const [copySuccess, setCopySuccess] = React.useState(false);
  
  const handleCopyUrl = async () => {
    if (previewUrl) {
      try {
        await navigator.clipboard.writeText(previewUrl);
        setCopySuccess(true);
        setTimeout(() => setCopySuccess(false), 2000);
      } catch (error) {
        console.error('复制URL失败:', error);
      }
    }
  };

  return (
    <div className={`bg-white border-b border-gray-200 px-4 py-3 ${className}`}>
      <div className="flex items-center justify-between">
        {/* 左侧：视图模式切换 */}
        <div className="flex items-center space-x-4">
          {/* 视图模式标签组 */}
          <div className="flex items-center bg-gray-100 rounded-lg p-1">
            {Object.entries(viewModeConfig).map(([mode, config]) => {
              const Icon = config.icon;
              const isActive = viewMode === mode;
              
              return (
                <button
                  key={mode}
                  onClick={() => setViewMode(mode as ViewMode)}
                  className={`
                    flex items-center space-x-1 px-3 py-1.5 rounded-md text-sm font-medium transition-all
                    ${isActive 
                      ? 'bg-white shadow-sm text-gray-900 ring-1 ring-gray-300' 
                      : 'text-gray-600 hover:text-gray-900 hover:bg-white/50'
                    }
                  `}
                >
                  <Icon size={16} />
                  <span>{config.label}</span>
                </button>
              );
            })}
          </div>

          {/* 沙盒状态 */}
          {sandboxData && (
            <div className="flex items-center space-x-2">
              <Badge variant="outline" className="text-xs">
                沙盒: {sandboxData.sandboxId.slice(-8)}
              </Badge>
              {hasErrors && (
                <Badge variant="destructive" className="text-xs">
                  ⚠️ 编译错误
                </Badge>
              )}
            </div>
          )}
        </div>

        {/* 右侧：预览工具栏 */}
        {(viewMode === 'preview' || viewMode === 'split') && previewUrl && (
          <div className="flex items-center space-x-2">
            {/* 响应式模式选择 */}
            <Select 
              value={responsiveMode} 
              onValueChange={(value: ResponsiveMode) => setResponsiveMode(value)}
            >
              <SelectTrigger className="w-32 h-8 text-xs">
                <SelectValue>
                  <div className="flex items-center space-x-1">
                    {React.createElement(getResponsiveIcon(responsiveMode), { size: 14 })}
                    <span>{responsiveConfigs[responsiveMode].label}</span>
                  </div>
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {Object.entries(responsiveConfigs).map(([mode, config]) => {
                  const Icon = getResponsiveIcon(mode as ResponsiveMode);
                  return (
                    <SelectItem key={mode} value={mode}>
                      <div className="flex items-center space-x-2">
                        <Icon size={14} />
                        <span>{config.label}</span>
                        <span className="text-xs text-gray-500">
                          {config.width} × {config.height}
                        </span>
                      </div>
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>

            {/* 工具按钮组 */}
            <div className="flex items-center space-x-1">
              {/* 刷新按钮 */}
              <Button
                variant="ghost"
                size="sm"
                onClick={refreshPreview}
                disabled={isLoading}
                className="h-8 px-2 toolbar-button tooltip"
                data-tooltip="刷新预览"
              >
                <RefreshCw 
                  size={14} 
                  className={isLoading ? 'animate-spin' : 'transition-transform hover:rotate-180'} 
                />
              </Button>

              {/* 新窗口打开 */}
              <Button
                variant="ghost"
                size="sm"
                onClick={openInNewTab}
                className="h-8 px-2 toolbar-button tooltip"
                data-tooltip="在新标签页中打开"
              >
                <ExternalLink size={14} className="transition-transform hover:scale-110" />
              </Button>

              {/* 复制URL */}
              <Button
                variant="ghost"
                size="sm"
                onClick={handleCopyUrl}
                className={`h-8 px-2 toolbar-button tooltip ${copySuccess ? 'text-green-600' : ''}`}
                data-tooltip={copySuccess ? "已复制!" : "复制预览URL"}
              >
                {copySuccess ? 
                  <Check size={14} className="transition-all" /> : 
                  <Copy size={14} className="transition-transform hover:scale-110" />
                }
              </Button>
            </div>

            {/* 预览URL显示 */}
            <div className="text-xs text-gray-500 max-w-xs truncate">
              {previewUrl}
            </div>
          </div>
        )}

        {/* 编辑器模式工具栏占位 */}
        {viewMode === 'editor' && (
          <div className="flex items-center space-x-2">
            <Badge variant="outline" className="text-xs">
              编辑器模式 (Phase 2)
            </Badge>
          </div>
        )}
      </div>
    </div>
  );
}