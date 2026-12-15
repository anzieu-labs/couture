"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type FileUIPart, isTextUIPart, isToolUIPart, lastAssistantMessageIsCompleteWithToolCalls, type UIMessage } from "ai";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { accountDocument, accountStatus, onAccount, saveDocument } from "@/lib/account/client";
import { setSketches } from "@/lib/assistant/sketches";
import { renamed, shrinkImage, SKETCH } from "@/lib/images/shrink";
import { messages, tr } from "@/lib/i18n";
import { assistantInputs, type AssistantInput, type AssistantState, type AssistantTool } from "@/lib/assistant/tools";
import { useLanguage } from "./useT";

/** What each tool of the assistant does in the page: returns what was done (told to the model), or throws with why not. */
export type AssistantHandlers = { [T in AssistantTool]: (input: AssistantInput<T>) => unknown };

/** A conversation as it is kept: named after what the user first asked. */
export interface Conversation {
  id: string;
  title: string;
  /** When it was last added to (ms since the epoch). */
  updatedAt: number;
  messages: UIMessage[];
}

/**
 * The conversations are the assistant's memory, kept on the signed-in person's account
 * (lib/account/client.ts; for the visit only for someone not signed in): the one under way is
 * there again when the page is opened again, and the earlier ones can be taken up from the history. `CONVERSATIONS` of them
 * are kept, the oldest forgotten first, `KEPT` messages each; the model is given the last `SENT`.
 */
const CONVERSATIONS = 30;
const KEPT = 120;
const SENT = 30;
const TITLE = 60;

interface Archive {
  conversations: Conversation[];
  /** The conversation under way: one of them, or a new one not kept yet. */
  current: string;
}

const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `c${Date.now()}${Math.random().toString(36).slice(2)}`);
/** Before the storage is read (on the server, and for the first render in the browser). */
const EMPTY: Archive = { conversations: [], current: "" };

/** The conversations kept, as a store React reads (useSyncExternalStore): read from the account once, written back at each change. */
const archive = (() => {
  let state: Archive | null = null;
  const listeners = new Set<() => void>();
  const read = (): Archive => {
    if (state) return state;
    let kept: Conversation[] = [], current = "";
    const stored = accountDocument("assistant") as Partial<Archive> | null | undefined;
    if (Array.isArray(stored?.conversations))
      kept = stored.conversations.filter((c) => c && typeof c.id === "string" && typeof c.title === "string" && typeof c.updatedAt === "number" && Array.isArray(c.messages) && c.messages.length > 0);
    if (typeof stored?.current === "string") current = stored.current;
    return (state = { conversations: kept, current: current || newId() });
  };
  const write = (next: Archive) => {
    state = next;
    saveDocument("assistant", next);
    for (const listener of listeners) listener();
  };
  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      // The account read: its conversations replace the visit's.
      const off = onAccount(() => {
        state = null;
        listener();
      });
      return () => {
        listeners.delete(listener);
        off();
      };
    },
    read,
    /** The conversation under way, as it stands: added to the history, or brought up to date in it. */
    keep(messages: UIMessage[]) {
      // Only a signed-in person has a history: it is theirs, in the database.
      if (accountStatus() !== "signed-in") return;
      const { conversations, current } = read();
      // Taken up again and not added to: it stays where it is in the history.
      const was = conversations.find((c) => c.id === current);
      if (was && was.messages.length === messages.length && JSON.stringify(was.messages[was.messages.length - 1]) === JSON.stringify(messages[messages.length - 1])) return;
      const first = messages.find((m) => m.role === "user")?.parts.filter(isTextUIPart).map((p) => p.text).join(" ").trim() ?? "";
      const title = first.length > TITLE ? `${first.slice(0, TITLE - 1).trimEnd()}…` : first || tr(T).conversation;
      const kept: Conversation = { id: current, title, updatedAt: Date.now(), messages: messages.slice(-KEPT) };
      write({ current, conversations: [kept, ...conversations.filter((c) => c.id !== current)].slice(0, CONVERSATIONS) });
    },
    /** Another conversation under way: one of the history, or (no id) a new one. */
    open(id?: string) {
      write({ ...read(), current: id ?? newId() });
    },
    forget(id: string) {
      const { conversations, current } = read();
      write({ conversations: conversations.filter((c) => c.id !== id), current: id === current ? newId() : current });
    },
  };
})();

