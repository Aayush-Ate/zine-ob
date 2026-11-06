import { GoogleGenAI, Modality, Type } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  throw new Error("GEMINI_API_KEY is not defined");
}

const ai = new GoogleGenAI({ apiKey });

export interface MeditationSession {
  id: string;
  title: string;
  theme: string;
  duration: number;
  script: string;
  imageUrl?: string;
  audioUrl?: string;
  createdAt: number;
}

export async function generateMeditationScript(theme: string, duration: number) {
  const prompt = `Create a guided meditation script for a ${duration}-minute session. 
  The theme is: "${theme}". 
  The script should be calming, poetic, and professional. 
  Include a title for the session.
  Return the result as a JSON object with "title" and "script" fields.`;

  const response = await ai.models.generateContent({
    model: "gemini-3.1-pro-preview",
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          script: { type: Type.STRING },
        },
        required: ["title", "script"],
      },
    },
  });

  return JSON.parse(response.text);
}

export async function generateMeditationImage(theme: string, size: "1K" | "2K" | "4K" = "1K") {
  const prompt = `A serene, ethereal, and abstract visual representation of a guided meditation with the theme: "${theme}". 
  Minimalist, editorial style, high quality, calming colors.`;

  const response = await ai.models.generateContent({
    model: "gemini-3-pro-image-preview",
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    config: {
      imageConfig: {
        aspectRatio: "16:9",
        imageSize: size,
      },
    },
  });

  for (const part of response.candidates[0].content.parts) {
    if (part.inlineData) {
      return `data:image/png;base64,${part.inlineData.data}`;
    }
  }
  return null;
}

export async function generateMeditationAudio(script: string) {
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash-preview-tts",
    contents: [{ parts: [{ text: `Read this meditation script in a very calm, soothing, and slow voice: ${script}` }] }],
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: "Kore" },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (base64Audio) {
    return `data:audio/mpeg;base64,${base64Audio}`;
  }
  return null;
}

export async function chatWithGemini(message: string) {
  const chat = ai.chats.create({
    model: "gemini-3.1-pro-preview",
    config: {
      systemInstruction: "You are Aura, a wise and compassionate meditation guide. You help users with their mindfulness practice, answer questions about meditation, and provide gentle encouragement. Keep your responses concise, poetic, and soothing.",
    },
  });

  const result = await chat.sendMessage({ message });
  return result.text;
}
