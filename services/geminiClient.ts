import { GoogleGenAI, GenerateContentResponse, Modality } from "@google/genai";

declare const process: any;

/**
 * Берём ключ из process.env.API_KEY (он подставляется Vite через define в vite.config.ts).
 * Важно: НЕ кидаем ошибку при импорте модуля — иначе приложение падает сразу при загрузке.
 */
const API_KEY: string | undefined = process?.env?.API_KEY;

export const hasGeminiKey = Boolean(API_KEY);

let _ai: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  if (!API_KEY) {
    throw new Error(
      "Gemini API key is missing. Add API_KEY (or GEMINI_API_KEY) in environment variables."
    );
  }
  if (!_ai) _ai = new GoogleGenAI({ apiKey: API_KEY });
  return _ai;
}

/**
 * Универсальный клиент для вызовов Gemini.
 * generateJson — ожидаем JSON в тексте ответа
 * generateImage — ожидаем картинку (inlineData) + текст
 */
export const geminiClient = {
  async generateJson(model: string, parts: any[]): Promise<GenerateContentResponse> {
    const ai = getAiClient();
    try {
      return await ai.models.generateContent({
        model,
        contents: { parts },
        config: {
          // Просим JSON. (В зависимости от версии SDK это может игнорироваться,
          // но мы дополнительно парсим JSON вручную в geminiService.ts)
          responseMimeType: "application/json",
        },
      });
    } catch (error) {
      console.error(`Error calling Gemini API (${model}) for JSON generation:`, error);
      throw error;
    }
  },

  async generateImage(model: string, parts: any[]): Promise<GenerateContentResponse> {
    const ai = getAiClient();
    try {
      return await ai.models.generateContent({
        model,
        contents: { parts },
        config: {
          responseModalities: [Modality.IMAGE, Modality.TEXT],
        },
      });
    } catch (error) {
      console.error(`Error calling Gemini API (${model}) for image generation:`, error);
      throw error;
    }
  },
};
