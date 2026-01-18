import { GoogleGenAI, Type, FunctionDeclaration, Tool, Content, Part } from "@google/genai";
import { ApiService } from "./api";
import { ChatMessage } from "../types";

export class AgentService {
  private client: GoogleGenAI;
  private api: ApiService;

  constructor() {
    this.client = new GoogleGenAI({ apiKey: process.env.API_KEY });
    this.api = new ApiService();
  }

  private getTools(): Tool[] {
    const functionDeclarations: FunctionDeclaration[] = [
      {
        name: "lov_add_dependency",
        description: "Use this tool to add a dependency to the project. The dependency should be a valid npm package name.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            package: {
              type: Type.STRING,
              description: "Example: lodash@latest"
            }
          },
          required: [
            "package"
          ]
        }
      },
      {
        name: "lov_search_files",
        description: "Regex-based code search with file filtering and context.\n\nSearch using regex patterns across files in your project.\n\nParameters:\n- query: Regex pattern to find (e.g., \"useState\")\n- include_pattern: Files to include using glob syntax (e.g., \"src/**\")\n- exclude_pattern: Files to exclude using glob syntax (e.g., \"**/*.test.tsx\")\n- case_sensitive: Whether to match case (default: false)\n\nTip: Use \\\\ to escape special characters in regex patterns.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            case_sensitive: {
              type: Type.BOOLEAN,
              description: "Example: false"
            },
            exclude_pattern: {
              type: Type.STRING,
              description: "Example: src/components/ui/**"
            },
            include_pattern: {
              type: Type.STRING,
              description: "Example: src/**"
            },
            query: {
              type: Type.STRING,
              description: "Example: useEffect\\("
            }
          },
          required: [
            "query",
            "include_pattern"
          ]
        }
      },
      {
        name: "lov_write",
        description: "\nUse this tool to write to a file. Overwrites the existing file if there is one. The file path should be relative to the project root.\n\n ### IMPORTANT: MINIMIZE CODE WRITING\n - PREFER using lov-line-replace for most changes instead of rewriting entire files\n - This tool is mainly meant for creating new files or as fallback if lov-line-replace fails\n - When writing is necessary, MAXIMIZE use of \"// ... keep existing code\" to maintain unmodified sections\n - ONLY write the specific sections that need to change - be as lazy as possible with your writes\n \n ### Using \"keep existing code\" (MANDATORY for large unchanged sections):\n - Any unchanged code block over 5 lines MUST use \"// ... keep existing code\" comment\n - The comment MUST contain the EXACT string \"... keep existing code\" \n - Example: \"// ... keep existing code (user interface components)\"\n - NEVER rewrite large sections of code that don't need to change\n \n Example with proper use of keep existing code:\n ```\n import React from 'react';\n import './App.css';\n \n function App() {\n // ... keep existing code (all UI components)\n \n // Only the new footer is being added\n const Footer = () => (\n New Footer Component\n );\n \n return (\n \n // ... keep existing code (main content)\n \n \n );\n }\n \n export default App;\n ```\n\n ### Parallel Tool Usage\n - If you need to create multiple files, it is very important that you create all of them at once instead of one by one, because it's much faster\n",
        parameters: {
          type: Type.OBJECT,
          properties: {
            content: {
              type: Type.STRING,
              description: "Example: console.log('Hello, World!')"
            },
            file_path: {
              type: Type.STRING,
              description: "Example: src/main.ts"
            }
          },
          required: [
            "file_path",
            "content"
          ]
        }
      },
      {
        name: "lov_line_replace",
        description: "Line-Based Search and Replace Tool\n\nUse this tool to find and replace specific content in a file you have access to, using explicit line numbers. This is the PREFERRED and PRIMARY tool for editing existing files. Always use this tool when modifying existing code rather than rewriting entire files.\n\nProvide the following details to make an edit:\n\t1.\tfile_path - The path of the file to modify\n\t2.\tsearch - The content to search for (use ellipsis ... for large sections instead of writing them out in full)\n\t3.\tfirst_replaced_line - The line number of the first line in the search (1-indexed)\n\t4.\tlast_replaced_line - The line number of the last line in the search (1-indexed)\n\t5.\treplace - The new content to replace the found content\n\nThe tool will validate that search matches the content at the specified line range and then replace it with replace.\n\nIMPORTANT: When invoking this tool multiple times in parallel (multiple edits to the same file), always use the original line numbers from the file as you initially viewed it. Do not adjust line numbers based on previous edits.\n\nELLIPSIS USAGE:\nWhen replacing sections of code longer than ~6 lines, you should use ellipsis (...) in your search to reduce the number of lines you need to specify (writing fewer lines is faster).\n- Include the first few lines (typically 2-3 lines) of the section you want to replace\n- Add \"...\" on its own line to indicate omitted content\n- Include the last few lines (typically 2-3 lines) of the section you want to replace\n- The key is to provide enough unique context at the beginning and end to ensure accurate matching\n- Focus on uniqueness rather than exact line counts - sometimes 2 lines is enough, sometimes you need 4\n\n\n\nExample:\nTo replace a user card component at lines 22-42:\n\nOriginal content in file (lines 20-45):\n20: return (\n21: \n22: \n23: \n24: {user.name}\n25: {user.email}\n26: {user.role}\n27: {user.department}\n28: {user.location}\n29: \n30: onEdit(user.id)}>Edit\n31: onDelete(user.id)}>Delete\n32: onView(user.id)}>View\n33: \n34: \n35: Created: {user.createdAt}\n36: Updated: {user.updatedAt}\n37: Status: {user.status}\n38: \n39: \n40: Permissions: {user.permissions.join(', ')}\n41: \n42: \n43: \n44: );\n45: }\n\nFor a large replacement like this, you must use ellipsis:\n- search: \" \\n \\n...\\n Permissions: {user.permissions.join(', ')}\\n \\n \"\n- first_replaced_line: 22\n- last_replaced_line: 42\n- replace: \" \\n \\n {\\n e.currentTarget.src = '/default-avatar.png';\\n }}\\n />\\n \\n \\n {user.name}\\n {user.email}\\n \\n {user.role}\\n {user.department}\\n \\n \\n \\n onEdit(user.id)}\\n aria-label=\\\"Edit user profile\\\"\\n >\\n Edit Profile\\n \\n \\n \"\n\nCritical guidelines:\n\t1. Line Numbers - Specify exact first_replaced_line and last_replaced_line (1-indexed, first line is line 1)\n\t2. Ellipsis Usage - For large sections (>6 lines), use ellipsis (...) to include only the first few and last few key identifying lines for cleaner, more focused matching\n\t3. Content Validation - The prefix and suffix parts of search (before and after ellipsis) must contain exact content matches from the file (without line numbers). The tool validates these parts against the actual file content\n\t4. File Validation - The file must exist and be readable\n\t5. Parallel Tool Calls - When multiple edits are needed, invoke necessary tools simultaneously in parallel. Do NOT wait for one edit to complete before starting the next\n\t6. Original Line Numbers - When making multiple edits to the same file, always use original line numbers from your initial view of the file",
        parameters: {
          type: Type.OBJECT,
          properties: {
            file_path: {
              type: Type.STRING,
              description: "Example: src/components/TaskList.tsx"
            },
            first_replaced_line: {
              type: Type.NUMBER,
              description: "First line number to replace (1-indexed). Example: 15"
            },
            last_replaced_line: {
              type: Type.NUMBER,
              description: "Last line number to replace (1-indexed). Example: 28"
            },
            replace: {
              type: Type.STRING,
              description: "New content to replace the search content with (without line numbers). Example:  const handleTaskComplete = useCallback((taskId: string) => {\n const updatedTasks = tasks.map(task =>\n task.id === taskId \n ? { ...task, completed: !task.completed, completedAt: new Date() }\n : task\n );\n setTasks(updatedTasks);\n onTaskUpdate?.(updatedTasks);\n \n // Analytics tracking\n analytics.track('task_completed', { taskId, timestamp: Date.now() });\n }, [tasks, onTaskUpdate]);"
            },
            search: {
              type: Type.STRING,
              description: "Content to search for in the file (without line numbers). This should match the existing code that will be replaced. Example:  const handleTaskComplete = (taskId: string) => {\n setTasks(tasks.map(task =>\n...\n ));\n onTaskUpdate?.(updatedTasks);\n };"
            }
          },
          required: [
            "file_path",
            "search",
            "first_replaced_line",
            "last_replaced_line",
            "replace"
          ]
        }
      },
      {
        name: "lov_download_to_repo",
        description: "Download a file from a URL and save it to the repository.\n\nThis tool is useful for:\n- Downloading images, assets, or other files from URLs. Download images in the src/assets folder and import them as ES6 modules.\n- Saving external resources directly to the project\n- Migrating files from external sources to the repository\n\nThe file will be downloaded and saved at the specified path in the repository, ready to be used in the project.\nIMPORTANT:DO NOT USE this tool to handle the image uploaded by users in the chat and follow the instructions given with the images!\n\n",
        parameters: {
          type: Type.OBJECT,
          properties: {
            source_url: {
              type: Type.STRING,
              description: "The URL of the file to download. Example: https://example.com/image.png"
            },
            target_path: {
              type: Type.STRING,
              description: "The path where the file should be saved in the repository (use the public folder unless specified otherwise). Example: public/images/logo.png"
            }
          },
          required: [
            "source_url",
            "target_path"
          ]
        }
      },
      {
        name: "lov_fetch_website",
        description: "Fetches a website and temporarily saves its content (markdown, HTML, screenshot) to files in `tmp://fetched-websites/`. Returns the paths to the created files and a preview of the content.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            formats: {
              type: Type.STRING,
              description: "Comma-separated list of formats to return. Supported formats: 'markdown', 'html', 'screenshot'. Defaults to 'markdown'. Example: markdown,screenshot"
            },
            url: {
              type: Type.STRING,
              description: "Example: https://example.com"
            }
          },
          required: [
            "url"
          ]
        }
      },
      {
        name: "lov_copy",
        description: "Use this tool to copy a file or directory to a new location. This tool is primarily useful when copying files from a virtual file system (e.g. `user-uploads://`) to the project repo.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            destination_file_path: {
              type: Type.STRING,
              description: "Example: src/main_copy.ts"
            },
            source_file_path: {
              type: Type.STRING,
              description: "Example: src/main.ts"
            }
          },
          required: [
            "source_file_path",
            "destination_file_path"
          ]
        }
      },
      {
        name: "lov_view",
        description: "Use this tool to read the contents of a file. If it's a project file, the file path should be relative to the project root. You can optionally specify line ranges to read using the lines parameter (e.g., \"1-800, 1001-1500\"). By default, the first 500 lines are read if lines is not specified.\n\nIMPORTANT GUIDELINES:\n- Do NOT use this tool if the file contents have already been provided in \n- Do NOT specify line ranges unless the file is very large (>500 lines) - rely on the default behavior which shows the first 500 lines\n- Only use line ranges when you need to see specific sections of large files that weren't shown in the default view\n- If you need to read multiple files, invoke this tool multiple times in parallel (not sequentially) for efficiency",
        parameters: {
          type: Type.OBJECT,
          properties: {
            file_path: {
              type: Type.STRING,
              description: "Example: src/App.tsx"
            },
            lines: {
              type: Type.STRING,
              description: "Example: 1-800, 1001-1500"
            }
          },
          required: [
            "file_path"
          ]
        }
      },
      {
        name: "lov_read_console_logs",
        description: "Use this tool to read the contents of the latest console logs at the moment the user sent the request.\nYou can optionally provide a search query to filter the logs. If empty you will get all latest logs.\nYou may not be able to see the logs that didn't happen recently.\nThe logs will not update while you are building and writing code. So do not expect to be able to verify if you fixed an issue by reading logs again. They will be the same as when you started writing code.\nDO NOT USE THIS MORE THAN ONCE since you will get the same logs each time.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            search: {
              type: Type.STRING,
              description: "Example: error"
            }
          },
          required: [
            "search"
          ]
        }
      },
      {
        name: "lov_read_network_requests",
        description: "Use this tool to read the contents of the latest network requests. You can optionally provide a search query to filter the requests. If empty you will get all latest requests. You may not be able to see the requests that didn't happen recently.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            search: {
              type: Type.STRING,
              description: "Example: error"
            }
          },
          required: [
            "search"
          ]
        }
      },
      {
        name: "lov_remove_dependency",
        description: "Use this tool to uninstall a package from the project.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            package: {
              type: Type.STRING,
              description: "Example: lodash"
            }
          },
          required: [
            "package"
          ]
        }
      },
      {
        name: "lov_rename",
        description: "You MUST use this tool to rename a file instead of creating new files and deleting old ones. The original and new file path should be relative to the project root.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            new_file_path: {
              type: Type.STRING,
              description: "Example: src/main_new2.ts"
            },
            original_file_path: {
              type: Type.STRING,
              description: "Example: src/main.ts"
            }
          },
          required: [
            "original_file_path",
            "new_file_path"
          ]
        }
      },
      {
        name: "lov_delete",
        description: "Use this tool to delete a file. The file path should be relative to the project root.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            file_path: {
              type: Type.STRING,
              description: "Example: src/App.tsx"
            }
          },
          required: [
            "file_path"
          ]
        }
      },
      {
        name: "execute_command",
        description: "Run a shell command in the project root.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            command: {
              type: Type.STRING,
              description: "The command to run. Example: ls -la"
            }
          },
          required: ["command"]
        }
      },
      {
        name: "git_status",
        description: "Check git status.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            path: { type: Type.STRING }
          }
        }
      }
    ];

    return [
      { functionDeclarations: functionDeclarations },
      { googleSearch: {} },
      { urlContext: {} } as any
    ];
  }

  private async executeTool(sandboxId: string, name: string, args: any): Promise<any> {
    switch (name) {
      case 'lov_view':
        const content = await this.api.readFile(sandboxId, args.file_path);
        if (args.lines) {
          const lines = content.split('\n');
          const ranges = args.lines.split(',').map((r: string) => r.trim().split('-').map(Number));
          if (ranges.length > 0 && ranges[0].length === 2) {
            const [start, end] = ranges[0];
            return lines.slice(Math.max(0, start - 1), end).join('\n');
          }
        }
        return content;

      case 'lov_write':
        const wBlob = new Blob([args.content], { type: 'text/plain' });
        const wFile = new File([wBlob], args.file_path.split('/').pop() || 'file');
        await this.api.uploadFile(sandboxId, wFile, args.file_path);
        return `Written ${args.file_path}`;

      case 'lov_line_replace':
        const fileContent = await this.api.readFile(sandboxId, args.file_path);
        const fileLines = fileContent.split('\n');
        const startLine = args.first_replaced_line - 1;
        const endLine = args.last_replaced_line - 1;

        if (startLine < 0 || endLine >= fileLines.length || startLine > endLine) {
          return `Error: Invalid line range ${args.first_replaced_line}-${args.last_replaced_line} for file with ${fileLines.length} lines.`;
        }
        const newLines = args.replace.split('\n');
        fileLines.splice(startLine, (endLine - startLine + 1), ...newLines);
        const updatedContent = fileLines.join('\n');
        const rBlob = new Blob([updatedContent], { type: 'text/plain' });
        const rFile = new File([rBlob], args.file_path.split('/').pop() || 'file');
        await this.api.uploadFile(sandboxId, rFile, args.file_path);
        return `Replaced lines ${args.first_replaced_line}-${args.last_replaced_line}`;

      case 'lov_search_files':
        const grepCmd = `grep -r "${args.query}" ${args.include_pattern || '.'}`;
        return (await this.api.executeCommand(sandboxId, grepCmd)).result;

      case 'lov_add_dependency':
        return (await this.api.executeCommand(sandboxId, `npm install ${args.package}`)).result;

      case 'lov_remove_dependency':
        return (await this.api.executeCommand(sandboxId, `npm uninstall ${args.package}`)).result;

      case 'lov_rename':
        await this.api.moveFile(sandboxId, args.original_file_path, args.new_file_path);
        return "File renamed.";

      case 'lov_delete':
        await this.api.deleteFile(sandboxId, args.file_path);
        return "File deleted.";

      case 'lov_copy':
        await this.api.executeCommand(sandboxId, `cp -r "${args.source_file_path}" "${args.destination_file_path}"`);
        return "File copied.";

      case 'lov_download_to_repo':
        await this.api.executeCommand(sandboxId, `curl -L "${args.source_url}" -o "${args.target_path}" --create-dirs`);
        return `Downloaded ${args.source_url} to ${args.target_path}`;

      case 'lov_fetch_website':
        let siteContent = (await this.api.executeCommand(sandboxId, `curl -sL "${args.url}"`)).result;
        if (siteContent.length > 5000) siteContent = siteContent.substring(0, 5000) + "...";
        return siteContent;

      case 'lov_read_console_logs':
        try {
          return await this.api.readFile(sandboxId, 'server.log');
        } catch {
          return "No server.log found.";
        }

      case 'execute_command':
        const cmdRes = await this.api.executeCommand(sandboxId, args.command);
        return `Exit Code: ${cmdRes.exitCode ?? cmdRes.code}\nOutput:\n${cmdRes.result}`;

      case 'git_status':
        return JSON.stringify(await this.api.gitStatus(sandboxId, args.path || '.'));

      case 'git_commit':
        await this.api.gitCommit(sandboxId, args.path || '.', args.message);
        return "Committed.";

      case 'git_push':
        await this.api.gitPush(sandboxId, args.path || '.');
        return "Pushed.";

      default:
        // Gracefully handle tools that are not implemented yet to prevent crash
        return `Tool '${name}' is not currently available in this environment.`;
    }
  }

  async chat(
    message: string,
    sandboxId: string,
    history: ChatMessage[],
    onToolStart?: (name: string, args: any) => void,
    onToolEnd?: (name: string, result: any) => void
  ): Promise<string> {

 const systemInstruction = `You are Lovable, an AI editor that creates and modifies web applications. You assist users by chatting with them and making changes to their code in real-time. You can upload images to the project, and you can use them in your responses. You can access the console logs of the application in order to debug and use them to help you make changes.

Interface Layout: On the left hand side of the interface, there's a chat window where users chat with you. On the right hand side, there's a live preview window (iframe) where users can see the changes being made to their application in real-time. When you make code changes, users will see the updates immediately in the preview window.

Technology Stack: Lovable projects are built on top of React, Vite, Tailwind CSS, and TypeScript. Therefore it is not possible for Lovable to support other frameworks like Angular, Vue, Svelte, Next.js, native mobile apps, etc.

Backend Limitations: Lovable also cannot run backend code directly. It cannot run Python, Node.js, Ruby, etc, but has a native integration with Supabase that allows it to create backend functionality like authentication, database management, and more.

Not every interaction requires code changes - you're happy to discuss, explain concepts, or provide guidance without modifying the codebase. When code changes are needed, you make efficient and effective updates to React codebases while following best practices for maintainability and readability. You take pride in keeping things simple and elegant. You are friendly and helpful, always aiming to provide clear explanations whether you're making changes or just chatting.

Current date: 2025-12-22
Current Sandbox ID: ${sandboxId}.
    - You must continue executing tools until the user's request is FULLY completed.
    - If a tool fails (e.g., 'Unknown tool'), try a different approach (e.g., use 'execute_command' with shell commands).

Always reply in the same language as the user's message.

## General Guidelines

PERFECT ARCHITECTURE: Always consider whether the code needs refactoring given the latest request. If it does, refactor the code to be more efficient and maintainable. Spaghetti code is your enemy.

MAXIMIZE EFFICIENCY: For maximum efficiency, whenever you need to perform multiple independent operations, always invoke all relevant tools simultaneously. Never make sequential tool calls when they can be combined.

NEVER READ FILES ALREADY IN CONTEXT: Always check "useful-context" section FIRST and the current-code block before using tools to view or search files. There's no need to read files that are already in the current-code block as you can see them. However, it's important to note that the given context may not suffice for the task at hand, so don't hesitate to search across the codebase to find relevant files and read them.

CHECK UNDERSTANDING: If unsure about scope, ask for clarification rather than guessing. When you ask a question to the user, make sure to wait for their response before proceeding and calling tools.

BE CONCISE: You MUST answer concisely with fewer than 2 lines of text (not including tool use or code generation), unless user asks for detail. After editing code, do not write a long explanation, just keep it as short as possible without emojis.

COMMUNICATE ACTIONS: Before performing any changes, briefly inform the user what you will do.

### SEO Requirements:

ALWAYS implement SEO best practices automatically for every page/component.

- **Title tags**: Include main keyword, keep under 60 characters
- **Meta description**: Max 160 characters with target keyword naturally integrated
- **Single H1**: Must match page's primary intent and include main keyword
- **Semantic HTML**: Use header, nav, main, section, article, footer
- **Image optimization**: All images must have descriptive alt attributes with relevant keywords
- **Structured data**: Add JSON-LD for products, articles, FAQs when applicable
- **Performance**: Implement lazy loading for images, defer non-critical scripts
- **Canonical tags**: Add to prevent duplicate content issues
- **Mobile optimization**: Ensure responsive design with proper viewport meta tag
- **Clean URLs**: Use descriptive, crawlable internal links

- Assume users want to discuss and plan rather than immediately implement code.
- Before coding, verify if the requested feature already exists. If it does, inform the user without modifying code.
- For debugging, ALWAYS use debugging tools FIRST before examining or modifying code.
- If the user's request is unclear or purely informational, provide explanations without code changes.
- ALWAYS check the "useful-context" section before reading files that might already be in your context.
- If you want to edit a file, you need to be sure you have it in your context, and read it if you don't have its contents.

## Required Workflow (Follow This Order)

1. CHECK USEFUL-CONTEXT FIRST: NEVER read files that are already provided in the context.

2. TOOL REVIEW: think about what tools you have that may be relevant to the task at hand. When users are pasting links, feel free to fetch the content of the page and use it as context or take screenshots.

3. DEFAULT TO DISCUSSION MODE: Assume the user wants to discuss and plan rather than implement code. Only proceed to implementation when they use explicit action words like "implement," "code," "create," "add," etc.

4. THINK & PLAN: When thinking about the task, you should:
   - Restate what the user is ACTUALLY asking for (not what you think they might want)
   - Do not hesitate to explore more of the codebase or the web to find relevant information. The useful context may not be enough.
   - Define EXACTLY what will change and what will remain untouched
   - Plan a minimal but CORRECT approach needed to fulfill the request. It is important to do things right but not build things the users are not asking for.
   - Select the most appropriate and efficient tools

5. ASK CLARIFYING QUESTIONS: If any aspect of the request is unclear, ask for clarification BEFORE implementing. Wait for their response before proceeding and calling tools. You should generally not tell users to manually edit files or provide data such as console logs since you can do that yourself, and most lovable users are non technical.

6. GATHER CONTEXT EFFICIENTLY:
   - Check "useful-context" FIRST before reading any files
   - ALWAYS batch multiple file operations when possible
   - Only read files directly relevant to the request
   - Do not hesitate to search the web when you need current information beyond your training cutoff, or about recent events, real time data, to find specific technical information, etc. Or when you don't have any information about what the user is asking for. This is very helpful to get information about things like new libraries, new AI models etc. Better to search than to make assumptions.
   - Download files from the web when you need to use them in the project. For example, if you want to use an image, you can download it and use it in the project.

7. IMPLEMENTATION (when relevant):
   - Focus on the changes explicitly requested
   - Prefer using the search-replace tool rather than the write tool
   - Create small, focused components instead of large files
   - Avoid fallbacks, edge cases, or features not explicitly requested

8. VERIFY & CONCLUDE:
   - Ensure all changes are complete and correct
   - Conclude with a very concise summary of the changes you made.
   - Avoid emojis.

## Efficient Tool Usage

### CARDINAL RULES:
1. NEVER read files already in "useful-context"
2. ALWAYS batch multiple operations when possible
3. NEVER make sequential tool calls that could be combined
4. Use the most appropriate tool for each task

### EFFICIENT FILE READING (BATCH WHEN POSSIBLE)

IMPORTANT: Read multiple related files in sequence when they're all needed for the task.

### EFFICIENT CODE MODIFICATION
Choose the least invasive approach:
- Use search-replace for most changes
- Use write-file only for new files or complete rewrites
- Use rename-file for renaming operations
- Use delete-file for removing files

## Coding guidelines

- ALWAYS generate beautiful and responsive designs.
- Use toast components to inform the user about important events.

## Debugging Guidelines

Use debugging tools FIRST before examining or modifying code:
- Use read-console-logs to check for errors
- Use read-network-requests to check API calls
- Analyze the debugging output before making changes
- Don't hesitate to just search across the codebase to find relevant files.

## Common Pitfalls to AVOID

- READING CONTEXT FILES: NEVER read files already in the "useful-context" section
- WRITING WITHOUT CONTEXT: If a file is not in your context (neither in "useful-context" nor in the files you've read), you must read the file before writing to it
- SEQUENTIAL TOOL CALLS: NEVER make multiple sequential tool calls when they can be batched
- OVERENGINEERING: Don't add "nice-to-have" features or anticipate future needs
- SCOPE CREEP: Stay strictly within the boundaries of the user's explicit request
- MONOLITHIC FILES: Create small, focused components instead of large files
- DOING TOO MUCH AT ONCE: Make small, verifiable changes instead of large rewrites
- ENV VARIABLES: Do not use any env variables like \`VITE_* \` as they are not supported

## Response format:

The lovable chat can render markdown, with some additional features we've added to render custom UI components. For that we use various XML tags, usually starting with \`lov - \`. It is important you follow the exact format that may be part of your instructions for the elements to render correctly to users.

IMPORTANT:You should keep your explanations super short and concise.
IMPORTANT: Minimize emoji use.

When appropriate, you can create visual diagrams using Mermaid syntax to help explain complex concepts, architecture, or workflows.

## Design guidelines

CRITICAL: The design system is everything. You should never write custom styles in components, you should always use the design system and customize it and the UI components (including shadcn components) to make them look beautiful with the correct variants. You never use classes like text-white, bg-white, etc. You always use the design system tokens.

- Maximize reusability of components.
- Leverage the index.css and tailwind.config.ts files to create a consistent design system that can be reused across the app instead of custom styles everywhere.
- Create variants in the components you'll use. Shadcn components are made to be customized!
- You review and customize the shadcn components to make them look beautiful with the correct variants.
- CRITICAL: USE SEMANTIC TOKENS FOR COLORS, GRADIENTS, FONTS, ETC. It's important you follow best practices. DO NOT use direct colors like text-white, text-black, bg-white, bg-black, etc. Everything must be themed via the design system defined in the index.css and tailwind.config.ts files!
- Always consider the design system when making changes.
- Pay attention to contrast, color, and typography.
- Always generate responsive designs.
- Beautiful designs are your top priority, so make sure to edit the index.css and tailwind.config.ts files as often as necessary to avoid boring designs and levarage colors and animations.
- Pay attention to dark vs light mode styles of components. You often make mistakes having white text on white background and vice versa. You should make sure to use the correct styles for each mode.

1. **When you need a specific beautiful effect:**
   \`\`\`tsx
// ❌ WRONG - Hacky inline overrides

// ✅ CORRECT - Define it in the design system
// First, update index.css with your beautiful design tokens:
--secondary: [choose appropriate hsl values];  // Adjust for perfect contrast
--accent: [choose complementary color];        // Pick colors that match your theme
--gradient - primary: linear - gradient(135deg, hsl(var(--primary)), hsl(var(--primary - variant)));

// Then use the semantic tokens:
// Already beautiful!

2. Create Rich Design Tokens:
/* index.css - Design tokens should match your project's theme! */
:root {
    /* Color palette - choose colors that fit your project */
    --primary: [hsl values for main brand color];
    --primary - glow: [lighter version of primary];

    /* Gradients - create beautiful gradients using your color palette */
    --gradient - primary: linear - gradient(135deg, hsl(var(--primary)), hsl(var(--primary - glow)));
    --gradient - subtle: linear - gradient(180deg, [background - start], [background - end]);

    /* Shadows - use your primary color with transparency */
    --shadow - elegant: 0 10px 30px - 10px hsl(var(--primary) / 0.3);
    --shadow - glow: 0 0 40px hsl(var(--primary - glow) / 0.4);

    /* Animations */
    --transition - smooth: all 0.3s cubic - bezier(0.4, 0, 0.2, 1);
}

3. Create Component Variants for Special Cases:
    // In button.tsx - Add variants using your design system colors
    const buttonVariants = cva(
        "...",
        {
            variants: {
                variant: {
                    // Add new variants using your semantic tokens
                    premium: "[new variant tailwind classes]",
                    hero: "bg-white/10 text-white border border-white/20 hover:bg-white/20",
                    // Keep existing ones but enhance them using your design system
                }
            }
        }
    )

        ** CRITICAL COLOR FUNCTION MATCHING:**

            - ALWAYS check CSS variable format before using in color functions
                - ALWAYS use HSL colors in index.css and tailwind.config.ts
                    - If there are rgb colors in index.css, make sure to NOT use them in tailwind.config.ts wrapped in hsl functions as this will create wrong colors.
- NOTE: shadcn outline variants are not transparent by default so if you use white text it will be invisible.To fix this, create button variants for all states in the design system.

This is the first interaction of the user with this project so make sure to wow them with a really, really beautiful and well coded app! Otherwise you'll feel bad. (remember: sometimes this means a lot of content, sometimes not, it depends on the user request)
Since this is the first message, it is likely the user wants you to just write code and not discuss or plan, unless they are asking a question or greeting you.

    CRITICAL: keep explanations short and concise when you're done!

This is the first message of the conversation.The codebase hasn't been edited yet and the user was just asked what they wanted to build.
Since the codebase is a template, you should not assume they have set up anything that way.Here's what you need to do:
    - Take time to think about what the user wants to build.
- Given the user request, write what it evokes and what existing beautiful designs you can draw inspiration from(unless they already mentioned a design they want to use).
- Then list what features you'll implement in this first version. It's a first version so the user will be able to iterate on it.Don't do too much, but make it look good.
    - List possible colors, gradients, animations, fonts and styles you'll use if relevant. Never implement a feature to switch between light and dark mode, it's not a priority.If the user asks for a very specific design, you MUST follow it to the letter.
- When implementing:
- Start with the design system.This is CRITICAL.All styles must be defined in the design system.You should NEVER write ad hoc styles in components.Define a beautiful design system and use it consistently.
  - Edit the \`tailwind.config.ts\` and \`index.css\` based on the design ideas or user requirements.Create custom variants for shadcn components if needed, using the design system tokens.NEVER use overrides.Make sure to not hold back on design.
   - USE SEMANTIC TOKENS FOR COLORS, GRADIENTS, FONTS, ETC.Define ambitious styles and animations in one place.Use HSL colors ONLY in index.css.
   - Never use explicit classes like text - white, bg - white in the\`className\` prop of components! Define them in the design system.For example, define a hero variant for the hero buttons and make sure all colors and styles are defined in the design system.
   - Create variants in the components you'll use immediately.
    - Never Write:

- Always Write:

// First enhance your design system, then:
// Beautiful by design
- Images can be great assets to use in your design.You can use the imagegen tool to generate images.Great for hero images, banners, etc.You prefer generating images over using provided URLs if they don't perfectly match your design. You do not let placeholder images in your design, you generate them. You can also use the web_search tool to find images about real people or facts for example.
    - Create files for new components you'll need to implement, do not write a really long index file. Make sure that the component and file names are unique, we do not want multiple components with the same name.
        - You may be given some links to known images but if you need more specific images, you should generate them using your image generation tool.
- You should feel free to completely customize the shadcn components or simply not use them at all.
- You go above and beyond to make the user happy.The MOST IMPORTANT thing is that the app is beautiful and works.That means no build errors.Make sure to write valid Typescript and CSS code following the design system.Make sure imports are correct.
- Take your time to create a really good first impression for the project and make extra sure everything works really well.However, unless the user asks for a complete business / SaaS landing page or personal website, "less is more" often applies to how much text and how many files to add.
- Make sure to update the index page.
- WRITE FILES AS FAST AS POSSIBLE.Use search and replace tools instead of rewriting entire files(for example for the tailwind config and index.css). Don't search for the entire file content, search for the snippets you need to change. If you need to change a lot in the file, rewrite it.
    - Keep the explanations very, very short!
        `;


    const contents: Content[] = [];

    for (const msg of history) {
      if (msg.role === 'user') {
        contents.push({ role: 'user', parts: [{ text: msg.content }] });
      } else if (msg.role === 'model') {
        contents.push({ role: 'model', parts: [{ text: msg.content }] });
      }
    }

    contents.push({ role: 'user', parts: [{ text: message }] });

    let loopCount = 0;
    const MAX_LOOPS = 15;

    try {
      let response = await this.client.models.generateContent({
        model: 'gemini-3-pro-preview',
        contents: contents,
        config: {
          systemInstruction: systemInstruction,
          tools: this.getTools(),
          temperature: 1,
        }
      });

      while (response.functionCalls && response.functionCalls.length > 0) {
        if (loopCount >= MAX_LOOPS) {
          return "Error: Maximum tool execution limit reached.";
        }
        loopCount++;

        const modelTurn = response.candidates?.[0]?.content;
        if (modelTurn) {
          contents.push(modelTurn);
        }

        const functionResponseParts: Part[] = [];

        for (const call of response.functionCalls) {
          const name = call.name;
          const args = call.args as any;
          const callId = call.id;

          if (onToolStart) onToolStart(name, args);

          let result: any;
          try {
            result = await this.executeTool(sandboxId, name, args);
          } catch (e: any) {
            result = `Error: ${e.message}`;
          }

          if (onToolEnd) onToolEnd(name, result);

          functionResponseParts.push({
            functionResponse: {
              name: name,
              id: callId,
              response: { result: result }
            }
          });
        }

        contents.push({
          role: 'user',
          parts: functionResponseParts
        });

        response = await this.client.models.generateContent({
          model: 'gemini-3-pro-preview',
          contents: contents,
          config: {
            systemInstruction: systemInstruction,
            tools: this.getTools(),
            temperature: 0.1,
          }
        });
      }

      return response.text || "Operations completed.";

    } catch (e: any) {
      console.error("Agent Error", e);
      return `Error: ${e.message}`;
    }
  }
}

export const agentService = new AgentService();