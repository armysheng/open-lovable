import { create } from 'zustand';
import type { SandboxData } from '@/types/sandbox';

// 工作区视图模式
export type ViewMode = 'preview' | 'editor' | 'split';

// 响应式预览模式
export type ResponsiveMode = 'desktop' | 'tablet' | 'mobile';

// 工作区状态接口
interface WorkspaceState {
  // 视图状态
  viewMode: ViewMode;
  responsiveMode: ResponsiveMode;
  
  // 预览状态
  previewUrl: string | null;
  isLoading: boolean;
  hasErrors: boolean;
  
  // 沙盒状态
  sandboxData: SandboxData | null;
  
  // UI状态
  showStatusBar: boolean;
  isToolbarVisible: boolean;
}

// 工作区操作接口
interface WorkspaceActions {
  // 视图模式控制
  setViewMode: (mode: ViewMode) => void;
  setResponsiveMode: (mode: ResponsiveMode) => void;
  toggleViewMode: () => void;
  
  // 预览控制
  setPreviewUrl: (url: string | null) => void;
  setLoading: (loading: boolean) => void;
  setHasErrors: (hasErrors: boolean) => void;
  refreshPreview: () => void;
  openInNewTab: () => void;
  
  // 沙盒管理
  setSandboxData: (data: SandboxData | null) => void;
  
  // UI控制
  toggleStatusBar: () => void;
  toggleToolbar: () => void;
  
  // 重置状态
  reset: () => void;
}

// 完整的工作区Store类型
export type WorkspaceStore = WorkspaceState & WorkspaceActions;

// 默认状态
const defaultState: WorkspaceState = {
  viewMode: 'preview',
  responsiveMode: 'desktop',
  previewUrl: null,
  isLoading: false,
  hasErrors: false,
  sandboxData: null,
  showStatusBar: true,
  isToolbarVisible: true,
};

// 响应式模式配置
export const responsiveConfigs = {
  desktop: {
    width: '100%',
    height: '100%',
    label: '桌面端',
    icon: '💻'
  },
  tablet: {
    width: '768px',
    height: '1024px',
    label: '平板',
    icon: '📱'
  },
  mobile: {
    width: '375px',
    height: '812px',
    label: '手机',
    icon: '📱'
  }
} as const;

// 创建工作区Store
export const useWorkspaceStore = create<WorkspaceStore>((set, get) => ({
  // 初始状态
  ...defaultState,
  
  // 视图模式控制
  setViewMode: (mode: ViewMode) => {
    set({ viewMode: mode });
  },
  
  setResponsiveMode: (mode: ResponsiveMode) => {
    set({ responsiveMode: mode });
  },
  
  toggleViewMode: () => {
    const { viewMode } = get();
    const nextMode: ViewMode = viewMode === 'preview' ? 'editor' : 
                              viewMode === 'editor' ? 'split' : 'preview';
    set({ viewMode: nextMode });
  },
  
  // 预览控制
  setPreviewUrl: (url: string | null) => {
    set({ previewUrl: url });
  },
  
  setLoading: (loading: boolean) => {
    set({ isLoading: loading });
  },
  
  setHasErrors: (hasErrors: boolean) => {
    set({ hasErrors });
  },
  
  refreshPreview: () => {
    const { previewUrl } = get();
    if (previewUrl) {
      // 触发iframe刷新
      const iframe = document.querySelector('#preview-iframe') as HTMLIFrameElement;
      if (iframe) {
        iframe.src = iframe.src;
      }
    }
  },
  
  openInNewTab: () => {
    const { previewUrl } = get();
    if (previewUrl) {
      window.open(previewUrl, '_blank', 'noopener,noreferrer');
    }
  },
  
  // 沙盒管理
  setSandboxData: (data: SandboxData | null) => {
    set({ 
      sandboxData: data,
      previewUrl: data?.url || null 
    });
  },
  
  // UI控制
  toggleStatusBar: () => {
    set(state => ({ showStatusBar: !state.showStatusBar }));
  },
  
  toggleToolbar: () => {
    set(state => ({ isToolbarVisible: !state.isToolbarVisible }));
  },
  
  // 重置状态
  reset: () => {
    set(defaultState);
  }
}));

// 选择器Hooks（优化性能）
export const useViewMode = () => useWorkspaceStore(state => state.viewMode);
export const useResponsiveMode = () => useWorkspaceStore(state => state.responsiveMode);
export const usePreviewUrl = () => useWorkspaceStore(state => state.previewUrl);
export const useIsLoading = () => useWorkspaceStore(state => state.isLoading);
export const useSandboxData = () => useWorkspaceStore(state => state.sandboxData);