/** Messages as they can be sent or stored: a tool call left without its result (the page was closed meanwhile) is dropped. */
function settled(messages: UIMessage[]): UIMessage[] {
  return messages
    .map((m) => ({ ...m, parts: m.parts.filter((p) => !isToolUIPart(p) || p.state === "output-available" || p.state === "output-error") }))
    .filter((m) => m.parts.length > 0);
}

/** While a turn is under way its last message holds the calls just answered: only what came before is checked. */
function settledForRequest(messages: UIMessage[]): UIMessage[] {
  return [...settled(messages.slice(0, -1)), ...messages.slice(-1)];
}

/** The end of the conversation, from one of the user's messages on. */
function recent(messages: UIMessage[]): UIMessage[] {
  const last = messages.slice(-SENT);
  const from = last.findIndex((m) => m.role === "user");
  return from > 0 ? last.slice(from) : last;
}

/**
 * How messages leave for the model: the end of the conversation, with where the workshop stands
 * at that moment — asked of the page (there is one workshop a page) each time, the answers to
 * tool calls included, which leave on their own.
 */
const workshop: { state: (() => AssistantState) | null } = { state: null };
const transport = new DefaultChatTransport({
  api: "/api/assistant",
  prepareSendMessagesRequest: ({ messages }) => ({ body: { messages: recent(settledForRequest(messages)), state: workshop.state?.() } }),
});

