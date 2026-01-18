import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { ApiService } from './services/api';
import { agentService } from './services/agent';
import { aiService } from './services/ai';
import { Sandbox, ChatMessage } from './types';
import Editor from '@monaco-editor/react';
import { buildFileTree, getLanguageFromPath } from './utils';
import SandboxStateBadge from './components/SandboxStateBadge';
import FileTreeItem from './components/FileTreeItem';
import {
  RefreshIcon,
  SettingsIcon,
  PlusIcon,
  GlobeIcon,
  PlayIcon,
  SparklesIcon,
  SaveIcon,
  CheckIcon,
  UploadIcon,
  MicIcon,
  ClockIcon,
  BoxIcon,
  InfoIcon,
  Spinner,
  TerminalIcon,
  CopyIcon,
  XIcon,
  ChevronRight,
  FolderIconReal,
  DocumentScannerIcon,
  SearchIcon,
  getFileIcon,
  SunIcon,
  MoonIcon
} from './components/Icons';

const apiService = new ApiService();

export default function App() {
  const [sandboxes, setSandboxes] = useState<Sandbox[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showConfig, setShowConfig] = useState(false);
  
  // Theme State
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('daytona-theme');
      if (saved === 'light' || saved === 'dark') return saved;
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'dark';
  });

  useEffect(() => {
    const root = window.document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      document.body.style.backgroundColor = '#0f172a'; // slate-900
      document.body.style.color = '#e2e8f0'; // slate-200
    } else {
      root.classList.remove('dark');
      document.body.style.backgroundColor = '#f8fafc'; // slate-50
      document.body.style.color = '#0f172a'; // slate-900
    }
    localStorage.setItem('daytona-theme', theme);
  }, [theme]);

  const toggleTheme = () => setTheme(prev => prev === 'dark' ? 'light' : 'dark');

  // Config State
  const [config, setConfig] = useState(apiService.getConfig());
  
  // Create Modal State
  const [showCreate, setShowCreate] = useState(false);
  const [newSbxName, setNewSbxName] = useState('');
  const [newSbxRepo, setNewSbxRepo] = useState('');
  const [creating, setCreating] = useState(false);

  // Env Vars Modal State
  const [showEnvModal, setShowEnvModal] = useState(false);
  const [envVars, setEnvVars] = useState<{key: string, value: string}[]>([]);
  const [editingSbxId, setEditingSbxId] = useState<string|null>(null);

  // Details Modal State
  const [detailsSbxId, setDetailsSbxId] = useState<string | null>(null);

  // SSH Modal State
  const [sshModalData, setSshModalData] = useState<{id: string, command: string} | null>(null);

  // Action Loading State
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Web Tester State
  const [activeTesterSbx, setActiveTesterSbx] = useState<string | null>(null);
  
  // File System State
  const [files, setFiles] = useState<string[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [currentFilePath, setCurrentFilePath] = useState<string>('index.html');
  const [editorContent, setEditorContent] = useState('');
  
  // Search State
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMode, setSearchMode] = useState<'name' | 'content'>('name');
  const [searchResults, setSearchResults] = useState<string[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Auto Save State
  const [saveStatus, setSaveStatus] = useState<'saved' | 'unsaved' | 'saving' | 'error'>('saved');
  const lastSavedContentRef = useRef<string>('');
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Audio Recording State
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // Chat / Agent State
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [isAgentProcessing, setIsAgentProcessing] = useState(false);
  const [agentInput, setAgentInput] = useState('');
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const imageAnalysisInputRef = useRef<HTMLInputElement>(null);

  // Auto-Stop State
  const [autoStopPrefs, setAutoStopPrefs] = useState<Record<string, number>>({});
  // Use ref for last activity to avoid re-rendering entire app on every keystroke
  const lastActivitiesRef = useRef<Record<string, number>>({});

  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());

  const [deploying, setDeploying] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [iframeContent, setIframeContent] = useState<string | null>(null);
  const [logs, setLogs] = useState<string[]>([]);
  
  // Terminal State
  const [activeBottomTab, setActiveBottomTab] = useState<'terminal' | 'logs'>('terminal');
  const [termOutput, setTermOutput] = useState<Array<{type: 'in'|'out', content: string}>>([]);
  const [termInput, setTermInput] = useState('');
  const [termSession, setTermSession] = useState<string|null>(null);
  const [termProcessing, setTermProcessing] = useState(false);
  const termEndRef = useRef<HTMLDivElement>(null);
  const termInputRef = useRef<HTMLInputElement>(null);
  
  // Context Menu State
  const [contextMenu, setContextMenu] = useState<{ x: number, y: number, path: string } | null>(null);

  // Derived Tree State
  const fileTree = useMemo(() => buildFileTree(files), [files]);

  // Derived Detail Sandbox
  const detailsSbx = useMemo(() => sandboxes.find(s => s.id === detailsSbxId), [sandboxes, detailsSbxId]);

  useEffect(() => {
    const handleClick = () => setContextMenu(null);
    document.addEventListener('click', handleClick);
    return () => document.removeEventListener('click', handleClick);
  }, []);

  const toggleFolder = (path: string) => {
    const newSet = new Set(expandedFolders);
    if (newSet.has(path)) {
      newSet.delete(path);
    } else {
      newSet.add(path);
    }
    setExpandedFolders(newSet);
  };

  const registerActivity = (id: string | null) => {
    if (!id) return;
    lastActivitiesRef.current[id] = Date.now();
  };

  const fetchSandboxes = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    if (!isSilent) setError(null); 
    
    try {
      const data = await apiService.listSandboxes();
      setSandboxes(data);
    } catch (err: any) {
      if (!isSilent) setError(err.message);
      console.error(err);
    } finally {
      if (!isSilent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSandboxes();
    const interval = setInterval(() => fetchSandboxes(true), 3000);
    return () => clearInterval(interval);
  }, [fetchSandboxes]);

  // Search Logic
  useEffect(() => {
    if (showSearch && searchInputRef.current) {
        searchInputRef.current.focus();
    }
  }, [showSearch]);

  useEffect(() => {
    if (!showSearch) return;
    const timer = setTimeout(async () => {
        if (!searchQuery.trim()) {
            setSearchResults([]);
            return;
        }

        if (searchMode === 'name') {
            const lower = searchQuery.toLowerCase();
            const results = files.filter(f => f.toLowerCase().includes(lower));
            setSearchResults(results);
        } else {
            if (!activeTesterSbx) return;
            setIsSearching(true);
            try {
                // grep -rIl "query" . | head -n 50 (case insensitive, list filenames only)
                const cmd = `grep -rIl "${searchQuery.replace(/"/g, '\\"')}" . | head -n 50`;
                const res = await apiService.executeCommand(activeTesterSbx, cmd);
                if (res.exitCode === 0 && res.result) {
                    setSearchResults(res.result.split('\n').filter(l => l.trim().length > 0));
                } else {
                    setSearchResults([]);
                }
            } catch (e) {
                console.error(e);
            } finally {
                setIsSearching(false);
            }
        }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery, searchMode, showSearch, files, activeTesterSbx]);

  // Auto-Stop Watchdog
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      sandboxes.forEach(sbx => {
        const duration = autoStopPrefs[sbx.id];
        if (duration && duration > 0) {
          const stateStr = (typeof sbx.state === 'string' ? sbx.state : sbx.state?.name || '').toLowerCase();
          if (stateStr === 'running' || stateStr === 'started') {
            const lastActive = lastActivitiesRef.current[sbx.id] || now;
            if (!lastActivitiesRef.current[sbx.id]) {
                lastActivitiesRef.current[sbx.id] = now;
            }
            if (now - lastActive > duration * 60 * 1000) {
              handleAction(sbx.id, 'stop');
              addLog(`Auto-stopping sandbox ${sbx.name} due to inactivity.`);
            }
          }
        }
      });
    }, 10000);
    return () => clearInterval(interval);
  }, [sandboxes, autoStopPrefs]);

  // Load files when tester opens
  useEffect(() => {
    if (activeTesterSbx) {
      registerActivity(activeTesterSbx);
      refreshFileList();
      setEditorContent('<!-- Select a file to view content -->');
      lastSavedContentRef.current = '<!-- Select a file to view content -->';
      setSaveStatus('saved');
      setCurrentFilePath('index.html');
      setPreviewUrl(null);
      setIframeContent(null);
      setLogs([]);
      setExpandedFolders(new Set());
      setChatMessages([{
        id: 'init',
        role: 'model',
        content: 'Hello! I am your Daytona Agent. I can help you manage files, run commands, and check git status. What would you like to do?',
        timestamp: Date.now()
      }]);
      
      // Init Terminal Session
      setTermOutput([{type: 'out', content: 'Initializing terminal session...'}]);
      setTermSession(null);
      apiService.createSession(activeTesterSbx)
        .then(res => {
            setTermSession(res.id);
            setTermOutput([{type: 'out', content: 'Connected to terminal. Type commands below.'}]);
        })
        .catch(err => {
            setTermOutput([{type: 'out', content: `Failed to connect: ${err.message}`}]);
        });
    } else {
        setTermSession(null);
        setTermOutput([]);
    }
  }, [activeTesterSbx]);

  // Auto-Scroll Chat
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatMessages]);

  // Auto-Scroll Terminal
  useEffect(() => {
    if (termEndRef.current) {
        termEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [termOutput]);

  // Auto-Save Effect
  useEffect(() => {
    if (!activeTesterSbx) return;
    if (editorContent === lastSavedContentRef.current) {
        if (saveStatus === 'unsaved') setSaveStatus('saved');
        return;
    }
    setSaveStatus('unsaved');
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
    }
    autoSaveTimerRef.current = setTimeout(() => {
      saveFile(currentFilePath, editorContent, true);
    }, 1000);
    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
  }, [editorContent, currentFilePath, activeTesterSbx]);

  const refreshFileList = async () => {
    if (!activeTesterSbx) return;
    setLoadingFiles(true);
    try {
      const fileList = await apiService.listFiles(activeTesterSbx);
      setFiles(fileList.sort());
      if (fileList.length < 20) {
        const folders = new Set<string>();
        fileList.forEach(f => {
           const parts = f.replace(/^\.\//, '').split('/');
           if (parts.length > 1) {
             let acc = '';
             for(let i=0; i<parts.length-1; i++) {
               acc = acc ? `${acc}/${parts[i]}` : parts[i];
               folders.add(acc);
             }
           }
        });
        setExpandedFolders(folders);
      }
      // If we haven't selected a file yet, or if current selection is invalid, select a default
      if (!files.includes(currentFilePath) && !files.includes(`./${currentFilePath}`)) {
         if (fileList.some(f => f.includes('index.html'))) {
            // handleFileSelect('index.html'); // Don't auto-select to avoid jumping
         }
      }
    } catch (err) {
      console.error("Failed to list files:", err);
      addLog("Error listing files.");
    } finally {
      setLoadingFiles(false);
    }
  };

  const handleFileSelect = async (path: string) => {
    if (!activeTesterSbx) return;
    registerActivity(activeTesterSbx);
    if (saveStatus === 'unsaved' && currentFilePath) {
      await saveFile(currentFilePath, editorContent, true);
    }
    const cleanPath = path.startsWith('./') ? path.slice(2) : path;
    setCurrentFilePath(cleanPath);
    try {
      const content = await apiService.readFile(activeTesterSbx, cleanPath);
      setEditorContent(content);
      lastSavedContentRef.current = content;
      setSaveStatus('saved');
    } catch (err) {
      console.error(`Failed to read ${cleanPath}:`, err);
      if (cleanPath === 'index.html' && files.length === 0) {
      } else {
        const errorContent = `// Error reading file: ${cleanPath}`;
        setEditorContent(errorContent);
        lastSavedContentRef.current = errorContent;
        setSaveStatus('saved');
      }
    }
  };

  const handleConfigSave = (e: React.FormEvent) => {
    e.preventDefault();
    apiService.updateConfig(config);
    setShowConfig(false);
    fetchSandboxes();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSbxRepo) return;
    setCreating(true);
    setError(null);
    try {
      const result = await apiService.createSandbox({
        name: newSbxName,
        gitUrl: newSbxRepo
      });
      setShowCreate(false);
      setNewSbxName('');
      setNewSbxRepo('');
      if (result && result.id) {
         setSandboxes(prev => [result, ...prev]);
      }
      setTimeout(() => fetchSandboxes(true), 500);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  };

  const handleAction = async (id: string, action: 'start' | 'stop' | 'delete') => {
    setActionLoading(id);
    setError(null);
    if (action === 'delete') {
      if (!confirm('Are you sure you want to delete this sandbox?')) {
        setActionLoading(null);
        return;
      }
      setSandboxes(prev => prev.filter(s => s.id !== id));
    } else if (action === 'start') {
      registerActivity(id);
      setSandboxes(prev => prev.map(s => s.id === id ? { ...s, state: 'starting' } : s));
    } else if (action === 'stop') {
      setSandboxes(prev => prev.map(s => s.id === id ? { ...s, state: 'stopping' } : s));
    }
    try {
      if (action === 'start') await apiService.startSandbox(id);
      if (action === 'stop') await apiService.stopSandbox(id);
      if (action === 'delete') await apiService.deleteSandbox(id);
      setTimeout(() => fetchSandboxes(true), 1000);
    } catch (err: any) {
      console.error(`${action} failed:`, err);
      setError(`Failed to ${action}: ${err.message}`);
      fetchSandboxes(true);
    } finally {
      setActionLoading(null);
    }
  };

  const handleEnvClick = async (id: string) => {
    setEditingSbxId(id);
    setEnvVars([]);
    setActionLoading(id);
    
    try {
        let content = await apiService.readFile(id, '.env');
        // Simple heuristic to ignore error outputs from mock/cat
        if (content.includes('No such file') || content.includes('cat:') || content.includes('Error reading file')) {
            content = '';
        }

        if (content) {
            const vars = content.split('\n')
                .map(l => l.trim())
                .filter(l => l && !l.startsWith('#') && l.includes('='))
                .map(l => {
                    const idx = l.indexOf('=');
                    return { key: l.substring(0, idx).trim(), value: l.substring(idx + 1).trim() };
                });
            setEnvVars(vars);
        }
        setShowEnvModal(true);
    } catch (e) {
        console.error("Error reading .env", e);
        setShowEnvModal(true);
    } finally {
        setActionLoading(null);
    }
  };

  const handleSaveEnv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSbxId) return;
    
    // Simple validation
    const validVars = envVars.filter(v => v.key.trim() !== '');
    const content = validVars.map(v => `${v.key.trim()}=${v.value.trim()}`).join('\n');
    
    setActionLoading(editingSbxId);
    try {
        const file = new File([content], '.env', { type: 'text/plain' });
        await apiService.uploadFile(editingSbxId, file, '/home/daytona/.env');
        setShowEnvModal(false);
        addLog(`Updated .env for sandbox ${editingSbxId}`);
    } catch (e: any) {
        alert('Failed to save .env: ' + e.message);
    } finally {
        setActionLoading(null);
    }
  };

  const handleSshAccess = async (id: string) => {
      setActionLoading(id);
      setError(null);
      try {
          const result = await apiService.getSshAccess(id);
          const command = typeof result === 'string' ? result : (result.command || JSON.stringify(result));
          setSshModalData({ id, command });
      } catch (err: any) {
          setError(`Failed to get SSH access: ${err.message}`);
      } finally {
          setActionLoading(null);
      }
  };

  const handleAutoStopToggle = (id: string) => {
    setAutoStopPrefs(prev => {
      const current = prev[id] || 0;
      const next = current === 0 ? 15 : current === 15 ? 30 : current === 30 ? 60 : 0;
      if (next > 0) registerActivity(id);
      return { ...prev, [id]: next };
    });
  };

  const addLog = (msg: string) => {
    setLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] ${msg}`]);
  };

  const saveFile = async (path: string, content: string, isAutoSave = false) => {
    if (!activeTesterSbx) return;
    registerActivity(activeTesterSbx);
    setSaveStatus('saving');
    try {
      const file = new File([content], path, { type: 'text/plain' });
      await apiService.uploadFile(activeTesterSbx, file, `/home/daytona/${path}`);
      const normalizedPath = `./${path}`;
      if (!files.includes(normalizedPath) && !files.includes(path)) {
         refreshFileList();
      }
      if (path === currentFilePath) {
         lastSavedContentRef.current = content;
         setSaveStatus('saved');
      }
    } catch (err: any) {
      addLog(`Save Error: ${err.message}`);
      setSaveStatus('error');
      if (!isAutoSave) {
        alert(`Failed to save: ${err.message}`);
      }
    }
  };

  const saveCurrentFile = () => saveFile(currentFilePath, editorContent, false);

  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };

  const processUpload = async (filesToUpload: File[]) => {
    if (!activeTesterSbx || filesToUpload.length === 0) return;
    registerActivity(activeTesterSbx);
    addLog(`Uploading ${filesToUpload.length} file(s)...`);
    try {
      for (const file of filesToUpload) {
        addLog(`Uploading ${file.name}...`);
        await apiService.uploadFile(activeTesterSbx, file, `/home/daytona/${file.name}`);
      }
      addLog('Upload complete.');
      await refreshFileList();
    } catch (err: any) {
      console.error(err);
      addLog(`Upload failed: ${err.message}`);
      alert(`Upload failed: ${err.message}`);
    }
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!event.target.files || event.target.files.length === 0) return;
    await processUpload(Array.from(event.target.files));
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation(); setIsDragging(true);
  };
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation(); if (!isDragging) setIsDragging(true);
  };
  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation(); setIsDragging(false);
  };
  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation(); setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await processUpload(Array.from(e.dataTransfer.files));
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];
      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };
      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.readAsDataURL(audioBlob);
        reader.onloadend = async () => {
          const base64String = (reader.result as string).split(',')[1];
          try {
            setAgentInput('Transcribing...');
            const text = await aiService.transcribeAudio(base64String, 'audio/webm'); 
            setAgentInput(text);
          } catch (e: any) {
            console.error(e);
            setAgentInput(`Error: ${e.message}`);
          }
        };
        stream.getTracks().forEach(track => track.stop());
      };
      mediaRecorder.start();
      setIsRecording(true);
    } catch (err) {
      console.error('Error accessing microphone:', err);
      alert('Could not access microphone.');
    }
  };
  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const handleDeployAndRun = async (arg?: boolean | React.MouseEvent) => {
    if (!activeTesterSbx) return;
    const skipSave = typeof arg === 'boolean' ? arg : false;
    registerActivity(activeTesterSbx);
    setDeploying(true);
    setPreviewUrl(null);
    setIframeContent(null);
    setLogs([]);
    setActiveBottomTab('logs'); // Switch to logs tab on run
    try {
      addLog('Setting sandbox public...');
      await apiService.setSandboxPublic(activeTesterSbx, true);
      if (!skipSave) {
        addLog(`Saving ${currentFilePath}...`);
        await saveFile(currentFilePath, editorContent, false);
      }
      addLog('Uploading server startup script...');
      const scriptContent = `#!/bin/sh\ncd /home/daytona || exit 1\npkill -f "http.server 3000" || true\nif command -v python3 >/dev/null 2>&1; then PY="python3"; elif command -v python >/dev/null 2>&1; then PY="python"; else echo "Python not found"; exit 1; fi\necho "Starting server with $PY..."\nnohup $PY -m http.server 3000 > server.log 2>&1 &\necho "Server process spawned"`;
      const scriptFile = new File([scriptContent], 'start_server.sh', { type: 'application/x-sh' });
      await apiService.uploadFile(activeTesterSbx, scriptFile, '/home/daytona/start_server.sh');
      addLog('Executing startup script...');
      await apiService.executeCommand(activeTesterSbx, 'sh /home/daytona/start_server.sh');
      await new Promise(r => setTimeout(r, 2000)); 
      const url = await apiService.getPreviewUrl(activeTesterSbx, 3000);
      setPreviewUrl(url);
      addLog(`Fetching content via curl from http://localhost:3000...`);
      const curlRes = await apiService.executeCommand(activeTesterSbx, 'curl -s http://localhost:3000');
      let content = curlRes.result;
      const baseUrl = url.endsWith('/') ? url : url + '/';
      const baseTag = `<base href="${baseUrl}" target="_blank" />`;
      if (content) {
         if (content.includes('<head>')) content = content.replace('<head>', `<head>${baseTag}`);
         else if (content.includes('<html>')) content = content.replace('<html>', `<html><head>${baseTag}</head>`);
         else content = `<head>${baseTag}</head>${content}`;
         setIframeContent(content);
      } else {
         setIframeContent(null);
      }
      addLog('Deployment successful.');
    } catch (err: any) {
      addLog(`ERROR: ${err.message}`);
    } finally {
      setDeploying(false);
    }
  };

  const handleAgentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agentInput.trim() || isAgentProcessing || !activeTesterSbx) return;
    
    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      content: agentInput,
      timestamp: Date.now()
    };
    
    setChatMessages(prev => [...prev, userMsg]);
    setAgentInput('');
    setIsAgentProcessing(true);
    registerActivity(activeTesterSbx);

    try {
      const response = await agentService.chat(
        userMsg.content,
        activeTesterSbx,
        chatMessages,
        (name, args) => {
           setChatMessages(prev => [...prev, {
             id: Date.now().toString(),
             role: 'system',
             content: `Executing ${name}...`,
             timestamp: Date.now(),
             toolCalls: [{name, args}]
           }]);
        },
        (name, result) => {
        }
      );

      const agentMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        content: response,
        timestamp: Date.now()
      };
      setChatMessages(prev => [...prev, agentMsg]);
      
      refreshFileList();
      
    } catch (err: any) {
      setChatMessages(prev => [...prev, {
        id: Date.now().toString(),
        role: 'system',
        content: `Error: ${err.message}`,
        timestamp: Date.now(),
        isError: true
      }]);
    } finally {
      setIsAgentProcessing(false);
    }
  };

  const handleImageAnalysisClick = () => {
    imageAnalysisInputRef.current?.click();
  };

  const handleImageAnalysisChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
     if (!event.target.files || event.target.files.length === 0) return;
     const file = event.target.files[0];
     event.target.value = ''; // Reset input
     
     if (!activeTesterSbx) return;

     const reader = new FileReader();
     reader.onloadend = async () => {
        const base64String = (reader.result as string).split(',')[1];
        const mimeType = file.type;
        
        const userMsgId = Date.now().toString();
        setChatMessages(prev => [...prev, {
            id: userMsgId,
            role: 'user',
            content: `[Analyzing image: ${file.name}]`,
            timestamp: Date.now()
        }]);
        
        setIsAgentProcessing(true);
        registerActivity(activeTesterSbx);
        
        try {
            const analysis = await aiService.analyzeImage(base64String, mimeType);
            
            setChatMessages(prev => [...prev, {
                id: (Date.now() + 1).toString(),
                role: 'model',
                content: analysis,
                timestamp: Date.now()
            }]);
        } catch (e: any) {
             setChatMessages(prev => [...prev, {
                id: (Date.now() + 1).toString(),
                role: 'system',
                content: `Error analyzing image: ${e.message}`,
                timestamp: Date.now(),
                isError: true
            }]);
        } finally {
            setIsAgentProcessing(false);
        }
     };
     reader.readAsDataURL(file);
  };

  const handleTermSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!termInput.trim() || !termSession || !activeTesterSbx || termProcessing) return;
    
    const cmd = termInput;
    setTermInput('');
    
    // Local clear command
    if (cmd.trim() === 'clear') {
        setTermOutput([]);
        return;
    }

    setTermOutput(prev => [...prev, {type: 'in', content: cmd}]);
    setTermProcessing(true);
    registerActivity(activeTesterSbx);

    try {
        const res = await apiService.executeInSession(activeTesterSbx, termSession, cmd);
        if (res.result) {
            setTermOutput(prev => [...prev, {type: 'out', content: res.result}]);
        }
    } catch(e: any) {
        setTermOutput(prev => [...prev, {type: 'out', content: `Error: ${e.message}`}]);
    } finally {
        setTermProcessing(false);
        // Keep focus
        setTimeout(() => termInputRef.current?.focus(), 10);
    }
  };

  const closeTester = () => {
    setActiveTesterSbx(null);
    setPreviewUrl(null);
    setIframeContent(null);
    setLogs([]);
    setAgentInput('');
  };

  const getLanguageFromPath = (path: string) => {
    const ext = path.split('.').pop()?.toLowerCase();
    switch (ext) {
        case 'html': return 'html';
        case 'css': return 'css';
        case 'js': case 'jsx': case 'mjs': return 'javascript';
        case 'ts': case 'tsx': return 'typescript';
        case 'json': return 'json';
        case 'md': return 'markdown';
        default: return 'plaintext';
    }
  };

  // Context Menu Handlers
  const handleContextMenu = (e: React.MouseEvent, path: string, type: 'file' | 'folder' | 'root') => {
    e.preventDefault();
    e.stopPropagation();
    let targetPath = path;
    // If user right-clicks a file, we want to create inside the parent folder
    if (type === 'file') {
        const parts = path.split('/');
        parts.pop();
        targetPath = parts.join('/');
    }
    // Adjust Y coordinate slightly so it doesn't appear under the mouse cursor which might cause immediate hover issues
    setContextMenu({ x: e.clientX, y: e.clientY, path: targetPath });
  };

  const handleCreateNew = async (type: 'file' | 'folder') => {
     if (!contextMenu || !activeTesterSbx) return;
     const name = prompt(`Enter ${type} name:`);
     if (!name) {
       setContextMenu(null);
       return;
     }

     const cleanBasePath = contextMenu.path.startsWith('./') ? contextMenu.path.slice(2) : contextMenu.path;
     const relativePath = cleanBasePath ? `${cleanBasePath}/${name}` : name;
     const absolutePath = `/home/daytona/${relativePath}`;

     try {
        if (type === 'file') {
             const file = new File([""], name, { type: 'text/plain' });
             await apiService.uploadFile(activeTesterSbx, file, absolutePath);
        } else {
             await apiService.createFolder(activeTesterSbx, absolutePath);
        }
        await refreshFileList();
        
        // Ensure parent folder is expanded so user sees the new item
        if (cleanBasePath) {
            setExpandedFolders(prev => {
                const newSet = new Set(prev);
                newSet.add(cleanBasePath);
                return newSet;
            });
        }
     } catch(e: any) {
        alert(e.message);
     }
     setContextMenu(null);
  };

  // --- Render ---

  if (activeTesterSbx) {
    // ----------------------
    // IDE / Tester View
    // ----------------------
    return (
      <div className="flex h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-200 overflow-hidden" 
           onDragEnter={handleDragEnter} onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDrop}>
        
        {/* Upload Overlay */}
        {isDragging && (
          <div className="fixed inset-0 bg-daytona-500/30 backdrop-blur-sm z-50 flex items-center justify-center pointer-events-none">
             <div className="bg-slate-50 dark:bg-slate-900 p-8 rounded-xl shadow-2xl border-2 border-daytona-500 text-center animate-bounce">
                <UploadIcon className="w-16 h-16 text-daytona-400 mx-auto mb-4" />
                <h3 className="text-2xl font-bold text-slate-900 dark:text-white">Drop files to upload</h3>
             </div>
          </div>
        )}

        {/* Sidebar */}
        <aside 
          className="w-72 bg-slate-100 dark:bg-slate-950 border-r border-slate-200 dark:border-slate-800 flex flex-col flex-shrink-0"
          onContextMenu={(e) => handleContextMenu(e, '', 'root')}
        >
           <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                <BoxIcon /> File Explorer
              </h2>
              <div className="flex gap-2">
                 <button onClick={handleUploadClick} title="Upload Files" className="p-1 hover:bg-slate-200 dark:hover:bg-slate-800 rounded text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors">
                    <UploadIcon className="w-4 h-4" />
                 </button>
                 <button onClick={() => setShowSearch(true)} title="Search Files" className="p-1 hover:bg-slate-200 dark:hover:bg-slate-800 rounded text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors">
                    <SearchIcon />
                 </button>
                 <button onClick={(e) => {
                    e.stopPropagation();
                    // Open context menu below button for root
                    setContextMenu({ x: e.clientX, y: e.clientY + 20, path: '' });
                 }} title="New File/Folder" className="p-1 hover:bg-slate-200 dark:hover:bg-slate-800 rounded text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors">
                    <PlusIcon />
                 </button>
                 <button onClick={() => refreshFileList()} title="Refresh" className={`p-1 hover:bg-slate-200 dark:hover:bg-slate-800 rounded text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors ${loadingFiles ? 'animate-spin' : ''}`}>
                    <RefreshIcon />
                 </button>
                 <button onClick={closeTester} title="Exit" className="p-1 hover:bg-slate-200 dark:hover:bg-slate-800 rounded text-slate-500 dark:text-slate-400 hover:text-red-500 dark:hover:text-red-400 transition-colors">
                    <XIcon />
                 </button>
              </div>
              <input type="file" ref={fileInputRef} onChange={handleFileChange} className="hidden" multiple />
           </div>
           
           <div className="flex-1 overflow-y-auto p-2 custom-scrollbar relative" onClick={() => setContextMenu(null)}>
              {fileTree.map(node => (
                 <FileTreeItem 
                   key={node.path} 
                   node={node} 
                   depth={0} 
                   selectedPath={currentFilePath} 
                   onSelect={handleFileSelect} 
                   expandedFolders={expandedFolders}
                   toggleFolder={toggleFolder}
                   onContextMenu={handleContextMenu}
                 />
              ))}
              {files.length === 0 && !loadingFiles && (
                  <div className="text-center text-slate-500 dark:text-slate-600 mt-10 text-xs p-4 border border-dashed border-slate-300 dark:border-slate-800 rounded pointer-events-none">
                      <p>No files found.</p>
                      <p className="mt-2">Drag & Drop files here or use the upload button.</p>
                  </div>
              )}
           </div>

           {/* Agent Chat Section */}
           <div className="h-1/3 border-t border-slate-200 dark:border-slate-800 flex flex-col bg-slate-50 dark:bg-slate-925">
              <div className="p-2 border-b border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 text-xs font-bold text-daytona-600 dark:text-daytona-400 flex items-center gap-2">
                 <SparklesIcon /> AI Agent
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs custom-scrollbar" ref={chatScrollRef}>
                 {chatMessages.map(msg => (
                    <div key={msg.id} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                       <div className={`max-w-[90%] p-2 rounded-lg ${
                         msg.role === 'user' ? 'bg-daytona-600 text-white' : 
                         msg.role === 'system' ? 'bg-slate-200 dark:bg-slate-800 text-yellow-600 dark:text-yellow-400 font-mono text-[10px]' :
                         msg.isError ? 'bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-200' :
                         'bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-300'
                       }`}>
                          {msg.content}
                       </div>
                    </div>
                 ))}
                 {isAgentProcessing && <div className="text-daytona-500 text-xs animate-pulse">Thinking...</div>}
              </div>
              <form onSubmit={handleAgentSubmit} className="p-2 border-t border-slate-200 dark:border-slate-800 flex gap-2">
                 <input 
                   type="text" 
                   value={agentInput}
                   onChange={(e) => setAgentInput(e.target.value)}
                   placeholder="Ask agent to edit files..."
                   className="flex-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-xs focus:ring-1 focus:ring-daytona-500 outline-none text-slate-900 dark:text-slate-200"
                 />
                 <button type="button" onClick={isRecording ? stopRecording : startRecording} className={`p-1.5 rounded transition-colors ${isRecording ? 'bg-red-500 text-white animate-pulse' : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}`}>
                    <MicIcon className="w-3 h-3" />
                 </button>
                 
                 <input 
                   type="file" 
                   ref={imageAnalysisInputRef} 
                   onChange={handleImageAnalysisChange} 
                   className="hidden" 
                   accept="image/*" 
                 />
                 <button type="button" onClick={handleImageAnalysisClick} className="p-1.5 bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded transition-colors" title="Analyze Image">
                    <DocumentScannerIcon />
                 </button>

                 <button type="submit" disabled={isAgentProcessing} className="p-1.5 bg-daytona-600 text-white rounded hover:bg-daytona-500 transition-colors disabled:opacity-50">
                    <ChevronRight />
                 </button>
              </form>
           </div>
        </aside>

        {/* Search Modal */}
        {showSearch && (
          <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 bg-black/50 backdrop-blur-sm p-4" onClick={() => setShowSearch(false)}>
            <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl w-full max-w-2xl flex flex-col max-h-[80vh]" onClick={e => e.stopPropagation()}>
               <div className="p-4 border-b border-slate-200 dark:border-slate-700 flex items-center gap-3">
                  <SearchIcon />
                  <input 
                    ref={searchInputRef}
                    className="flex-1 bg-transparent border-none outline-none text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 text-lg"
                    placeholder="Search files..."
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    onKeyDown={e => { if(e.key === 'Escape') setShowSearch(false); }}
                  />
                  <div className="flex bg-slate-100 dark:bg-slate-900 rounded-lg p-1">
                      <button 
                        className={`px-3 py-1 text-xs rounded-md transition-colors ${searchMode === 'name' ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                        onClick={() => setSearchMode('name')}
                      >
                        Filename
                      </button>
                      <button 
                         className={`px-3 py-1 text-xs rounded-md transition-colors ${searchMode === 'content' ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                         onClick={() => setSearchMode('content')}
                      >
                        Content
                      </button>
                  </div>
               </div>
               <div className="flex-1 overflow-y-auto p-2 custom-scrollbar min-h-[100px]">
                  {isSearching ? (
                      <div className="flex items-center justify-center py-8 text-slate-500 gap-2">
                          <Spinner /> Searching...
                      </div>
                  ) : searchResults.length > 0 ? (
                      searchResults.map((path, i) => (
                          <button 
                            key={i}
                            className="w-full text-left px-4 py-3 hover:bg-slate-100 dark:hover:bg-slate-700/50 rounded-lg flex items-center gap-3 group transition-colors"
                            onClick={() => {
                                handleFileSelect(path);
                                setShowSearch(false);
                            }}
                          >
                             {getFileIcon(path.split('/').pop() || '')}
                             <span className="text-sm text-slate-600 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-white font-mono">{path}</span>
                          </button>
                      ))
                  ) : searchQuery ? (
                      <div className="text-center py-8 text-slate-500">No results found.</div>
                  ) : (
                      <div className="text-center py-8 text-slate-500 dark:text-slate-600 text-sm">Type to search...</div>
                  )}
               </div>
               <div className="p-2 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 rounded-b-xl text-[10px] text-slate-500 flex justify-between px-4">
                  <span>{searchMode === 'name' ? 'Searching filenames' : 'Searching file contents (grep)'}</span>
                  <span>ESC to close</span>
               </div>
            </div>
          </div>
        )}
        
        {/* Context Menu */}
        {contextMenu && (
          <div 
            className="fixed z-50 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl rounded-md py-1 min-w-[140px]"
            style={{ top: contextMenu.y, left: contextMenu.x }}
          >
            <button onClick={() => handleCreateNew('file')} className="w-full text-left px-4 py-2 text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white flex items-center gap-2">
                <span className="opacity-50 text-xs"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg></span>
                New File
            </button>
            <button onClick={() => handleCreateNew('folder')} className="w-full text-left px-4 py-2 text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white flex items-center gap-2">
                <span className="opacity-50 text-xs"><FolderIconReal open={false} /></span>
                New Folder
            </button>
          </div>
        )}

        {/* Main Editor Area */}
        <main className="flex-1 flex flex-col h-full relative">
           {/* Editor Toolbar */}
           <div className="h-10 border-b border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 flex items-center justify-between px-4">
              <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                 <span className="font-mono text-daytona-600 dark:text-daytona-300">{currentFilePath || 'No file selected'}</span>
                 {saveStatus === 'unsaved' && <span className="w-2 h-2 rounded-full bg-yellow-500" title="Unsaved changes"></span>}
                 {saveStatus === 'saving' && <span className="text-xs text-slate-500 animate-pulse">Saving...</span>}
                 {saveStatus === 'error' && <span className="text-xs text-red-500">Save Error</span>}
              </div>
              <div className="flex items-center gap-2">
                 <button onClick={saveCurrentFile} className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 rounded text-xs text-slate-700 dark:text-white transition-colors">
                    <SaveIcon /> Save
                 </button>
                 <button onClick={() => handleDeployAndRun(false)} disabled={deploying} className="flex items-center gap-1.5 px-3 py-1.5 bg-green-600 hover:bg-green-500 rounded text-xs text-white transition-colors disabled:opacity-50">
                    {deploying ? <Spinner /> : <PlayIcon />} Run
                 </button>
              </div>
           </div>

           {/* Panels: Editor & Preview */}
           <div className="flex-1 flex overflow-hidden">
              {/* Monaco Editor */}
              <div className={`flex-1 relative border-r border-slate-200 dark:border-slate-800 ${iframeContent ? 'w-1/2' : 'w-full'}`}>
                 <Editor
                   height="100%"
                   theme={theme === 'dark' ? "vs-dark" : "light"}
                   path={currentFilePath}
                   defaultLanguage="html"
                   language={getLanguageFromPath(currentFilePath)}
                   value={editorContent}
                   onChange={(val) => setEditorContent(val || '')}
                   options={{
                      minimap: { enabled: false },
                      fontSize: 13,
                      fontFamily: '"JetBrains Mono", "Fira Code", monospace',
                      padding: { top: 16 },
                      scrollBeyondLastLine: false,
                   }}
                 />
              </div>

              {/* Preview / Terminal / Logs Panel */}
              {iframeContent || activeBottomTab || logs.length > 0 ? (
                 <div className="w-1/2 flex flex-col bg-white dark:bg-black border-l border-slate-200 dark:border-slate-800">
                    {/* Preview (if content exists) */}
                    {iframeContent ? (
                       <div className="flex-[2] bg-white relative border-b border-slate-200 dark:border-slate-800">
                          <iframe 
                            title="preview"
                            srcDoc={iframeContent}
                            className="w-full h-full border-none"
                            sandbox="allow-scripts allow-modals allow-forms allow-same-origin"
                          />
                          <div className="absolute top-0 right-0 p-2">
                             <a href={previewUrl || '#'} target="_blank" rel="noreferrer" className="bg-black/50 hover:bg-black/70 text-white px-2 py-1 rounded text-xs backdrop-blur-sm flex items-center gap-1">
                                Open <GlobeIcon />
                             </a>
                          </div>
                       </div>
                    ) : (
                        <div className="flex-[2] flex items-center justify-center text-slate-500 dark:text-slate-600 border-b border-slate-200 dark:border-slate-800">
                           <p>Run the project to see preview</p>
                        </div>
                    )}
                    
                    {/* Bottom Panel (Tabs) */}
                    <div className="h-64 flex flex-col bg-slate-100 dark:bg-slate-950">
                        {/* Tab Headers */}
                        <div className="flex items-center border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
                           <button 
                             onClick={() => setActiveBottomTab('terminal')} 
                             className={`px-4 py-2 text-xs font-bold border-r border-slate-200 dark:border-slate-800 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors ${activeBottomTab === 'terminal' ? 'bg-slate-100 dark:bg-slate-950 text-daytona-600 dark:text-daytona-400 border-t-2 border-t-daytona-400' : 'text-slate-500 dark:text-slate-400'}`}
                           >
                             <span className="flex items-center gap-1.5"><TerminalIcon /> Terminal</span>
                           </button>
                           <button 
                             onClick={() => setActiveBottomTab('logs')} 
                             className={`px-4 py-2 text-xs font-bold border-r border-slate-200 dark:border-slate-800 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors ${activeBottomTab === 'logs' ? 'bg-slate-100 dark:bg-slate-950 text-daytona-600 dark:text-daytona-400 border-t-2 border-t-daytona-400' : 'text-slate-500 dark:text-slate-400'}`}
                           >
                             System Logs {logs.length > 0 && `(${logs.length})`}
                           </button>
                           <div className="flex-1"></div>
                           {activeBottomTab === 'logs' && (
                             <button onClick={() => setLogs([])} className="px-3 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white">Clear</button>
                           )}
                           {activeBottomTab === 'terminal' && (
                             <button onClick={() => setTermOutput([])} className="px-3 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white">Clear</button>
                           )}
                        </div>

                        {/* Tab Content */}
                        <div className="flex-1 overflow-y-auto p-2 font-mono text-xs custom-scrollbar">
                           {activeBottomTab === 'terminal' && (
                             <div className="flex flex-col min-h-full">
                                {termOutput.map((item, i) => (
                                   <div key={i} className={`whitespace-pre-wrap mb-1 ${item.type === 'in' ? 'text-daytona-600 dark:text-daytona-300 font-bold' : 'text-slate-700 dark:text-slate-300'}`}>
                                      {item.type === 'in' ? '$ ' : ''}{item.content}
                                   </div>
                                ))}
                                <div ref={termEndRef} />
                                <form onSubmit={handleTermSubmit} className="flex items-center gap-2 mt-auto pt-2 border-t border-slate-200 dark:border-slate-800/50">
                                   <span className="text-green-600 dark:text-green-500 font-bold">$</span>
                                   <input 
                                     ref={termInputRef}
                                     type="text" 
                                     value={termInput}
                                     onChange={(e) => setTermInput(e.target.value)}
                                     className="flex-1 bg-transparent border-none outline-none text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-600"
                                     placeholder={termProcessing ? "Running..." : "Enter command..."}
                                     disabled={!termSession || termProcessing}
                                     autoFocus
                                   />
                                </form>
                             </div>
                           )}

                           {activeBottomTab === 'logs' && (
                             <div>
                                {logs.length === 0 && <div className="text-slate-500 dark:text-slate-700 italic">No logs yet...</div>}
                                {logs.map((log, i) => (
                                   <div key={i} className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap mb-1">{log}</div>
                                ))}
                             </div>
                           )}
                        </div>
                    </div>
                 </div>
              ) : null}
           </div>
        </main>
      </div>
    );
  }

  // ----------------------
  // Dashboard / List View (When no sandbox is active)
  // ----------------------
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-200 font-sans selection:bg-daytona-500/30 transition-colors duration-200">
        {/* Config Modal */}
        {showConfig && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
                <div className="bg-white dark:bg-slate-800 p-6 rounded-xl shadow-2xl w-full max-w-md border border-slate-200 dark:border-slate-700">
                    <h2 className="text-xl font-bold mb-4 text-slate-900 dark:text-white flex items-center gap-2">
                        <SettingsIcon /> Settings
                    </h2>
                    <form onSubmit={handleConfigSave}>
                        <div className="mb-4">
                            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">API Key</label>
                            <input 
                                type="password" 
                                value={config.apiKey} 
                                onChange={e => setConfig({...config, apiKey: e.target.value})}
                                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded px-3 py-2 text-sm focus:border-daytona-500 outline-none transition-colors text-slate-900 dark:text-white"
                            />
                        </div>
                        <div className="mb-6">
                            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Base URL</label>
                            <input 
                                type="text" 
                                value={config.baseUrl} 
                                onChange={e => setConfig({...config, baseUrl: e.target.value})}
                                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded px-3 py-2 text-sm focus:border-daytona-500 outline-none transition-colors text-slate-900 dark:text-white"
                            />
                        </div>
                        <div className="flex justify-end gap-3">
                            <button type="button" onClick={() => setShowConfig(false)} className="px-4 py-2 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white">Cancel</button>
                            <button type="submit" className="px-4 py-2 text-sm bg-daytona-600 hover:bg-daytona-500 text-white rounded font-medium">Save Changes</button>
                        </div>
                    </form>
                </div>
            </div>
        )}

        {/* Env Vars Modal */}
        {showEnvModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
                <div className="bg-white dark:bg-slate-800 p-6 rounded-xl shadow-2xl w-full max-w-lg border border-slate-200 dark:border-slate-700 flex flex-col max-h-[80vh]">
                    <h2 className="text-xl font-bold mb-4 text-slate-900 dark:text-white flex items-center gap-2">
                        <SettingsIcon /> Environment Variables
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                        Manage the <code>.env</code> file for sandbox <code>{editingSbxId}</code>.
                        These variables will be available to your application.
                    </p>
                    
                    <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar space-y-3 mb-4">
                        {envVars.length === 0 && (
                            <div className="text-center py-8 text-slate-500 dark:text-slate-600 border border-dashed border-slate-300 dark:border-slate-700 rounded">
                                No environment variables defined.
                            </div>
                        )}
                        {envVars.map((v, i) => (
                            <div key={i} className="flex gap-2 items-center">
                                <input 
                                    className="flex-1 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded px-2 py-1.5 text-sm font-mono text-daytona-600 dark:text-daytona-300 focus:border-daytona-500 outline-none"
                                    placeholder="KEY"
                                    value={v.key}
                                    onChange={e => {
                                        const newVars = [...envVars];
                                        newVars[i].key = e.target.value;
                                        setEnvVars(newVars);
                                    }}
                                />
                                <span className="text-slate-400 dark:text-slate-500">=</span>
                                <input 
                                    className="flex-1 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded px-2 py-1.5 text-sm font-mono text-slate-900 dark:text-white focus:border-daytona-500 outline-none"
                                    placeholder="VALUE"
                                    value={v.value}
                                    onChange={e => {
                                        const newVars = [...envVars];
                                        newVars[i].value = e.target.value;
                                        setEnvVars(newVars);
                                    }}
                                />
                                <button onClick={() => {
                                    setEnvVars(envVars.filter((_, idx) => idx !== i));
                                }} className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-red-500 dark:hover:text-red-400 transition-colors">
                                    <XIcon />
                                </button>
                            </div>
                        ))}
                    </div>
                    
                    <div className="flex justify-between items-center pt-4 border-t border-slate-200 dark:border-slate-700">
                        <button 
                            type="button"
                            onClick={() => setEnvVars([...envVars, {key: '', value: ''}])}
                            className="flex items-center gap-1.5 text-sm text-daytona-600 dark:text-daytona-400 hover:text-daytona-500 dark:hover:text-daytona-300 font-medium"
                        >
                            <PlusIcon /> Add Variable
                        </button>
                        <div className="flex gap-3">
                            <button type="button" onClick={() => setShowEnvModal(false)} className="px-4 py-2 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white">Cancel</button>
                            <button type="button" onClick={handleSaveEnv} className="px-4 py-2 text-sm bg-daytona-600 hover:bg-daytona-500 text-white rounded font-medium">Save .env</button>
                        </div>
                    </div>
                </div>
            </div>
        )}

        {/* Create Sandbox Modal */}
        {showCreate && (
             <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
                <div className="bg-white dark:bg-slate-800 p-6 rounded-xl shadow-2xl w-full max-w-md border border-slate-200 dark:border-slate-700">
                    <h2 className="text-xl font-bold mb-4 text-slate-900 dark:text-white flex items-center gap-2">
                        <PlusIcon /> Create Sandbox
                    </h2>
                    <form onSubmit={handleCreate}>
                        <div className="mb-4">
                            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Name</label>
                            <input 
                                type="text" 
                                value={newSbxName} 
                                onChange={e => setNewSbxName(e.target.value)}
                                placeholder="my-awesome-project"
                                required
                                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded px-3 py-2 text-sm focus:border-daytona-500 outline-none transition-colors text-slate-900 dark:text-white"
                            />
                        </div>
                        <div className="mb-6">
                            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Git Repository URL</label>
                            <input 
                                type="url" 
                                value={newSbxRepo} 
                                onChange={e => setNewSbxRepo(e.target.value)}
                                placeholder="https://github.com/username/repo"
                                required
                                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded px-3 py-2 text-sm focus:border-daytona-500 outline-none transition-colors text-slate-900 dark:text-white"
                            />
                        </div>
                        {error && <div className="mb-4 text-red-500 dark:text-red-400 text-sm bg-red-100 dark:bg-red-900/20 p-2 rounded border border-red-200 dark:border-red-900/50">{error}</div>}
                        <div className="flex justify-end gap-3">
                            <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white">Cancel</button>
                            <button type="submit" disabled={creating} className="px-4 py-2 text-sm bg-daytona-600 hover:bg-daytona-500 text-white rounded font-medium flex items-center gap-2">
                                {creating ? <Spinner /> : null} {creating ? 'Creating...' : 'Create'}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        )}

        {/* SSH Modal */}
        {sshModalData && (
             <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
                <div className="bg-white dark:bg-slate-800 p-6 rounded-xl shadow-2xl w-full max-w-lg border border-slate-200 dark:border-slate-700">
                    <h2 className="text-xl font-bold mb-4 text-slate-900 dark:text-white flex items-center gap-2">
                        <TerminalIcon /> SSH Access
                    </h2>
                    <div className="bg-slate-950 dark:bg-black p-4 rounded-lg font-mono text-sm text-green-500 dark:text-green-400 break-all border border-slate-300 dark:border-slate-700 relative group">
                        {sshModalData.command}
                        <button 
                            onClick={() => navigator.clipboard.writeText(sshModalData.command)}
                            className="absolute top-2 right-2 p-1 bg-slate-800 text-slate-400 rounded opacity-0 group-hover:opacity-100 transition-opacity hover:text-white"
                            title="Copy to clipboard"
                        >
                            <CopyIcon />
                        </button>
                    </div>
                    <div className="mt-6 flex justify-end">
                        <button onClick={() => setSshModalData(null)} className="px-4 py-2 text-sm bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-900 dark:text-white rounded font-medium">Close</button>
                    </div>
                </div>
            </div>
        )}

        {/* Header */}
        <header className="border-b border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-950/50 backdrop-blur sticky top-0 z-30 transition-colors">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
                <div className="flex items-center gap-3">
                   {/* Logo / Title */}
                   <div className="w-8 h-8 bg-daytona-600 rounded-lg flex items-center justify-center text-white font-bold">D</div>
                   <h1 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">Daytona Manager</h1>
                </div>
                <div className="flex items-center gap-3">
                    <button onClick={toggleTheme} className="p-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors" title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}>
                        {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
                    </button>
                    <button onClick={() => setShowConfig(true)} className="p-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors">
                        <SettingsIcon />
                    </button>
                    <button 
                        onClick={() => setShowCreate(true)}
                        className="flex items-center gap-2 bg-daytona-600 hover:bg-daytona-500 text-white px-4 py-2 rounded-lg text-sm font-medium transition-all shadow-lg shadow-daytona-900/20"
                    >
                        <PlusIcon /> New Sandbox
                    </button>
                </div>
            </div>
        </header>

        {/* Main Content */}
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
            {error && (
                <div className="mb-6 bg-red-100 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 text-red-700 dark:text-red-200 p-4 rounded-lg flex items-center gap-3">
                    <InfoIcon />
                    {error}
                </div>
            )}

            {loading && sandboxes.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-slate-500 dark:text-slate-500">
                    <Spinner />
                    <p className="mt-4 text-sm">Loading sandboxes...</p>
                </div>
            ) : sandboxes.length === 0 ? (
                <div className="text-center py-20 border-2 border-dashed border-slate-300 dark:border-slate-800 rounded-2xl bg-slate-50 dark:bg-slate-950/30">
                    <BoxIcon />
                    <h3 className="mt-4 text-lg font-medium text-slate-900 dark:text-white">No sandboxes found</h3>
                    <p className="mt-2 text-slate-500 dark:text-slate-400 max-w-sm mx-auto">Get started by creating your first development environment.</p>
                    <button 
                        onClick={() => setShowCreate(true)}
                        className="mt-6 inline-flex items-center gap-2 text-daytona-600 dark:text-daytona-400 hover:text-daytona-500 dark:hover:text-daytona-300 font-medium"
                    >
                        Create Sandbox <ChevronRight />
                    </button>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {sandboxes.map(sbx => (
                        <div key={sbx.id} className="group bg-white dark:bg-slate-800/50 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/50 hover:border-daytona-500/30 rounded-xl p-5 transition-all duration-200 flex flex-col shadow-sm hover:shadow-md dark:shadow-xl dark:shadow-black/10">
                            <div className="flex items-start justify-between mb-4">
                                <div>
                                    <h3 className="font-bold text-slate-900 dark:text-white text-lg truncate pr-2" title={sbx.name}>{sbx.name}</h3>
                                    <p className="text-xs text-slate-500 dark:text-slate-500 font-mono mt-1 flex items-center gap-1">
                                        {sbx.id}
                                        <button onClick={() => navigator.clipboard.writeText(sbx.id)} className="hover:text-daytona-600 dark:hover:text-daytona-400"><CopyIcon /></button>
                                    </p>
                                </div>
                                <SandboxStateBadge state={sbx.state} />
                            </div>
                            
                            <div className="flex-1">
                                <div className="text-xs text-slate-500 dark:text-slate-400 mb-4 font-mono truncate" title={sbx.image}>
                                    {sbx.image || 'No image specified'}
                                </div>
                                
                                <div className="grid grid-cols-2 gap-2 text-xs text-slate-500 dark:text-slate-500 mb-4">
                                    <div className="flex items-center gap-1.5">
                                        <ClockIcon />
                                        <span>{sbx.createdAt ? new Date(sbx.createdAt).toLocaleDateString() : 'Unknown'}</span>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <span className={`w-2 h-2 rounded-full ${autoStopPrefs[sbx.id] ? 'bg-green-500' : 'bg-slate-400 dark:bg-slate-600'}`}></span>
                                        <button onClick={() => handleAutoStopToggle(sbx.id)} className="hover:text-slate-700 dark:hover:text-slate-300">
                                            Auto-stop: {autoStopPrefs[sbx.id] ? `${autoStopPrefs[sbx.id]}m` : 'Off'}
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <div className="border-t border-slate-100 dark:border-slate-700/50 pt-4 flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <button 
                                        onClick={() => setActiveTesterSbx(sbx.id)}
                                        className="bg-daytona-600 hover:bg-daytona-500 text-white px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5"
                                    >
                                        <TerminalIcon /> Open IDE
                                    </button>
                                    {/* Start/Stop Actions */}
                                    {(sbx.state === 'running' || sbx.state === 'started') ? (
                                        <button 
                                            onClick={() => handleAction(sbx.id, 'stop')}
                                            disabled={actionLoading === sbx.id}
                                            className="bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
                                        >
                                            Stop
                                        </button>
                                    ) : (
                                        <button 
                                            onClick={() => handleAction(sbx.id, 'start')}
                                            disabled={actionLoading === sbx.id}
                                            className="bg-green-100 dark:bg-green-600/20 hover:bg-green-200 dark:hover:bg-green-600/30 text-green-700 dark:text-green-400 border border-green-200 dark:border-green-600/30 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
                                        >
                                            Start
                                        </button>
                                    )}
                                </div>
                                
                                <div className="flex items-center gap-1">
                                    {/* New Env Button */}
                                    <button onClick={() => handleEnvClick(sbx.id)} title="Environment Variables" className="p-2 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg text-slate-400 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors">
                                        <SettingsIcon />
                                    </button>

                                    <button onClick={() => handleSshAccess(sbx.id)} title="SSH Access" className="p-2 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg text-slate-400 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors">
                                        <TerminalIcon />
                                    </button>
                                    <button onClick={() => handleAction(sbx.id, 'delete')} title="Delete Sandbox" className="p-2 hover:bg-red-100 dark:hover:bg-red-500/20 rounded-lg text-slate-400 dark:text-slate-400 hover:text-red-500 dark:hover:text-red-400 transition-colors">
                                        <XIcon />
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </main>
    </div>
  );
}