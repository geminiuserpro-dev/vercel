export interface ApiConfig {
  baseUrl: string;
  apiKey: string;
  orgId?: string;
}

export type SandboxState = 'running' | 'stopped' | 'starting' | 'stopping' | 'error' | 'deleted' | 'unknown' | 'creating';

export interface Sandbox {
  id: string;
  name: string;
  state: {
    name: string; // The API often returns state as an object or string, we'll handle both in UI
    [key: string]: any;
  } | string;
  image?: string;
  createdAt?: string;
  labels?: Record<string, string>;
  // Catch-all for other API fields
  [key: string]: any;
}

export interface CreateSandboxParams {
  name: string;
  gitUrl: string;
  language?: string;
}

export interface ApiError {
  message: string;
  status?: number;
}

export interface FileNode {
  name: string;
  path: string;
  type: 'file' | 'folder';
  children?: FileNode[];
}

// --- Agent & Extended API Types ---

export interface ChatMessage {
  id: string;
  role: 'user' | 'model' | 'system';
  content: string;
  timestamp: number;
  toolCalls?: { name: string; args: any }[];
  toolResults?: { name: string; result: any }[];
  isError?: boolean;
}

export interface FileInfo {
  name: string;
  path: string;
  isDir: boolean;
  size: number;
  modTime: string;
}

export interface GitStatus {
  currentBranch: string;
  isClean: boolean;
  files: Array<{
    path: string;
    status: 'modified' | 'added' | 'deleted' | 'untracked' | 'renamed' | 'copied' | 'updated' | 'unknown';
    staged: boolean;
  }>;
}

export interface GitBranch {
  name: string;
  current: boolean;
}
