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
  const [projectDescription, setProjectDescription] = useState('凡人修仙传官网');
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
          // Restore existing sandbox by setting the sandbox data
          const sandboxUrl = `https://5173-${sandboxIdParam}.e2b.app`;
          console.log('[home] Restoring sandbox with URL:', sandboxUrl);
          
          setSandboxData({
            sandboxId: sandboxIdParam,
            url: sandboxUrl,
            success: true,
            message: 'Sandbox restored from URL'
          });
          
          updateStatus('Checking sandbox...', false);
          
          // Skip the home screen since we're restoring
          setShowHomeScreen(false);
          
          // Show loading state while checking
          setShowLoadingBackground(true);
          
          // Wait for sandbox to be ready before setting iframe URL
          console.log('[home] Waiting for sandbox to be ready...');
          setTimeout(async () => {
            await waitForSandboxReady(sandboxUrl);
            setShowLoadingBackground(false);
          }, 1000);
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
    
    // Wait for existing sandbox to be ready (created by useEffect)
    console.log('[handleProjectSubmit] Current sandboxData:', sandboxData);
    
    // Set loading stage
    setLoadingStage('planning');
    setActiveTab('preview');
    
    setTimeout(async () => {
      setShowHomeScreen(false);
      setHomeScreenFading(false);
      
      // If no sandbox exists, create one now and wait for it
      let effectiveSandboxData = sandboxData;
      if (!effectiveSandboxData) {
        console.log('[handleProjectSubmit] No sandbox found, creating one now...');
        effectiveSandboxData = await createSandbox(true);
        console.log('[handleProjectSubmit] Sandbox created and ready:', effectiveSandboxData.sandboxId);
      } else {
        console.log('[handleProjectSubmit] Using existing sandbox:', effectiveSandboxData.sandboxId);
      }
      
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
        await generateProjectFromDescription(projectDescription, effectiveSandboxData);
        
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
  const generateProjectFromDescription = async (description: string, explicitSandboxData?: any) => {
    const prompt = `Create a complete React application based on the following project description:

PROJECT DESCRIPTION:
${description}

CRITICAL REQUIREMENTS:
1. Create a COMPLETE React application with App.jsx as the main component
2. App.jsx MUST import and render all other components
3. MANDATORY: Create EVERY SINGLE component file that App.jsx imports - NO missing files allowed
4. VERIFY: Every import statement in App.jsx must have a corresponding component file
5. Implement all features and functionality described in the project description
6. Use a modern, professional design with excellent user experience
7. Make it fully responsive for all device sizes
8. Include hover effects and smooth transitions
9. Create separate components for major sections and features
10. Use semantic HTML5 elements for accessibility
11. Use Tailwind CSS for ALL styling (no custom CSS files)
12. Make sure the app actually renders visible content WITHOUT any compilation errors

STYLING GUIDELINES:
- Use a clean, modern design system
- Implement consistent spacing and typography
- Use appropriate color schemes for the project type
- Include proper visual hierarchy
- Add subtle animations and micro-interactions
- Ensure high contrast for accessibility

CRITICAL CONSTRAINTS:
- DO NOT use React Router or any routing libraries
- Use regular <a> tags with href="#section" for navigation
- This is a single-page application, no routing needed
- ALWAYS create src/App.jsx that imports ALL components
- Each component should be in src/components/
- Use Tailwind CSS for ALL styling
- Make sure the app actually renders visible content
- Create ALL components that you reference in imports

VALIDATION CHECKLIST (MUST VERIFY):
1. Count all import statements in App.jsx
2. Create the exact same number of component files
3. Each component file must export a default React component
4. Each component must render actual content (not empty divs)
5. All components must use Tailwind CSS classes
6. Test mentally: "Will this compile without errors?"

EXAMPLE STRUCTURE:
If App.jsx imports: Header, Hero, About, Contact
Then you MUST create: Header.jsx, Hero.jsx, About.jsx, Contact.jsx

Focus on creating a professional, fully-functional application that COMPILES AND RUNS WITHOUT ANY ERRORS.`;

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
          sandboxId: (explicitSandboxData || sandboxData)?.sandboxId,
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
              generatedCode = data.generatedCode || generatedCode;
              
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
    const effectiveSandboxData = explicitSandboxData || sandboxData;
    console.log('[generateProjectFromDescription] About to apply code:');
    console.log('[generateProjectFromDescription] - effectiveSandboxData:', !!effectiveSandboxData);
    console.log('[generateProjectFromDescription] - sandboxId:', effectiveSandboxData?.sandboxId);
    console.log('[generateProjectFromDescription] - generatedCode length:', generatedCode?.length);
    console.log('[generateProjectFromDescription] - generatedCode preview:', generatedCode?.substring(0, 200));
    
    if (effectiveSandboxData && generatedCode) {
      console.log('[generateProjectFromDescription] Calling applyGeneratedCode...');
      await applyGeneratedCode(generatedCode, false, effectiveSandboxData);
      console.log('[generateProjectFromDescription] applyGeneratedCode completed');
    } else {
      console.error('[generateProjectFromDescription] Missing requirements for code application:', {
        hasEffectiveSandboxData: !!effectiveSandboxData,
        hasGeneratedCode: !!generatedCode,
        sandboxId: effectiveSandboxData?.sandboxId
      });
    }

    // Update conversation context with generated code
    setConversationContext(prev => ({
      ...prev,
      lastGeneratedCode: generatedCode
    }));
  };

  // Helper function to wait for sandbox to be ready
  const waitForSandboxReady = async (sandboxUrl: string) => {
    console.log('[waitForSandboxReady] Checking sandbox:', sandboxUrl);
    const maxAttempts = 30; // 30 attempts = 30 seconds max wait
    let attempts = 0;
    
    while (attempts < maxAttempts) {
      try {
        console.log(`[waitForSandboxReady] Attempt ${attempts + 1}/${maxAttempts}`);
        
        // Try to fetch the sandbox URL
        const response = await fetch(sandboxUrl);
        if (response.ok) {
          console.log('[waitForSandboxReady] Sandbox is ready!');
          
          // Now set the iframe URL
          if (iframeRef.current) {
            console.log('[waitForSandboxReady] Setting iframe URL');
            iframeRef.current.src = sandboxUrl;
          }
          
          updateStatus('Sandbox ready', true);
          addChatMessage('沙盒已恢复并准备就绪！', 'system');
          return;
        }
      } catch (error) {
        console.log(`[waitForSandboxReady] Attempt ${attempts + 1} failed:`, error.message);
      }
      
      attempts++;
      // Wait 1 second before next attempt
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    
    // If we get here, sandbox didn't become ready
    console.error('[waitForSandboxReady] Sandbox failed to become ready after', maxAttempts, 'attempts');
    addChatMessage('沙盒恢复失败，请尝试刷新页面或创建新的项目。', 'error');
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
        
        // Return the sandbox data for immediate use
        console.log('[createSandbox] Returning sandbox data for immediate use');
        return data;
      } else {
        throw new Error(data.error || 'Unknown error');
      }
    } catch (error: any) {
      console.error('[createSandbox] Error:', error);
      updateStatus('Error', false);
      log(`Failed to create sandbox: ${error.message}`, 'error');
      addChatMessage(`Failed to create sandbox: ${error.message}`, 'system');
      throw error; // Re-throw to handle in calling function
    } finally {
      setLoading(false);
    }
  };

  const applyGeneratedCode = async (code: string, isEdit: boolean = false, explicitSandboxData?: any) => {
    console.log('[applyGeneratedCode] FUNCTION CALLED!');
    const effectiveSandboxData = explicitSandboxData || sandboxData;
    console.log('[applyGeneratedCode] Parameters:', {
      codeLength: code?.length,
      isEdit,
      sandboxId: effectiveSandboxData?.sandboxId,
      codePreview: code?.substring(0, 200)
    });
    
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
          sandboxId: effectiveSandboxData?.sandboxId // Pass the sandbox ID to ensure proper connection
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
            if (effectiveSandboxData?.sandboxId && results.filesCreated.length > 0) {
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

  // Handle continue conversation
  const handleContinueConversation = async (message: string) => {
    console.log('[handleContinueConversation] User message:', message);
    
    // Add user message to chat
    addChatMessage(message, 'user');
    
    // Show loading
    setLoading(true);
    addChatMessage('正在处理您的请求...', 'system');
    
    try {
      // Create enhanced prompt for continuation
      const continuationPrompt = `The user has an existing React project and wants to make changes. Here's the context:

CURRENT PROJECT: ${conversationContext.currentProject}

USER REQUEST: ${message}

EXISTING CONVERSATION CONTEXT: The user already has a React application, but there might be compilation errors or missing components.

INSTRUCTIONS:
1. If the user mentions "编译错误" or "修复错误", analyze what might be wrong and generate missing components
2. If the user asks for new features, add them to the existing structure
3. Always create complete, working components
4. Maintain the same Tailwind CSS styling approach
5. CRITICAL: Create ALL component files that you reference in imports
6. VALIDATION: Every import must have a corresponding component file

Generate the necessary code changes or additions to address the user's request. Make sure all components compile without errors.`;

      // Generate response using existing function
      await generateProjectFromDescription(continuationPrompt, sandboxData);
      
      addChatMessage('已完成您的请求！请检查预览区域的更新。', 'ai');
      
    } catch (error: any) {
      console.error('[handleContinueConversation] Error:', error);
      addChatMessage(`处理请求时出错: ${error.message}`, 'error');
    } finally {
      setLoading(false);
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
            
            {/* Continue conversation input */}
            {!showHomeScreen && sandboxData && (
              <div className="p-4 border-t border-border">
                <div className="flex space-x-2">
                  <input
                    type="text"
                    placeholder="继续对话... 比如：修复编译错误，添加更多组件"
                    className="flex-1 px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        const input = e.target as HTMLInputElement;
                        const message = input.value.trim();
                        if (message) {
                          handleContinueConversation(message);
                          input.value = '';
                        }
                      }
                    }}
                  />
                  <button
                    onClick={() => {
                      const input = document.querySelector('input[placeholder*="继续对话"]') as HTMLInputElement;
                      const message = input?.value.trim();
                      if (message) {
                        handleContinueConversation(message);
                        input.value = '';
                      }
                    }}
                    className="px-4 py-2 text-sm bg-blue-600 text-white rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    发送
                  </button>
                </div>
              </div>
            )}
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
                  onLoad={(e) => {
                    const iframe = e.target as HTMLIFrameElement;
                    try {
                      // Check if the iframe content has Vite error overlay
                      const iframeDoc = iframe.contentDocument;
                      if (iframeDoc) {
                        const errorOverlay = iframeDoc.querySelector('#vite-error-overlay');
                        if (errorOverlay) {
                          console.log('[iframe] Detected Vite compilation error');
                          addChatMessage(
                            '⚠️ 检测到编译错误！这通常是因为代码生成不完整。您可以在下方输入框中说"修复编译错误"来让AI补充缺失的组件。',
                            'error'
                          );
                        }
                      }
                    } catch (error) {
                      // Cross-origin restrictions, ignore
                    }
                  }}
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