import { task } from "@trigger.dev/sdk/v3";
import { GoogleGenerativeAI } from "@google/generative-ai";

export const runLlmNode = task({
  id: "run-llm-node",
  run: async (payload: { model: string, systemPrompt?: string, userMessage: string, imageUrls?: string[] }) => {
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');
    const model = genAI.getGenerativeModel({ 
      model: payload.model,
      systemInstruction: payload.systemPrompt ? { parts: [{ text: payload.systemPrompt }], role: "system" } : undefined
    });

    const contentParts: any[] = [{ text: payload.userMessage }];

    if (payload.imageUrls && payload.imageUrls.length > 0) {
      for (const url of payload.imageUrls) {
        if (!url) continue;
        try {
          const response = await fetch(url);
          const arrayBuffer = await response.arrayBuffer();
          const buffer = Buffer.from(arrayBuffer);
          const mimeType = response.headers.get("content-type") || "image/jpeg";
          
          contentParts.push({
            inlineData: {
              data: buffer.toString("base64"),
              mimeType
            }
          });
        } catch (err) {
          console.error("Failed to fetch image", url, err);
        }
      }
    }

    const result = await model.generateContent({ contents: [{ role: "user", parts: contentParts }] });
    const responseText = result.response.text();

    return { output: responseText };
  },
});
