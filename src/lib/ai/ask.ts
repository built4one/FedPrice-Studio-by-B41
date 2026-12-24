import "server-only";
import { createGateway, gateway } from "@ai-sdk/gateway";
import { generateText, type LanguageModel } from "ai";
import { z } from "zod";

/** AI is off until someone chooses a model and gives the app a way to pay for it. Nothing else depends on it. */
export const aiReady = () => Boolean(process.env.MODEL_READ && (process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN || process.env.VERCEL));

export class AiUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiUnavailableError";
  }
}

const readModel = (): LanguageModel => (process.env.AI_GATEWAY_API_KEY ? createGateway({ apiKey: process.env.AI_GATEWAY_API_KEY }) : gateway)(process.env.MODEL_READ!);

function explain(e: unknown): AiUnavailableError {
  const status = Number((e as { statusCode?: number })?.statusCode ?? 0);
  const message = e instanceof Error ? e.message : String(e);
  // The person sees a plain sentence. Whoever runs the site needs the real reason.
  console.error("AI request failed", status || "", message.slice(0, 500));
  if (status === 401 || /api key|unauthenticated|authentication/i.test(message)) return new AiUnavailableError("The AI service did not accept this site's key. Everything else still works.");
  if (status === 402 || status === 403 || /credit|insufficient|free tier/i.test(message)) return new AiUnavailableError("The AI service has no credits left. Everything else still works.");
  if (status === 413 || /too long|context (window|length)|maximum context/i.test(message)) return new AiUnavailableError("These files are too long to read in one pass. Use only the scope, pricing and evaluation sections.");
  if (/abort|timeout/i.test(message)) return new AiUnavailableError("The AI service took too long. Try again, or use fewer files.");
  return new AiUnavailableError("The AI service did not answer. Try again in a minute. Everything else still works.");
}

function parseObject(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("No JSON object in the reply.");
  return JSON.parse(text.slice(start, end + 1));
}

/** Asks for JSON, checks it against the schema, and gives the model one chance to repair a bad reply. */
export async function askJson<T extends z.ZodType>(o: { schema: T; system: string; prompt: string; model?: LanguageModel }): Promise<z.infer<T>> {
  const shape = JSON.stringify(z.toJSONSchema(o.schema, { unrepresentable: "any", io: "input" }));
  const messages: NonNullable<Parameters<typeof generateText>[0]["messages"]> = [{ role: "user", content: o.prompt }];
  let problem = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    let text: string;
    try {
      const r = await generateText({
        model: o.model ?? readModel(),
        instructions: `${o.system}\n\nReply with one JSON object and nothing else. It must match this JSON Schema:\n${shape}`,
        messages,
        maxOutputTokens: 24_000,
        maxRetries: 2,
        abortSignal: AbortSignal.timeout(240_000),
      });
      text = r.text;
    } catch (e) {
      throw explain(e);
    }
    try {
      return o.schema.parse(parseObject(text));
    } catch (e) {
      problem = e instanceof z.ZodError ? z.prettifyError(e).slice(0, 3000) : e instanceof Error ? e.message : "Invalid JSON";
      messages.push({ role: "assistant", content: text }, { role: "user", content: `That reply did not match the schema:\n${problem}\nSend the complete corrected JSON object.` });
    }
  }
  throw new AiUnavailableError("The AI reply could not be used. Try again, or fill this in by hand.");
}
