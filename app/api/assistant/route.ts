import { convertToModelMessages, createUIMessageStreamResponse, streamText, toUIMessageStream, type UIMessage } from "ai";
import { admit } from "@/lib/ai/guard";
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
  const { messages, state } = (admitted.body ?? {}) as { messages?: unknown; state?: unknown };
  if (!Array.isArray(messages) || !messages.length || messages.length > MESSAGES_MAX || !state || typeof state !== "object" || JSON.stringify(state).length > STATE_MAX)
    return new Response("unreadable", { status: 400 });
  if (messages.some((m) => written(m) > MESSAGE_MAX)) return new Response("toolong", { status: 413 });
  // Only messages and their text, tool calls and their results: no file, no image, nothing else the model would read.
  if (messages.some((m) => (m as UIMessage).parts?.some((p) => p.type !== "text" && p.type !== "step-start" && !p.type.startsWith("tool-"))))
    return new Response("unreadable", { status: 400 });

  let conversation;
  try {
    conversation = await convertToModelMessages(messages as UIMessage[]);
  } catch {
    return new Response("unreadable", { status: 400 });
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
