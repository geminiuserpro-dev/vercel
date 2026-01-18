import { ApiConfig, Sandbox, CreateSandboxParams, FileInfo, GitStatus, GitBranch } from '../types';

const DEFAULT_API_KEY = 'dtn_fa2c31f5f52f544da6ea61a1503b5bc9dd441703b0db44c3b1b695d009a8936f';
const DEFAULT_BASE_URL = 'https://app.daytona.io/api';

export class ApiService {
  private config: ApiConfig;

  constructor(config?: Partial<ApiConfig>) {
    this.config = {
      baseUrl: config?.baseUrl || DEFAULT_BASE_URL,
      apiKey: config?.apiKey || DEFAULT_API_KEY,
      orgId: config?.orgId,
    };
  }

  public updateConfig(newConfig: Partial<ApiConfig>) {
    this.config = { ...this.config, ...newConfig };
  }

  public getConfig() {
    return this.config;
  }

  private getHeaders(body: any): HeadersInit {
    const headers: HeadersInit = {
      'Authorization': `Bearer ${this.config.apiKey}`,
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Pragma': 'no-cache',
      'Expires': '0',
    };
    if (this.config.orgId) {
      headers['X-Daytona-Organization-ID'] = this.config.orgId;
    }
    
    // Only set Content-Type to JSON if it's not FormData (browser sets boundary for FormData automatically)
    if (body && !(body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
    }
    
    return headers;
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const path = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    const url = `${this.config.baseUrl}${path}`;
    
    console.log(`[API] ${options.method || 'GET'} ${url}`);

    let response: Response;
    try {
        response = await fetch(url, {
            ...options,
            headers: {
                ...this.getHeaders(options.body),
                ...options.headers,
            },
        });
    } catch (error: any) {
        console.error('[API Network Error]', error);
        throw new Error(error.message === 'Failed to fetch' 
            ? 'Network error: Could not connect to API. Check your connection.' 
            : error.message);
    }

    // Read text once to avoid "Body is unusable" if we try json() then text()
    const text = await response.text();

    if (!response.ok) {
      let errorMessage = `API Error ${response.status}: ${response.statusText}`;
      if (text && text.trim().length > 0) {
        try {
          const errorJson = JSON.parse(text);
          if (errorJson.message) errorMessage = errorJson.message;
        } catch (e) {
          errorMessage = text;
        }
      }
      console.error(`[API Error]`, errorMessage);
      throw new Error(errorMessage);
    }

    if (response.status === 204 || !text) {
      return {} as T;
    }

    // Try to parse JSON if content-type says so, or just try generally
    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      try {
        return JSON.parse(text) as T;
      } catch (e) {
        console.warn('Failed to parse JSON response despite content-type, returning text', e);
        return text as unknown as T;
      }
    }
    
    // Fallback try parse, else return text
    try {
        const json = JSON.parse(text);
        if (typeof json === 'object' && json !== null) {
            return json as T;
        }
        return text as unknown as T;
    } catch {
        return text as unknown as T;
    }
  }

  async listSandboxes(): Promise<Sandbox[]> {
    const res = await this.request<Sandbox[] | any>('/sandbox');
    return Array.isArray(res) ? res : [];
  }

  async getSandbox(id: string): Promise<Sandbox> {
    return this.request<Sandbox>(`/sandbox/${id}`);
  }