/** Why a message got no answer (app/api/assistant, lib/ai/guard.ts), by the code the server answered; and the page's other words. */
const T = messages({
  fr: {
    errors: {
      budget: "Le budget mensuel de l'assistant est épuisé : il revient le mois prochain.",
      busy: "Trop de demandes à la fois. Réessayez dans une minute.",
      signin: "Connectez-vous pour parler à l'assistant.",
      quota: "Vous avez atteint la limite d'IA du jour. Elle revient demain.",
      closed: "L'IA de l'atelier a atteint sa limite du jour. Elle revient demain.",
      toolong: "Ce message est trop long : dites-le en moins de 2 000 caractères.",
      toolarge: "La conversation est trop longue : commencez-en une nouvelle.",
      unreadable: "Ce message n'a pas pu être lu. Commencez une nouvelle conversation.",
      toomanyimages: "Trois images au plus par message.",
      imagetoolarge: "Cette image reste trop lourde, même réduite : essayez-en une plus simple.",
      imagetype: "Envoyez une image PNG, JPEG ou WebP.",
      imageupload: "L'image n'a pas pu être envoyée. Réessayez dans un instant.",
    } as Record<string, string>,
    failed: "L'assistant n'a pas répondu. Réessayez dans un instant.",
    silent: "L'assistant n'a rien répondu. Renvoyez votre message, ou dites-le autrement.",
    unreadableCall: "Cette demande n'a pas pu être lue.",
    notDone: "Cela n'a pas pu être fait.",
    conversation: "Conversation",
  },
  en: {
    errors: {
      budget: "The assistant's monthly budget is used up: it comes back next month.",
      busy: "Too many requests at once. Try again in a minute.",
      signin: "Sign in to talk to the assistant.",
      quota: "You have reached today's AI limit. It comes back tomorrow.",
      closed: "The workshop's AI has reached its limit for today. It comes back tomorrow.",
      toolong: "This message is too long: say it in fewer than 2,000 characters.",
      toolarge: "The conversation is too long: start a new one.",
      unreadable: "This message could not be read. Start a new conversation.",
      toomanyimages: "Three images at most per message.",
      imagetoolarge: "This image is still too heavy, even reduced: try a simpler one.",
      imagetype: "Send a PNG, JPEG or WebP image.",
      imageupload: "The image could not be sent. Try again in a moment.",
    },
    failed: "The assistant did not answer. Try again in a moment.",
    silent: "The assistant gave no answer. Send your message again, or say it another way.",
    unreadableCall: "This request could not be read.",
    notDone: "This could not be done.",
    conversation: "Conversation",
  },
  es: {
    errors: {
      budget: "El presupuesto mensual del asistente se ha agotado: vuelve el mes que viene.",
      busy: "Demasiadas solicitudes a la vez. Vuelve a intentarlo dentro de un minuto.",
      signin: "Inicia sesión para hablar con el asistente.",
      quota: "Has alcanzado el límite de IA de hoy. Vuelve mañana.",
      closed: "La IA del taller ha alcanzado su límite de hoy. Vuelve mañana.",
      toolong: "Este mensaje es demasiado largo: dilo en menos de 2000 caracteres.",
      toolarge: "La conversación es demasiado larga: empieza una nueva.",
      unreadable: "No se pudo leer este mensaje. Empieza una nueva conversación.",
      toomanyimages: "Tres imágenes como máximo por mensaje.",
      imagetoolarge: "Esta imagen sigue pesando demasiado, incluso reducida: prueba con una más sencilla.",
      imagetype: "Envía una imagen PNG, JPEG o WebP.",
      imageupload: "No se pudo enviar la imagen. Vuelve a intentarlo en un momento.",
    },
    failed: "El asistente no ha respondido. Vuelve a intentarlo en un momento.",
    silent: "El asistente no ha respondido nada. Vuelve a enviar tu mensaje o dilo de otra forma.",
    unreadableCall: "No se pudo leer esta solicitud.",
    notDone: "No se ha podido hacer.",
    conversation: "Conversación",
  },
  de: {
    errors: {
      budget: "Das Monatsbudget des Assistenten ist aufgebraucht: Er ist nächsten Monat wieder da.",
      busy: "Zu viele Anfragen auf einmal. Versuchen Sie es in einer Minute erneut.",
      signin: "Melden Sie sich an, um mit dem Assistenten zu sprechen.",
      quota: "Sie haben das heutige KI-Limit erreicht. Morgen geht es weiter.",
      closed: "Die KI des Ateliers hat ihr Limit für heute erreicht. Morgen geht es weiter.",
      toolong: "Diese Nachricht ist zu lang: Fassen Sie sie in weniger als 2.000 Zeichen.",
      toolarge: "Die Unterhaltung ist zu lang: Beginnen Sie eine neue.",
      unreadable: "Diese Nachricht konnte nicht gelesen werden. Beginnen Sie eine neue Unterhaltung.",
      toomanyimages: "Höchstens drei Bilder pro Nachricht.",
      imagetoolarge: "Dieses Bild ist selbst verkleinert noch zu schwer: Versuchen Sie ein einfacheres.",
      imagetype: "Senden Sie ein PNG-, JPEG- oder WebP-Bild.",
      imageupload: "Das Bild konnte nicht gesendet werden. Versuchen Sie es gleich noch einmal.",
    },
    failed: "Der Assistent hat nicht geantwortet. Versuchen Sie es gleich noch einmal.",
    silent: "Der Assistent hat keine Antwort gegeben. Senden Sie Ihre Nachricht erneut oder formulieren Sie sie anders.",
    unreadableCall: "Diese Anfrage konnte nicht gelesen werden.",
    notDone: "Das ließ sich nicht ausführen.",
    conversation: "Unterhaltung",
  },
});

/**
 * Time left to the page between two tools of the same answer (ms): "wear the cape and take
 * its hood off" is two calls, and the second must find the cape worn — the page has to render
 * what the first one set before the next one reads it.
 */
const BETWEEN_TOOLS = 80;

/**
 * The workshop's assistant (lib/assistant/tools.ts) in the page: the conversation with the
 * model, whose tool calls are run here by `handlers`, one after the other, and answered with
 * what they did. `state` tells where the workshop stands; it is read when a message leaves.
 */
/** Pictures a message may carry (the route reads no more: lib/ai/images.ts). */
export const IMAGES_MAX = 3;

