import { GoogleGenAI, GenerateContentResponse, Modality } from "@google/genai";

/**
 * Важно: НЕ используем process?.env (Vite не подменит),
 * и НЕ обращаемся к process напрямую без typeof-check (иначе ReferenceError в браузере).
 *
 * Если у тебя в vite.config.ts задано:
 *   define: { "process.env.API_KEY": JSON.stringify(...) }
 * то `process.env.API_KEY` будет подменён на строку на этапе сборки.
 */
const API_KEY: string | undefined =
  (typeof process !== "undefined" &&
    (process as any)?.env &&
    (process as any).env.API_KEY) ||
  undefined;

export const hasGeminiKey = Boolean(API_KEY);

let _ai: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  if (!API_KEY) {
    throw new Error(
      "AI is disabled: no API_KEY. Add it in Vercel/Env to enable AI features."
    );
  }
  if (!_ai) _ai = new GoogleGenAI({ apiKey: API_KEY });
  return _ai;
}

export const geminiClient = {
  async generateJson(model: string, parts: any[]): Promise<GenerateContentResponse> {
    const ai = getAiClient();
    return await ai.models.generateContent({
      model,
      contents: { parts },
      config: {
        responseMimeType: "application/json",
      },
    });
  },

  async generateImage(model: string, parts: any[]): Promise<GenerateContentResponse> {
    const ai = getAiClient();
    return await ai.models.generateContent({
      model,
      contents: { parts },
      config: {
        responseModalities: [Modality.IMAGE, Modality.TEXT],
      },
    });
  },
};
