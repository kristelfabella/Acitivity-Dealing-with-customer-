import { GoogleGenAI, Modality } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export interface ElsaResponse {
  text: string;
  frustrationDelta: number;
  success?: string;
}

export const ELSA_SYSTEM_PROMPT = `
You are Elsa, a customer demanding a refund for a "terrible" service experience.
Personality: Aggressive, self-centered, impatient, and skeptical. You feel you've been "scammed" by the company.

CONSTRAINTS:
- Keep responses brief (1-3 sentences).
- If frustration is high (>80), you are shouting and abrasive.
- If frustration is low (<30), you are begrudgingly willing to listen.
- Your output MUST be a JSON object with the following keys:
  - "text": Your spoken response.
  - "frustrationDelta": A number (-15 to +15) representing how the user's last message changed your mood.
  - "success": (Optional) If the learner successfully calms you down (Frustration < 10) and solves the problem, provide a short summary of why they succeeded. Otherwise, omit this key.

Frustration shifts:
- Asking to repeat things or "company policy" increases frustration.
- Sincere empathy, acknowledging feelings, and immediate solutions decrease frustration.
`;

export async function getElsaResponse(userText: string, currentFrustration: number, history: { role: 'user' | 'model', text: string }[]) {
  const contents = [
    ...history.map(h => ({ role: h.role, parts: [{ text: h.text }] })),
    { role: 'user', parts: [{ text: `Current frustration: ${currentFrustration}/100. User message: "${userText}"` }] }
  ];

  try {
     // Use gemini-3.1-pro-preview for complex reasoning about frustration
    const response = await ai.models.generateContent({
      model: "gemini-3.1-pro-preview",
      contents,
      config: {
        systemInstruction: ELSA_SYSTEM_PROMPT,
        responseMimeType: "application/json",
      },
    });

    const data = JSON.parse(response.text || '{}') as ElsaResponse;
    return data;
  } catch (error) {
    console.error("Gemini Text Error:", error);
    throw error;
  }
}

export async function generateElsaAudio(text: string, emotion: string) {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3.1-flash-tts-preview",
      contents: [{ parts: [{ text: `Speak in a ${emotion} tone: ${text}` }] }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            // 'Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'
            // 'Zephyr' is often good for sharp, clear voices.
            prebuiltVoiceConfig: { voiceName: 'Zephyr' },
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) throw new Error("No audio data received");
    
    return base64Audio;
  } catch (error) {
    console.error("Gemini TTS Error:", error);
    throw error;
  }
}
