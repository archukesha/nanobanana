import type { AISuggestion, Frame, ClipSuggestion } from "../types";
import { geminiClient, hasGeminiKey } from "./geminiClient";

/**
 * Helpers
 */
function cleanJsonFromText(text: string): string {
  // Иногда модель оборачивает JSON в ```json ... ```
  const fenced = text.match(/```json\s*([\s\S]*?)\s*```/i);
  if (fenced?.[1]) return fenced[1].trim();

  const fenced2 = text.match(/```\s*([\s\S]*?)\s*```/);
  if (fenced2?.[1]) return fenced2[1].trim();

  return text.trim();
}

function getTextFromResponse(resp: any): string {
  const parts = resp?.candidates?.[0]?.content?.parts || [];
  const textParts = parts.filter((p: any) => typeof p?.text === "string").map((p: any) => p.text);
  return textParts.join("\n");
}

function getInlineImageDataUrl(resp: any): string | null {
  const parts = resp?.candidates?.[0]?.content?.parts || [];
  for (const p of parts) {
    if (p?.inlineData?.data && p?.inlineData?.mimeType) {
      return `data:${p.inlineData.mimeType};base64,${p.inlineData.data}`;
    }
  }
  return null;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  let binary = "";
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function fileToInlineDataPart(file: File): Promise<any> {
  const buf = await file.arrayBuffer();
  return {
    inlineData: {
      mimeType: file.type || "application/octet-stream",
      data: arrayBufferToBase64(buf),
    },
  };
}

function dataUrlToInlineDataPart(dataUrl: string): any {
  const mimeType = dataUrl.substring(5, dataUrl.indexOf(";"));
  const base64Data = dataUrl.substring(dataUrl.indexOf(",") + 1);
  return {
    inlineData: {
      mimeType,
      data: base64Data,
    },
  };
}

/**
 * Public API used by App.tsx
 */

export async function analyzeVideoFile(
  videoFile: File,
  startTime: number,
  endTime: number
): Promise<AISuggestion[]> {
  if (!hasGeminiKey) {
    throw new Error("AI is disabled: no API_KEY. Add it in Vercel/Env to enable AI features.");
  }

  const videoPart = await fileToInlineDataPart(videoFile);

  const prompt = `
You are a short-form video editor assistant.
Analyze the video content BETWEEN ${startTime.toFixed(2)}s and ${endTime.toFixed(2)}s.

Return ONLY valid JSON (no markdown) as an array of objects:
[
  { "frameIndex": number, "suggestion": string }
]

Rules:
- frameIndex is time in seconds relative to start of the analyzed clip (can be float)
- suggestions should be actionable and short
`;

  const parts = [videoPart, { text: prompt }];

  const resp = await geminiClient.generateJson("gemini-2.5-flash", parts);
  const txt = cleanJsonFromText(getTextFromResponse(resp));

  try {
    const parsed = JSON.parse(txt);
    if (!Array.isArray(parsed)) throw new Error("JSON is not an array");
    return parsed as AISuggestion[];
  } catch (e) {
    console.error("Failed to parse JSON from Gemini:", txt);
    throw new Error("Gemini returned non-JSON response. Check logs for raw output.");
  }
}

export async function analyzeVideoForClips(
  videoFile: File,
  startTime: number,
  endTime: number
): Promise<ClipSuggestion> {
  if (!hasGeminiKey) {
    throw new Error("AI is disabled: no API_KEY. Add it in Vercel/Env to enable AI features.");
  }

  const videoPart = await fileToInlineDataPart(videoFile);

  const prompt = `
You are a viral shorts editor assistant.
Find the BEST viral clip inside the range ${startTime.toFixed(2)}s..${endTime.toFixed(2)}s.

Return ONLY valid JSON (no markdown) with this exact shape:
{
  "startTime": number,
  "endTime": number,
  "duration": number,
  "reason": string,
  "viralPotential": "low" | "medium" | "high",
  "editingSuggestions": string[]
}

Rules:
- startTime/endTime are absolute seconds in the original video timeline
- duration = endTime - startTime (seconds)
- editingSuggestions: short bullet-like strings
`;

  const parts = [videoPart, { text: prompt }];

  const resp = await geminiClient.generateJson("gemini-2.5-flash", parts);
  const txt = cleanJsonFromText(getTextFromResponse(resp));

  try {
    const parsed = JSON.parse(txt);
    return parsed as ClipSuggestion;
  } catch (e) {
    console.error("Failed to parse JSON from Gemini:", txt);
    throw new Error("Gemini returned non-JSON response. Check logs for raw output.");
  }
}

export async function editFrame(
  frame: Frame,
  prompt: string,
  previousFrame?: Frame | null,
  nextFrame?: Frame | null
): Promise<string> {
  if (!hasGeminiKey) {
    throw new Error("AI is disabled: no API_KEY. Add it in Vercel/Env to enable AI features.");
  }

  const parts: any[] = [];

  // Контекстные кадры (если есть) — помогут модели сохранять консистентность
  if (previousFrame?.data) {
    parts.push({ text: "Previous frame context:" });
    parts.push(dataUrlToInlineDataPart(previousFrame.data));
  }

  parts.push({ text: "Target frame to edit:" });
  parts.push(dataUrlToInlineDataPart(frame.data));

  if (nextFrame?.data) {
    parts.push({ text: "Next frame context:" });
    parts.push(dataUrlToInlineDataPart(nextFrame.data));
  }

  parts.push({
    text: `
Edit the TARGET frame according to this instruction:
"${prompt}"

Return the edited image.
`,
  });

  // Модель для изображений (как у тебя в коде было)
  const resp = await geminiClient.generateImage("gemini-2.5-flash-image-preview", parts);
  const dataUrl = getInlineImageDataUrl(resp);

  if (!dataUrl) {
    throw new Error("No image was returned from the edit request.");
  }
  return dataUrl;
}
