import { task } from "@trigger.dev/sdk/v3";

// Vision-capable models that support image_url content blocks
const VISION_MODELS = new Set([
  "meta-llama/llama-4-scout-17b-16e-instruct",
  "meta-llama/llama-4-maverick-17b-128e-instruct",
]);

export const runLlmNode = task({
  id: "run-llm-node",
  run: async (payload: { model: string, systemPrompt?: string, userMessage: string, imageUrls?: string[] }) => {
    const messages: any[] = [
      { role: "system", content: payload.systemPrompt || "You are a helpful assistant." },
    ];

    const validUrls = (payload.imageUrls ?? []).filter(Boolean);
    const isVisionModel = VISION_MODELS.has(payload.model);

    if (isVisionModel && validUrls.length > 0) {
      // Use OpenAI vision content-array format so the model actually SEES the images
      const contentParts: any[] = [];

      if (payload.userMessage) {
        contentParts.push({ type: "text", text: payload.userMessage });
      }

      for (const url of validUrls) {
        contentParts.push({
          type: "image_url",
          image_url: { url },
        });
      }

      messages.push({ role: "user", content: contentParts });
    } else {
      // Text-only models: mention URLs in plain text (they can't see images)
      let userContent = payload.userMessage;
      if (validUrls.length > 0) {
        userContent += `\n\n[Image URLs: ${validUrls.join(", ")}]`;
      }
      messages.push({ role: "user", content: userContent });
    }

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${process.env.GROQ_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: payload.model || "llama-3.1-8b-instant",
        messages,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Groq API Error (${response.status}): ${errorText}`);
    }

    const resData = await response.json();
    const responseText = resData.choices[0].message.content;

    return { output: responseText };
  },
});
