import { task } from "@trigger.dev/sdk/v3";

export const runLlmNode = task({
  id: "run-llm-node",
  run: async (payload: { model: string, systemPrompt?: string, userMessage: string, imageUrls?: string[] }) => {
    const messages: any[] = [
      { role: "system", content: payload.systemPrompt || "You are a helpful assistant." },
    ];

    let userContent = payload.userMessage;

    // Append image context if provided
    if (payload.imageUrls && payload.imageUrls.length > 0) {
      const validUrls = payload.imageUrls.filter(Boolean);
      if (validUrls.length > 0) {
        userContent += `\n\n[Images provided: ${validUrls.join(', ')}]`;
      }
    }

    messages.push({ role: "user", content: userContent });

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${process.env.GROQ_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: payload.model || "llama-3.1-8b-instant",
        messages,
      })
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
