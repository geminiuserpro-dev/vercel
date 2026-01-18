import { GoogleGenAI, Type, FunctionDeclaration } from "@google/genai";

class GeminiClient {
  private client: GoogleGenAI;

  constructor() {
    // Initialize the client with the API Key from the environment
    // The system guarantees process.env.API_KEY is available
    this.client = new GoogleGenAI({ apiKey: process.env.API_KEY });
  }

  async generateHtml(prompt: string): Promise<string> {
    try {
      // Switched to flash-preview for better stability/latency to fix potential RPC errors
      const response = await this.client.models.generateContent({
        model: 'gemini-3-pro-preview',
        contents: prompt,
        config: {
          systemInstruction: "You are an expert frontend developer. Your task is to generate a single-file HTML document with embedded CSS (in <style> tags) based on the user's request. Return ONLY the raw HTML code. Do NOT wrap the output in markdown code blocks (like ```html). Do NOT include any explanations or conversational text. The output must be ready to run immediately.",
          temperature: 0.7,
        },
      });

      let text = response.text || '';

      // Cleanup: Remove markdown fences if the model includes them despite instructions
      text = text.replace(/^```html\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/, '');

      return text.trim();
    } catch (error) {
      console.error("AI Generation Error:", error);
      throw new Error("Failed to generate HTML with Gemini. Please check if the model is available.");
    }
  }

  async generateProject(prompt: string): Promise<Array<{path: string, content: string}>> {
    const createFileTool: FunctionDeclaration = {
      name: "create_file",
      description: "Create a file in the project with the specified path and content.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          path: {
            type: Type.STRING,
            description: "The file path relative to project root (e.g., 'src/App.tsx', 'package.json').",
          },
          content: {
            type: Type.STRING,
            description: "The full content of the file.",
          },
        },
        required: ["path", "content"],
      },
    };

    try {
      const response = await this.client.models.generateContent({
        model: 'gemini-3-pro-preview',
        contents: prompt,
        config: {
          tools: [{ functionDeclarations: [createFileTool] }],
          systemInstruction: "You are a senior full-stack developer. Your task is to scaffold a complete, working application based on the user's request. You MUST use the `create_file` tool to generate every file required (e.g., package.json, index.html, src/main.ts, etc.). If the user specifies a directory, ensure all paths start with that directory. Do NOT output conversational text, just call the tools to create the files.",
          temperature: 0.5,
        },
      });

      const functionCalls = response.functionCalls;
      if (!functionCalls || functionCalls.length === 0) {
        return [];
      }

      return functionCalls.map(call => ({
        path: call.args.path as string,
        content: call.args.content as string
      }));

    } catch (error) {
      console.error("AI Project Generation Error:", error);
      throw new Error("Failed to generate project files.");
    }
  }

  async transcribeAudio(base64Audio: string, mimeType: string): Promise<string> {
    try {
      const response = await this.client.models.generateContent({
        model: 'gemini-3-pro-preview',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: mimeType,
                data: base64Audio,
              },
            },
            {
              text: "Transcribe the audio to text exactly as spoken. Return only the transcription.",
            },
          ],
        },
      });

      return response.text || '';
    } catch (error) {
      console.error("Audio Transcription Error:", error);
      throw new Error("Failed to transcribe audio.");
    }
  }

  async analyzeImage(base64Image: string, mimeType: string, prompt?: string): Promise<string> {
    try {
      const response = await this.client.models.generateContent({
        model: 'gemini-3-pro-preview',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: mimeType,
                data: base64Image,
              },
            },
            {
              text: prompt || "Analyze this image in detail.",
            },
          ],
        },
      });

      return response.text || '';
    } catch (error) {
      console.error("Image Analysis Error:", error);
      throw new Error("Failed to analyze image.");
    }
  }
}

export const aiService = new GeminiClient();