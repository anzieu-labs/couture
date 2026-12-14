import { convertToModelMessages, createUIMessageStreamResponse, streamText, toUIMessageStream, type UIMessage } from "ai";
import { admit } from "@/lib/ai/guard";
import { imageIdOf, IMAGES_PER_MESSAGE, IMAGES_PER_REQUEST, readImage } from "@/lib/ai/images";
import { assistantPrompt, assistantTools, STATE_MAX } from "@/lib/assistant/tools";

/**
 * The workshop's assistant (lib/assistant/tools.ts): the conversation and the workshop's state
 * come in, the model's answer goes out as a stream — text, and calls to tools the page runs
 * itself. Through the Vercel AI Gateway, like the drawing of patterns (app/api/pattern), and on
 * the same budget; ASSISTANT_MODEL names another model of the gateway.
 */
const MODEL = process.env.ASSISTANT_MODEL ?? "google/gemini-2.5-flash";
/** Messages of the conversation the model is given: the page sends the latest (useAssistant.ts), and no more are read. */
const MESSAGES_MAX = 40;
/** The most the user may write in one message (characters): a request, not a document to read. */
export const MESSAGE_MAX = 2000;
/** The most the conversation sent may weigh (characters of JSON, the workshop's state aside). */
const CONVERSATION_MAX = 120_000;
/** The most one answer may hold (tokens): a sentence or two, and tool calls. */
const OUTPUT_MAX = 2048;

export const maxDuration = 60;

/** The HTTP status the gateway answered with, when the error (or the one it wraps) carries one. */
function statusOf(error: unknown): number | undefined {
  for (let e = error, depth = 0; e && typeof e === "object" && depth < 4; depth++) {
    const { statusCode, lastError, cause } = e as { statusCode?: unknown; lastError?: unknown; cause?: unknown };
    if (typeof statusCode === "number") return statusCode;
    e = lastError ?? cause;
  }
  return undefined;
}

/** What the user wrote in a message of the conversation. */
const written = (message: unknown) =>
  message && typeof message === "object" && (message as UIMessage).role === "user" && Array.isArray((message as UIMessage).parts)
    ? (message as UIMessage).parts.reduce((n, p) => n + (p.type === "text" ? p.text.length : 0), 0)
    : 0;

export async function POST(request: Request) {
  const admitted = await admit(request, "assistant");
  // The page reads the reason from the body (useAssistant.ts ERRORS).
  if (!admitted.ok) return new Response(admitted.code, { status: admitted.status });
  // A request refused here costs nothing: the reckoning made at admission is given back.
  const refuse = (code: string, status: number) => {
    void admitted.spent(0);
    return new Response(code, { status });
  };
  const { messages, state } = (admitted.body ?? {}) as { messages?: unknown; state?: unknown };
  if (!Array.isArray(messages) || !messages.length || messages.length > MESSAGES_MAX || !state || typeof state !== "object" || JSON.stringify(state).length > STATE_MAX)
    return refuse("unreadable", 400);
  // Every message an object with its parts, each part an object with a type (a file: a media type and a URL).
  const wellFormed = (m: unknown): m is UIMessage =>
    !!m && typeof m === "object" && Array.isArray((m as UIMessage).parts) &&
    (m as UIMessage).parts.every((p) => !!p && typeof p === "object" && typeof p.type === "string" && (p.type !== "file" || (typeof p.mediaType === "string" && typeof p.url === "string")));
  if (!messages.every(wellFormed)) return refuse("unreadable", 400);
  // The conversation as a whole is the page's own (tool calls and their results included): a few dozen kB, not a document.
  if (JSON.stringify(messages).length > CONVERSATION_MAX) return refuse("toolarge", 413);
  if (messages.some((m) => written(m) > MESSAGE_MAX)) return refuse("toolong", 413);
  // Only messages and their text, tool calls and their results, and the user's own pictures (app/api/assistant/images): no other file, nothing else the model would read.
  const isImage = (p: UIMessage["parts"][number], m: UIMessage) => p.type === "file" && m.role === "user" && p.mediaType.startsWith("image/") && imageIdOf(p.url) !== null;
  if (messages.some((m) => m.parts.some((p) => p.type !== "text" && p.type !== "step-start" && !p.type.startsWith("tool-") && !isImage(p, m)))) return refuse("unreadable", 400);
  if (messages.some((m) => m.parts.filter((p) => p.type === "file").length > IMAGES_PER_MESSAGE)) return refuse("toomanyimages", 413);

  // The pictures the model sees: the latest ones, read from the person's own images (an older one is told as a word).
  let left = IMAGES_PER_REQUEST;
  const shown: UIMessage[] = [];
  for (const m of [...(messages as UIMessage[])].reverse()) {
    const parts: UIMessage["parts"] = [];
    for (const p of m.parts) {
      if (p.type !== "file") {
        parts.push(p);
        continue;
      }
      const id = imageIdOf(p.url);
      const image = id && left > 0 ? await readImage(admitted.user.sub, id) : null;
      if (image) {
        left--;
        parts.push({ ...p, url: `data:${image.mediaType};base64,${Buffer.from(image.data).toString("base64")}` });
      } else parts.push({ type: "text", text: "[an image the user sent earlier]" });
    }
    shown.unshift({ ...m, parts });
  }

  let conversation;
  try {
    conversation = await convertToModelMessages(shown);
  } catch {
    return refuse("unreadable", 400);
  }
  const result = streamText({
    model: MODEL,
    system: assistantPrompt(state),
    messages: conversation,
    tools: assistantTools,
    maxOutputTokens: OUTPUT_MAX,
    onEnd: ({ totalUsage }) => admitted.spent(totalUsage.totalTokens ?? 0),
  });
  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      sendReasoning: false,
      // What the page shows when the model cannot be reached (no detail of the failure leaves the server).
      onError: (error) => {
        console.error("assistant:", error);
        const status = statusOf(error);
        return status === 402 ? "budget" : status === 429 ? "busy" : "unreachable";
      },
    }),
  });
}
