'use client';

import { useState, useEffect, useRef } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { appConfig } from '@/config/app.config';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { motion } from 'framer-motion';
import CodeApplicationProgress, { type CodeApplicationState } from '@/components/CodeApplicationProgress';
import { ThemeToggle } from '@/app/components/theme-toggle';
import { ThemeLogo } from '@/app/components/theme-logo';

interface SandboxData {
  sandboxId: string;
  url: string;
  [key: string]: any;
}

interface ChatMessage {
  content: string;
  type: 'user' | 'ai' | 'system' | 'file-update' | 'command' | 'error';
  timestamp: Date;
  metadata?: {
    projectDescription?: string;
    generatedCode?: string;
    appliedFiles?: string[];
    commandType?: 'input' | 'output' | 'error' | 'success';
  };
}

export default function AISandboxPage() {
  const [sandboxData, setSandboxData] = useState<SandboxData | null>(null);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState({ text: 'Not connected', active: false });
  const [responseArea, setResponseArea] = useState<string[]>([]);
  const [structureContent, setStructureContent] = useState('No sandbox created yet');
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      content: 'Welcome! I can help you create amazing React applications from your ideas. Just describe what you want to build and I\'ll generate it for you!\n\nTip: Be specific about your requirements - mention the type of website, key features, design style, and any special functionality you need.',
      type: 'system',
      timestamp: new Date()
    }
  ]);
  const searchParams = useSearchParams();
  const router = useRouter();
  const [aiModel, setAiModel] = useState(() => {
    const modelParam = searchParams.get('model');
    return appConfig.ai.availableModels.includes(modelParam || '') ? modelParam! : appConfig.ai.defaultModel;
  });
  const [showHomeScreen, setShowHomeScreen] = useState(true);
  const [homeScreenFading, setHomeScreenFading] = useState(false);
  const [projectDescription, setProjectDescription] = useState('');
  const [activeTab, setActiveTab] = useState<'generation' | 'preview'>('preview');
  const [showLoadingBackground, setShowLoadingBackground] = useState(false);
  const [loadingStage, setLoadingStage] = useState<'gathering' | 'planning' | 'generating' | null>(null);
  const [sandboxFiles, setSandboxFiles] = useState<Record<string, string>>({});
  const [fileStructure, setFileStructure] = useState<string>('');
  
  const [conversationContext, setConversationContext] = useState<{
    projectRequirements: Array<{ description: string; refinements: string[]; timestamp: Date }>;
    generatedComponents: Array<{ name: string; path: string; content: string }>;
    appliedCode: Array<{ files: string[]; timestamp: Date }>;
    currentProject: string;
    lastGeneratedCode?: string;
  }>({
    projectRequirements: [],
    generatedComponents: [],
    appliedCode: [],
    currentProject: '',
    lastGeneratedCode: undefined
  });
  
  const iframeRef = useRef<HTMLIFrameElement>(null);
  
  const [codeApplicationState, setCodeApplicationState] = useState<CodeApplicationState>({
    stage: null
  });
  
  const [generationProgress, setGenerationProgress] = useState<{
    isGenerating: boolean;
    status: string;
    components: Array<{ name: string; path: string; completed: boolean }>;
    currentComponent: number;
    streamedCode: string;
    isStreaming: boolean;
    isThinking: boolean;
    thinkingText?: string;
    thinkingDuration?: number;
    currentFile?: { path: string; content: string; type: string };
    files: Array<{ path: string; content: string; type: string; completed: boolean }>;
    lastProcessedPosition: number;
    isEdit?: boolean;
  }>({
    isGenerating: false,
    status: '',
    components: [],
    currentComponent: 0,
    streamedCode: '',
    isStreaming: false,
    isThinking: false,
    files: [],
    lastProcessedPosition: 0
  });

  // Clear old conversation data on component mount and create/restore sandbox
  useEffect(() => {
    let isMounted = true;

    const initializePage = async () => {
      // Clear old conversation
      try {
        await fetch('/api/conversation-state', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'clear-old' })
        });
        console.log('[home] Cleared old conversation data on mount');
      } catch (error) {
        console.error('[ai-sandbox] Failed to clear old conversation:', error);
        if (isMounted) {
          addChatMessage('Failed to clear old conversation data.', 'error');
        }
      }
      
      if (!isMounted) return;

      // Check if sandbox ID is in URL
      const sandboxIdParam = searchParams.get('sandbox');
      
      setLoading(true);
      try {
        if (sandboxIdParam) {
          console.log('[home] Attempting to restore sandbox:', sandboxIdParam);
          // For now, just create a new sandbox - you could enhance this to actually restore
          // the specific sandbox if your backend supports it
          await createSandbox(true);
        } else {
          console.log('[home] No sandbox in URL, creating new sandbox automatically...');
          await createSandbox(true);
        }
      } catch (error) {
        console.error('[ai-sandbox] Failed to create or restore sandbox:', error);
        if (isMounted) {
          addChatMessage('Failed to create or restore sandbox.', 'error');
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };
    
    initializePage();

    return () => {
      isMounted = false;
    };
  }, []); // Run only on mount
  
  useEffect(() => {
    // Handle Escape key for home screen
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && showHomeScreen) {
        setHomeScreenFading(true);
        setTimeout(() => {
          setShowHomeScreen(false);
          setHomeScreenFading(false);
        }, 500);
      }
    };
    
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [showHomeScreen]);

  // Add to chat messages when project is created
  useEffect(() => {
    if (sandboxData && !loading && !showHomeScreen) {
      addChatMessage('Sandbox ready! You can now start building your project.', 'system');
    }
  }, [sandboxData, loading, showHomeScreen]);

  // New function to handle project creation from description
  const handleProjectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectDescription.trim()) return;
    
    setHomeScreenFading(true);
    
    // Clear messages and show project creation message
    setChatMessages([]);
    addChatMessage(`Creating your project: "${projectDescription}"`, 'system');
    
    // Start creating sandbox
    const sandboxPromise = !sandboxData ? createSandbox(true) : Promise.resolve();
    
    // Set loading stage
    setLoadingStage('planning');
    setActiveTab('preview');
    
    setTimeout(async () => {
      setShowHomeScreen(false);
      setHomeScreenFading(false);
      
      // Wait for sandbox to be ready
      await sandboxPromise;
      
      // Store project requirements in conversation context
      setConversationContext(prev => ({
        ...prev,
        projectRequirements: [...prev.projectRequirements, {
          description: projectDescription,
          refinements: [],
          timestamp: new Date()
        }],
        currentProject: projectDescription
      }));
      
      // Set loading stage to generating
      setLoadingStage('generating');
      setActiveTab('generation');
      
      try {
        // Generate project based on description
        await generateProjectFromDescription(projectDescription);
        
        addChatMessage(
          `Successfully created your React app! The project is now ready, and you can ask me to modify or add features as needed.`,
          'ai',
          {
            projectDescription: projectDescription,
            generatedCode: conversationContext.lastGeneratedCode
          }
        );
        
      } catch (error: any) {
        console.error('Failed to generate project:', error);
        addChatMessage(`Failed to generate project: ${error.message}`, 'error');
      } finally {
        setLoadingStage(null);
        setActiveTab('preview');
      }
    }, 1000);
  };

  // New function to generate project from description
  const generateProjectFromDescription = async (description: string) => {
    const prompt = `Create a complete React application based on the following project description:

PROJECT DESCRIPTION:
${description}

REQUIREMENTS:
1. Create a COMPLETE React application with App.jsx as the main component
2. App.jsx MUST import and render all other components
3. Implement all features and functionality described in the project description
4. Use a modern, professional design with excellent user experience
5. Make it fully responsive for all device sizes
6. Include hover effects and smooth transitions
7. Create separate components for major sections and features
8. Use semantic HTML5 elements for accessibility
9. Use Tailwind CSS for ALL styling (no custom CSS files)
10. Make sure the app actually renders visible content

STYLING GUIDELINES:
- Use a clean, modern design system
- Implement consistent spacing and typography
- Use appropriate color schemes for the project type
- Include proper visual hierarchy
- Add subtle animations and micro-interactions
- Ensure high contrast for accessibility

IMPORTANT CONSTRAINTS:
- DO NOT use React Router or any routing libraries
- Use regular <a> tags with href="#section" for navigation
- This is a single-page application, no routing needed
- ALWAYS create src/App.jsx that imports ALL components
- Each component should be in src/components/
- Use Tailwind CSS for ALL styling
- Make sure the app actually renders visible content
- Create ALL components that you reference in imports

Focus on creating a professional, fully-functional application that meets all the described requirements.`;

    setGenerationProgress(prev => ({
      isGenerating: true,
      status: 'Initializing AI...',
      components: [],
      currentComponent: 0,
      streamedCode: '',
      isStreaming: true,
      isThinking: false,
      thinkingText: undefined,
      thinkingDuration: undefined,
      files: prev.files || [],
      currentFile: undefined,
      lastProcessedPosition: 0
    }));

    const aiResponse = await fetch('/api/generate-ai-code-stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        prompt,
        model: aiModel,
        context: {
          sandboxId: sandboxData?.sandboxId,
          structure: structureContent,
          conversationContext: conversationContext
        }
      })
    });

    if (!aiResponse.ok || !aiResponse.body) {
      throw new Error('Failed to generate code');
    }

    const reader = aiResponse.body.getReader();
    const decoder = new TextDecoder();
    let generatedCode = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      
      const chunk = decoder.decode(value);
      const lines = chunk.split('\n');
      
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.slice(6));
            
            if (data.type === 'status') {
              setGenerationProgress(prev => ({ ...prev, status: data.message }));
            } else if (data.type === 'thinking') {
              setGenerationProgress(prev => ({ 
                ...prev, 
                isThinking: true,
                thinkingText: (prev.thinkingText || '') + data.text
              }));
            } else if (data.type === 'thinking_complete') {
              setGenerationProgress(prev => ({ 
                ...prev, 
                isThinking: false,
                thinkingDuration: data.duration
              }));
            } else if (data.type === 'conversation') {
              let text = data.text || '';
              text = text.replace(/<package>[^<]*<\/package>/g, '');
              text = text.replace(/<packages>[^<]*<\/packages>/g, '');
              
              if (!text.includes('<file') && !text.includes('import React') && 
                  !text.includes('export default') && !text.includes('className=') &&
                  text.trim().length > 0) {
                addChatMessage(text.trim(), 'ai');
              }
            } else if (data.type === 'stream' && data.raw) {
              setGenerationProgress(prev => {
                const newStreamedCode = prev.streamedCode + data.text;
                
                const updatedState = { 
                  ...prev, 
                  streamedCode: newStreamedCode,
                  isStreaming: true,
                  isThinking: false,
                  status: 'Generating code...'
                };
                
                // Process complete files from the accumulated stream
                const fileRegex = /<file path="([^"]+)">([^]*?)<\/file>/g;
                let match;
                const processedFiles = new Set(prev.files.map(f => f.path));
                
                while ((match = fileRegex.exec(newStreamedCode)) !== null) {
                  const filePath = match[1];
                  const fileContent = match[2];
                  
                  if (!processedFiles.has(filePath)) {
                    const fileExt = filePath.split('.').pop() || '';
                    const fileType = fileExt === 'jsx' || fileExt === 'js' ? 'javascript' :
                                    fileExt === 'css' ? 'css' :
                                    fileExt === 'json' ? 'json' :
                                    fileExt === 'html' ? 'html' : 'text';
                    
                    updatedState.files = [...updatedState.files, {
                      path: filePath,
                      content: fileContent.trim(),
                      type: fileType,
                      completed: true
                    }];
                    
                    updatedState.status = `Completed ${filePath}`;
                    processedFiles.add(filePath);
                  }
                }
                
                return updatedState;
              });
            } else if (data.type === 'complete') {
              generatedCode = data.code || generatedCode;
              
              // Final completion
              setGenerationProgress(prev => ({
                ...prev,
                isGenerating: false,
                isStreaming: false,
                streamedCode: generatedCode,
                status: 'Generation complete!'
              }));
            }
          } catch (error) {
            console.error('Error parsing stream data:', error);
          }
        }
      }
    }

    // Apply generated code to sandbox
    if (sandboxData && generatedCode) {
      await applyGeneratedCode(generatedCode, false);
    }

    // Update conversation context with generated code
    setConversationContext(prev => ({
      ...prev,
      lastGeneratedCode: generatedCode
    }));
  };

  // Helper function to add chat messages
  const addChatMessage = (content: string, type: ChatMessage['type'], metadata?: ChatMessage['metadata']) => {
    setChatMessages(prev => [
      ...prev,
      {
        content,
        type,
        timestamp: new Date(),
        metadata
      }
    ]);
  };

  // Helper functions
  const updateStatus = (text: string, active: boolean) => {
    setStatus({ text, active });
  };

  const log = (message: string, type: 'info' | 'error' | 'command' = 'info') => {
    setResponseArea(prev => [...prev, `[${type}] ${message}`]);
  };

  const displayStructure = (structure: any) => {
    if (typeof structure === 'object') {
      setStructureContent(JSON.stringify(structure, null, 2));
    } else {
      setStructureContent(structure || 'No structure available');
    }
  };

  const fetchSandboxFiles = async () => {
    if (!sandboxData?.sandboxId) return;
    
    try {
      const response = await fetch('/api/get-sandbox-files', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sandboxId: sandboxData.sandboxId })
      });
      
      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          setSandboxFiles(data.files || {});
          if (data.structure) {
            setFileStructure(data.structure);
          }
        }
      }
    } catch (error) {
      console.error('Failed to fetch sandbox files:', error);
    }
  };

  const createSandbox = async (fromHomeScreen = false) => {
    console.log('[createSandbox] Starting sandbox creation...');
    setLoading(true);
    setShowLoadingBackground(true);
    updateStatus('Creating sandbox...', false);
    setResponseArea([]);
    
    try {
      const response = await fetch('/api/create-ai-sandbox', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      
      const data = await response.json();
      console.log('[createSandbox] Response data:', data);
      
      if (data.success) {
        setSandboxData(data);
        updateStatus('Sandbox active', true);
        log('Sandbox created successfully!');
        log(`Sandbox ID: ${data.sandboxId}`);
        log(`URL: ${data.url}`);
        
        // Update URL with sandbox ID
        const newParams = new URLSearchParams(searchParams.toString());
        newParams.set('sandbox', data.sandboxId);
        newParams.set('model', aiModel);
        router.push(`/?${newParams.toString()}`, { scroll: false });
        
        // Fade out loading background after sandbox loads
        setTimeout(() => {
          setShowLoadingBackground(false);
        }, 3000);
        
        if (data.structure) {
          displayStructure(data.structure);
        }
        
        // Fetch sandbox files after creation
        setTimeout(fetchSandboxFiles, 1000);
        
        // Restart Vite server to ensure it's running
        setTimeout(async () => {
          try {
            console.log('[createSandbox] Ensuring Vite server is running...');
            const restartResponse = await fetch('/api/restart-vite', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' }
            });
            
            if (restartResponse.ok) {
              const restartData = await restartResponse.json();
              if (restartData.success) {
                console.log('[createSandbox] Vite server started successfully');
              }
            }
          } catch (error) {
            console.error('[createSandbox] Error starting Vite server:', error);
          }
        }, 2000);
        
        // Only add welcome message if not coming from home screen
        if (!fromHomeScreen) {
          addChatMessage(`Sandbox created! ID: ${data.sandboxId}. I now have context of your sandbox and can help you build your app. Just describe what you want and I'll create it!`, 'system');
        }
        
        setTimeout(() => {
          if (iframeRef.current) {
            iframeRef.current.src = data.url;
          }
        }, 100);
      } else {
        throw new Error(data.error || 'Unknown error');
      }
    } catch (error: any) {
      console.error('[createSandbox] Error:', error);
      updateStatus('Error', false);
      log(`Failed to create sandbox: ${error.message}`, 'error');
      addChatMessage(`Failed to create sandbox: ${error.message}`, 'system');
    } finally {
      setLoading(false);
    }
  };

  const applyGeneratedCode = async (code: string, isEdit: boolean = false) => {
    setLoading(true);
    log('Applying AI-generated code...');
    
    try {
      // Show progress component instead of individual messages
      setCodeApplicationState({ stage: 'analyzing' });
      
      // Get pending packages from tool calls
      const pendingPackages = ((window as any).pendingPackages || []).filter((pkg: any) => pkg && typeof pkg === 'string');
      if (pendingPackages.length > 0) {
        console.log('[applyGeneratedCode] Sending packages from tool calls:', pendingPackages);
        // Clear pending packages after use
        (window as any).pendingPackages = [];
      }
      
      // Use streaming endpoint for real-time feedback
      const response = await fetch('/api/apply-ai-code-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          response: code,
          isEdit: isEdit,
          packages: pendingPackages,
          sandboxId: sandboxData?.sandboxId // Pass the sandbox ID to ensure proper connection
        })
      });
      
      if (!response.ok) {
        throw new Error(`Failed to apply code: ${response.statusText}`);
      }
      
      // Handle streaming response
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let finalData: any = null;
      
      while (reader) {
        const { done, value } = await reader.read();
        if (done) break;
        
        const chunk = decoder.decode(value);
        const lines = chunk.split('\n');
        
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              
              switch (data.type) {
                case 'start':
                  setCodeApplicationState({ stage: 'analyzing' });
                  break;
                  
                case 'step':
                  if (data.message.includes('Installing') && data.packages) {
                    setCodeApplicationState({ 
                      stage: 'installing', 
                      packages: data.packages 
                    });
                  } else if (data.message.includes('Creating files') || data.message.includes('Applying')) {
                    setCodeApplicationState({ 
                      stage: 'applying'
                    });
                  }
                  break;
                  
                case 'complete':
                  finalData = data;
                  setCodeApplicationState({ stage: 'complete' });
                  setTimeout(() => {
                    setCodeApplicationState({ stage: null });
                  }, 3000);
                  break;
                  
                case 'error':
                  addChatMessage(`Error: ${data.message || data.error || 'Unknown error'}`, 'system');
                  break;
                  
                case 'info':
                  if (data.message) {
                    addChatMessage(data.message, 'system');
                  }
                  break;
              }
            } catch (e) {
              // Ignore parse errors
            }
          }
        }
      }
      
      // Process final data
      if (finalData && finalData.type === 'complete') {
        const data = {
          success: true,
          results: finalData.results,
          explanation: finalData.explanation,
          structure: finalData.structure,
          message: finalData.message
        };
        
        if (data.success) {
          const { results } = data;
        
          // Log package installation results
          if (results.packagesInstalled?.length > 0) {
            log(`Packages installed: ${results.packagesInstalled.join(', ')}`);
          }
          
          if (results.filesCreated?.length > 0) {
            log('Files created:');
            results.filesCreated.forEach((file: string) => {
              log(`  ${file}`, 'command');
            });
            
            // Force refresh the iframe to show new files
            if (sandboxData?.sandboxId && results.filesCreated.length > 0) {
              setTimeout(() => {
                if (iframeRef.current) {
                  iframeRef.current.src = iframeRef.current.src;
                }
              }, 1000);
            }
          }
          
          // Update conversation context with applied code
          setConversationContext(prev => ({
            ...prev,
            appliedCode: [...prev.appliedCode, {
              files: [...(results.filesCreated || []), ...(results.filesUpdated || [])],
              timestamp: new Date()
            }]
          }));
          
          if (data.structure) {
            displayStructure(data.structure);
          }
          
          log('Code applied successfully!');
        }
      }
    } catch (error: any) {
      console.error('[applyGeneratedCode] Error:', error);
      log(`Failed to apply code: ${error.message}`, 'error');
      addChatMessage(`Failed to apply code: ${error.message}`, 'system');
    } finally {
      setLoading(false);
      setCodeApplicationState({ stage: null });
    }
  };

  return (
    <div className="h-screen bg-background flex flex-col overflow-hidden">
      {showHomeScreen && (
        <motion.div
          className={`fixed inset-0 z-50 bg-white ${homeScreenFading ? 'opacity-0' : 'opacity-100'}`}
          transition={{ duration: 0.5 }}
        >
          <div className="h-full flex items-center justify-center p-4">
            <div className="text-center max-w-4xl mx-auto">
              <h1 className="text-4xl lg:text-6xl font-bold text-gray-900 mb-4 tracking-tight">
                Open Lovable
              </h1>
              <p className="text-xl lg:text-2xl text-gray-600 mb-12 font-light">
                Describe your dream website, and I'll build it for you.
              </p>
              
              <form onSubmit={handleProjectSubmit} className="max-w-3xl mx-auto">
                <div className="mb-6">
                  <Textarea
                    value={projectDescription}
                    onChange={(e) => setProjectDescription(e.target.value)}
                    placeholder="Describe the website you want to create...\n\nFor example: 'A modern portfolio website with dark theme for a photographer, including a hero section, gallery with lightbox, about section, and contact form with social media links'"
                    className="w-full h-40 p-6 text-lg border-2 border-gray-300 rounded-xl focus:border-blue-500 focus:outline-none resize-none"
                    autoFocus
                  />
                </div>
                
                {/* AI Model Selector */}
                <div className="mb-6 flex items-center justify-center space-x-4">
                  <label className="text-sm font-medium text-gray-700">AI Model:</label>
                  <select 
                    value={aiModel}
                    onChange={(e) => setAiModel(e.target.value)}
                    className="px-4 py-2 border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                  >
                    {appConfig.ai.availableModels.map(model => (
                      <option key={model} value={model}>
                        {appConfig.ai.modelDisplayNames[model] || model}
                      </option>
                    ))}
                  </select>
                </div>
                
                <Button 
                  type="submit" 
                  disabled={!projectDescription.trim()}
                  className="w-full h-14 text-xl font-semibold bg-blue-600 hover:bg-blue-700 transition-colors"
                >
                  ✨ Create My Website
                </Button>
              </form>
              
              <div className="mt-6 text-sm text-gray-500 space-y-1">
                <p>Be specific about features, design style, colors, and functionality for best results</p>
                <p className="text-xs">Selected: <span className="font-medium">{appConfig.ai.modelDisplayNames[aiModel] || aiModel}</span></p>
              </div>
            </div>
          </div>
        </motion.div>
      )}
      
      {!showHomeScreen && (
        <div className="flex h-full">
          {/* Left sidebar for generation progress */}
          <div className="w-80 border-r border-border bg-card flex flex-col">
            <div className="p-4 border-b border-border">
              <h2 className="font-semibold text-lg">Project: {conversationContext.currentProject}</h2>
            </div>
            
            {/* Generation Progress */}
            {(generationProgress.isGenerating || generationProgress.files.length > 0) && (
              <div className="flex-1 p-4">
                <CodeApplicationProgress 
                  state={codeApplicationState}
                  progress={generationProgress}
                />
              </div>
            )}
            
            {/* Chat messages */}
            <div className="flex-1 p-4 overflow-y-auto">
              <div className="space-y-2">
                {chatMessages.map((msg, idx) => (
                  <div key={idx} className={`p-2 rounded text-sm ${
                    msg.type === 'system' ? 'bg-blue-50 text-blue-700' :
                    msg.type === 'ai' ? 'bg-green-50 text-green-700' :
                    msg.type === 'error' ? 'bg-red-50 text-red-700' :
                    'bg-gray-50 text-gray-700'
                  }`}>
                    {msg.content}
                  </div>
                ))}
              </div>
            </div>
          </div>
          
          {/* Main content area - Preview */}
          <div className="flex-1 flex flex-col">
            {/* Header */}
            <div className="h-12 border-b border-border bg-card flex items-center px-4">
              <div className="flex space-x-1">
                <div className={`px-3 py-1 rounded text-sm font-medium ${
                  activeTab === 'preview' 
                    ? 'bg-blue-100 text-blue-700' 
                    : 'text-gray-600 hover:text-gray-900'
                }`}>
                  Preview
                </div>
              </div>
              
              <div className="ml-auto flex items-center space-x-4 text-sm text-gray-500">
                {/* AI Model Selector */}
                <div className="flex items-center space-x-2">
                  <label className="text-xs font-medium">Model:</label>
                  <select 
                    value={aiModel}
                    onChange={(e) => {
                      setAiModel(e.target.value);
                      // Update URL with new model
                      const newParams = new URLSearchParams(searchParams.toString());
                      newParams.set('model', e.target.value);
                      router.push(`/?${newParams.toString()}`, { scroll: false });
                    }}
                    className="px-2 py-1 text-xs border border-gray-300 rounded bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    {appConfig.ai.availableModels.map(model => (
                      <option key={model} value={model}>
                        {appConfig.ai.modelDisplayNames[model] || model}
                      </option>
                    ))}
                  </select>
                </div>
                
                {sandboxData && (
                  <span>Sandbox: {sandboxData.sandboxId.slice(-8)}</span>
                )}
              </div>
            </div>
            
            {/* Preview content */}
            <div className="flex-1 bg-white relative">
              {sandboxData ? (
                <iframe
                  ref={iframeRef}
                  src={sandboxData.url}
                  className="w-full h-full border-0"
                  title="Sandbox Preview"
                />
              ) : (
                <div className="flex items-center justify-center h-full text-gray-500">
                  <div className="text-center">
                    <div className="text-2xl mb-2">🚀</div>
                    <p>Setting up your development environment...</p>
                  </div>
                </div>
              )}
              
              {/* Loading overlay */}
              {(loadingStage || showLoadingBackground) && (
                <div className="absolute inset-0 bg-white bg-opacity-90 flex items-center justify-center">
                  <div className="text-center">
                    <div className="animate-spin w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full mx-auto mb-4"></div>
                    <p className="text-lg font-medium text-gray-700">
                      {loadingStage === 'planning' ? 'Planning your project...' :
                       loadingStage === 'generating' ? 'Generating your React app...' :
                       'Setting up development environment...'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}