  async createSandbox(params: CreateSandboxParams): Promise<Sandbox> {
    return this.request<Sandbox>('/sandbox', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  }

  async deleteSandbox(id: string): Promise<void> {
    return this.request<void>(`/sandbox/${id}`, {
      method: 'DELETE',
    });
  }

  async startSandbox(id: string): Promise<void> {
    return this.request<void>(`/sandbox/${id}/start`, {
      method: 'POST',
      body: JSON.stringify({})
    });
  }

  async stopSandbox(id: string): Promise<void> {
    return this.request<void>(`/sandbox/${id}/stop`, {
      method: 'POST',
      body: JSON.stringify({})
    });
  }

  async getSshAccess(id: string): Promise<any> {
    return this.request<any>(`/sandbox/${id}/ssh-access`, {
      method: 'POST',
      body: JSON.stringify({})
    });
  }

  // --- Extended File Operations ---

  async listFilesApi(sandboxId: string, path: string): Promise<FileInfo[]> {
    const query = new URLSearchParams({ path }).toString();
    const res = await this.request<FileInfo[] | any>(`/toolbox/${sandboxId}/toolbox/files?${query}`);
    return Array.isArray(res) ? res : [];
  }

  async uploadFile(sandboxId: string, file: File, path: string): Promise<void> {
    const formData = new FormData();
    formData.append('file', file);
    const queryPath = encodeURIComponent(path);
    return this.request<void>(`/toolbox/${sandboxId}/toolbox/files/upload?path=${queryPath}`, {
      method: 'POST',
      body: formData,
    });
  }

  async createFolder(sandboxId: string, path: string): Promise<void> {
    const response = await this.executeCommand(sandboxId, `mkdir -p "${path}"`);
    if ((response.exitCode ?? response.code) !== 0) {
        throw new Error(`Failed to create folder: ${response.result}`);
    }
  }

  async readFile(sandboxId: string, path: string): Promise<string> {
    const query = new URLSearchParams({ path }).toString();
    try {
        const response = await fetch(`${this.config.baseUrl}/toolbox/${sandboxId}/toolbox/files/download?${query}`, {
            headers: { 'Authorization': `Bearer ${this.config.apiKey}` }
        });
        if (response.ok) return await response.text();
    } catch(e) {
        console.warn('File download failed, falling back to cat', e);
    }
    
    // Fallback
    const response = await this.executeCommand(sandboxId, `cat "${path}"`);
    return response.result || '';
  }

  async deleteFile(sandboxId: string, path: string): Promise<void> {
    const query = new URLSearchParams({ path }).toString();
    return this.request<void>(`/toolbox/${sandboxId}/toolbox/files?${query}`, {
      method: 'DELETE'
    });
  }

  async moveFile(sandboxId: string, source: string, destination: string): Promise<void> {
    return this.request<void>(`/toolbox/${sandboxId}/toolbox/files/move`, {
      method: 'POST',
      body: JSON.stringify({ source, destination })
    });
  }

  async searchFiles(sandboxId: string, pattern: string, path: string = '.'): Promise<string[]> {
    const query = new URLSearchParams({ pattern, path }).toString();
    const res = await this.request<string[] | any>(`/toolbox/${sandboxId}/toolbox/files/search?${query}`);
    return Array.isArray(res) ? res : [];
  }

  // --- Git Operations ---

  async gitClone(sandboxId: string, url: string, path: string, username?: string, password?: string): Promise<void> {
    return this.request<void>(`/toolbox/${sandboxId}/toolbox/git/clone`, {
      method: 'POST',
      body: JSON.stringify({ url, path, username, password })
    });
  }

  async gitStatus(sandboxId: string, path: string): Promise<GitStatus> {
    const query = new URLSearchParams({ path }).toString();
    return this.request<GitStatus>(`/toolbox/${sandboxId}/toolbox/git/status?${query}`);
  }

  async gitCommit(sandboxId: string, path: string, message: string, author?: string, email?: string): Promise<void> {
    return this.request<void>(`/toolbox/${sandboxId}/toolbox/git/commit`, {
      method: 'POST',
      body: JSON.stringify({ path, message, author, email })
    });
  }

  async gitPush(sandboxId: string, path: string, branch?: string, username?: string, password?: string): Promise<void> {
    return this.request<void>(`/toolbox/${sandboxId}/toolbox/git/push`, {
      method: 'POST',
      body: JSON.stringify({ path, branch, username, password })
    });
  }

  async gitPull(sandboxId: string, path: string, branch?: string, username?: string, password?: string): Promise<void> {
    return this.request<void>(`/toolbox/${sandboxId}/toolbox/git/pull`, {
      method: 'POST',
      body: JSON.stringify({ path, branch, username, password })
    });
  }

  async gitBranches(sandboxId: string, path: string): Promise<GitBranch[]> {
    const query = new URLSearchParams({ path }).toString();
    const res = await this.request<GitBranch[] | any>(`/toolbox/${sandboxId}/toolbox/git/branches?${query}`);
    return Array.isArray(res) ? res : [];
  }

  async gitCheckout(sandboxId: string, path: string, branch: string, create: boolean = false): Promise<void> {
    return this.request<void>(`/toolbox/${sandboxId}/toolbox/git/checkout`, {
      method: 'POST',
      body: JSON.stringify({ path, branch, create })
    });
  }

  // --- Process & Session Management ---

  async executeCommand(sandboxId: string, command: string): Promise<{ code: number, result: string, exitCode?: number }> {
    return this.request<{ code: number, result: string, exitCode?: number }>(`/toolbox/${sandboxId}/toolbox/process/execute`, {
      method: 'POST',
      body: JSON.stringify({ command }),
    });
  }

  async createSession(sandboxId: string): Promise<{ id: string }> {
    // We must generate the ID client-side as required by the backend
    let id: string;
    try {
        if (typeof self !== 'undefined' && self.crypto && typeof self.crypto.randomUUID === 'function') {
            id = self.crypto.randomUUID();
        } else {
            throw new Error("crypto.randomUUID not available");
        }
    } catch {
        id = 'session-' + Math.random().toString(36).substring(2, 15);
    }

    await this.request<{ id: string }>(`/toolbox/${sandboxId}/toolbox/process/session`, {
      method: 'POST',
      body: JSON.stringify({ id, sessionId: id, SessionId: id })
    });
    return { id };
  }

  async executeInSession(sandboxId: string, sessionId: string, command: string): Promise<{ code: number, result: string, exitCode?: number }> {
     const res = await this.request<any>(`/toolbox/${sandboxId}/toolbox/process/session/${sessionId}/exec`, {
      method: 'POST',
      body: JSON.stringify({ command })
    });
    
    // Normalize response if it comes back as string (text/plain)
    if (typeof res === 'string') {
        return { code: 200, result: res, exitCode: 0 };
    }
    
    // Normalize if result is in a different property or undefined
    // Check for result, output, stdout
    const result = res.result ?? res.output ?? res.stdout ?? '';
    const exitCode = res.exitCode ?? res.code ?? res.status ?? 0;
    
    return {
        code: 200, // Request succeeded
        result: typeof result === 'string' ? result : JSON.stringify(result),
        exitCode: Number(exitCode)
    };
  }

  async getSessionLogs(sandboxId: string, sessionId: string): Promise<string> {
    return ""; 
  }

  async getPreviewUrl(sandboxId: string, port: number): Promise<string> {
    const response = await this.request<{ url: string } | string>(`/sandbox/${sandboxId}/ports/${port}/preview-url`);
    if (typeof response === 'string') return response;
    return response.url;
  }

  async setSandboxPublic(sandboxId: string, isPublic: boolean): Promise<void> {
    return this.request<void>(`/sandbox/${sandboxId}/public/${isPublic}`, {
      method: 'POST',
      body: JSON.stringify({})
    });
  }

  async listFiles(sandboxId: string, path: string = '.'): Promise<string[]> {
    const cmd = `find . -maxdepth 4 -not -path '*/.git*' -not -path '*/node_modules*' -type f`;
    try {
      const response = await this.executeCommand(sandboxId, cmd);
      const exitCode = response.exitCode ?? response.code ?? 0;

      if (exitCode !== 0) {
        const lsCmd = await this.executeCommand(sandboxId, 'ls -1');
        if ((lsCmd.exitCode ?? lsCmd.code ?? 0) === 0) {
            return lsCmd.result.split('\n').filter(l => l.trim().length > 0);
        }
        return [];
      }
      if (!response.result) return [];
      return response.result.split('\n')
        .map(line => line.trim())
        .filter(line => line.length > 0);
    } catch (err) {
      console.error('Error listing files:', err);
      // Return empty list on error to prevent crash
      return [];
    }
  }
}