export function useAssistant(handlers: AssistantHandlers, state: () => AssistantState) {
  const language = useLanguage();
  // Why the pictures of a message could not be sent (a key of ERRORS).
  const [uploadError, setUploadError] = useState<string | null>(null);
  const live = useRef(handlers);
  useEffect(() => {
    live.current = handlers;
    workshop.state = state;
  });
  /** The tool calls being run, in the order they came. */
  const queue = useRef<Promise<void>>(Promise.resolve());

  const { messages, status, error, sendMessage, addToolOutput, setMessages, stop, clearError } = useChat({
    transport,
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls,
    onToolCall({ toolCall }) {
      if (toolCall.dynamic) return;
      const tool = toolCall.toolName as AssistantTool;
      const fail = (errorText: string) => addToolOutput({ tool, toolCallId: toolCall.toolCallId, state: "output-error", errorText });
      const input = assistantInputs[tool]?.safeParse(toolCall.input);
      if (!input?.success) return void fail(tr(T).unreadableCall);
      // Not awaited: the chat waits for this very callback to hand it the output (AI SDK: chatbot tool usage).
      queue.current = queue.current.then(async () => {
        try {
          // The handler of now: the one that sees what the tools before it have set.
          const run = live.current[tool] as (input: unknown) => unknown;
          addToolOutput({ tool, toolCallId: toolCall.toolCallId, output: (await run(input.data)) ?? "fait" });
        } catch (e) {
          fail(e instanceof Error ? e.message : tr(T).notDone);
        }
        await new Promise((resolve) => setTimeout(resolve, BETWEEN_TOOLS));
      });
    },
  });

  const { conversations, current } = useSyncExternalStore(archive.subscribe, archive.read, () => EMPTY);
  // The conversation under way is kept once a turn is over, and read back when the page opens
  // or another one is taken up. An empty one is not kept: the history holds what was said.
  const shown = useRef("");
  useEffect(() => {
    if (shown.current !== current || status !== "ready" || !messages.length) return;
    archive.keep(settled(messages));
  }, [status, messages, current]);
  useEffect(() => {
    if (!current || shown.current === current) return;
    shown.current = current;
    setMessages(settled(archive.read().conversations.find((c) => c.id === current)?.messages ?? []));
  }, [current, setMessages]);

  const last = messages[messages.length - 1];
  // A tool at work (a garment being redrawn takes a minute): the answer is not over.
  const working = last?.role === "assistant" && last.parts.some((p) => isToolUIPart(p) && p.state !== "output-available" && p.state !== "output-error");
  const busy = status === "submitted" || status === "streaming" || working;
  const take = (id?: string) => {
    void stop();
    clearError();
    archive.open(id);
  };
  return {
    messages,
    busy,
    /** A tool is being run in the page (the model is waiting for it). */
    working,
    /** Why the last message got no answer, in words for the user. */
    error: uploadError
      ? T[language].errors[uploadError]
      : error
      ? (T[language].errors[error.message.trim()] ?? T[language].failed)
      : // The model sometimes answers nothing at all: said, rather than left as a silence.
        status === "ready" && last?.role === "user"
        ? T[language].silent
        : null,
    /**
     * A message to the assistant, with pictures (a sketch to draw from): they are kept with the
     * person's images first (app/api/assistant/images), and the conversation names them by URL.
     * Resolves false when a picture could not be sent (`error` then says why).
     */
    send: async (text: string, images: File[] = []): Promise<boolean> => {
      if ((!text.trim() && !images.length) || busy) return false;
      clearError();
      setUploadError(null);
      const files: FileUIPart[] = [];
      for (const original of images.slice(0, IMAGES_MAX)) {
        // Made light first: at most what the model reads, in WebP (lib/images/shrink.ts).
        const image = await shrinkImage(original, SKETCH);
        const r = await fetch("/api/assistant/images", { method: "POST", headers: { "content-type": image.type }, body: image }).catch(() => null);
        const sent = (await r?.json().catch(() => null)) as { url?: string; error?: string } | null;
        if (!r?.ok || !sent?.url) {
          setUploadError(sent?.error === "toolarge" ? "imagetoolarge" : sent?.error === "type" ? "imagetype" : sent?.error === "signin" ? "signin" : "imageupload");
          return false;
        }
        files.push({ type: "file", mediaType: image.type, filename: renamed(original.name, image), url: sent.url });
      }
      setSketches(files.map((f) => f.url));
      void sendMessage({ text: text.trim(), ...(files.length && { files }) });
      return true;
    },
    stop,
    /** The conversations kept, the latest first, and the one under way. */
    conversations,
    current,
    /** A new conversation: the one under way stays in the history. */
    clear: () => take(),
    /** A conversation of the history taken up again. */
    open: (id: string) => take(id),
    /** A conversation forgotten for good. */
    forget: (id: string) => {
      if (id === current) void stop();
      archive.forget(id);
    },
  };
}

export type Assistant = ReturnType<typeof useAssistant>;
