import OpenAI from "openai";

declare global {
  // eslint-disable-next-line no-var
  var __openrouterClient: OpenAI | undefined;
}

function getClient(): OpenAI {
  if (!global.__openrouterClient) {
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
      throw new Error("OPENROUTER_API_KEY is not set in the environment.");
    }
    global.__openrouterClient = new OpenAI({
      apiKey,
      baseURL: "https://openrouter.ai/api/v1",
      defaultHeaders: {
        "HTTP-Referer":
          process.env.OPENROUTER_SITE_URL || "https://adenhancer.local",
        "X-Title": process.env.OPENROUTER_APP_NAME || "AdEnhancer",
      },
    });
  }
  return global.__openrouterClient;
}

export const openrouter = new Proxy({} as OpenAI, {
  get(_target, prop, receiver) {
    const client = getClient();
    const value = Reflect.get(client, prop, receiver);
    return typeof value === "function" ? value.bind(client) : value;
  },
});

export const MODEL_ID = process.env.OPENROUTER_MODEL || "openai/gpt-4o-mini";
