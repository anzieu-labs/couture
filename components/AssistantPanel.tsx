"use client";

import { getToolName, isFileUIPart, isTextUIPart, isToolUIPart } from "ai";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useAccount } from "@/lib/account/client";
import { callLabel } from "@/lib/assistant/tools";
import { LOCALE, messages, plural } from "@/lib/i18n";
import { SignInButton } from "./AccountButton";
import { IMAGES_MAX, type Assistant } from "./hooks/useAssistant";
import { useLanguage, useT } from "./hooks/useT";
import { Gloss } from "./Term";
import { drawingProgress, subscribeDrawingProgress } from "@/lib/pattern/drawingProgress";
import type { StreamedPiece } from "@/app/api/pattern/route";

interface Props {
  assistant: Assistant;
  onClose: () => void;
}

const T = messages({
  fr: {
    /** What to ask, shown while the conversation is empty. */
    ideas: ["Rends-le plus grand et plus mince", "Passe-le en lin, couleur sauge", "Mets-lui une robe et fais-le marcher", "Dessine un sweat à capuche ample"],
    title: "Assistant",
    subtitle: "Règle le mannequin, le tissu et le vêtement pour vous.",
    historyTitle: "Vos conversations précédentes",
    history: "Historique",
    newTitle: "Commencer une autre conversation : celle-ci reste dans l'historique",
    new: "Nouvelle",
    fold: "Replier l'assistant",
    foldShort: "Replier",
    kept: "Vos conversations, la plus récente d'abord.",
    messages: (n: number) => `${n} ${plural(n, "message", "messages")}`,
    current: " · en cours",
    forget: (title: string) => `Oublier la conversation « ${title} »`,
    forgetShort: "Oublier cette conversation",
    none: "Aucune conversation gardée.",
    log: "Conversation avec l'assistant",
    intro: "Dites ce que vous voulez voir : la stature ou la corpulence du mannequin, sa pose, le tissu, le vêtement et ses réglages. L'assistant ne parle que de couture.",
    introSaved: "Vos conversations sont enregistrées sur votre compte.",
    signIn: "Connectez-vous pour parler à l'assistant : il règle le mannequin, le tissu et le vêtement pour vous, et dessine des patrons. Il est réservé aux personnes connectées, dans une limite quotidienne.",
    working: "L'assistant travaille sur le vêtement…",
    thinking: "L'assistant réfléchit…",
    arriving: (n: number) => `Le patron arrive : ${n} pièce${n > 1 ? "s" : ""}`,
    again: "deuxième essai",
    placeholder: "Demander un réglage…",
    message: "Message à l'assistant",
    stop: "Arrêter",
    send: "Envoyer",
    attach: "Joindre une image (un croquis à reproduire, 3 au plus)",
    removeImage: (name: string) => `Retirer l'image ${name}`,
    sketch: "Croquis",
  },
  en: {
    ideas: ["Make them taller and slimmer", "Switch to linen, sage colour", "Put a dress on them and make them walk", "Draw a loose hoodie"],
    title: "Assistant",
    subtitle: "Sets the mannequin, the fabric and the garment for you.",
    historyTitle: "Your previous conversations",
    history: "History",
    newTitle: "Start another conversation: this one stays in the history",
    new: "New",
    fold: "Fold the assistant away",
    foldShort: "Fold",
    kept: "Your conversations, most recent first.",
    messages: (n: number) => `${n} ${plural(n, "message", "messages")}`,
    current: " · current",
    forget: (title: string) => `Forget the conversation “${title}”`,
    forgetShort: "Forget this conversation",
    none: "No conversation kept.",
    log: "Conversation with the assistant",
    intro: "Say what you want to see: the mannequin's height or build, its pose, the fabric, the garment and its settings. The assistant only talks about sewing.",
    introSaved: "Your conversations are saved to your account.",
    signIn: "Sign in to talk to the assistant: it sets the mannequin, the fabric and the garment for you, and draws patterns. It is for signed-in people only, within a daily limit.",
    working: "The assistant is working on the garment…",
    thinking: "The assistant is thinking…",
    arriving: (n: number) => `The pattern is coming: ${n} piece${n > 1 ? "s" : ""}`,
    again: "second try",
    placeholder: "Ask for a change…",
    message: "Message to the assistant",
    stop: "Stop",
    send: "Send",
    attach: "Attach an image (a sketch to reproduce, 3 at most)",
    removeImage: (name: string) => `Remove the image ${name}`,
    sketch: "Sketch",
  },
  es: {
    ideas: ["Hazlo más alto y más delgado", "Pásalo a lino, color salvia", "Ponle un vestido y hazlo caminar", "Dibuja una sudadera con capucha holgada"],
    title: "Asistente",
    subtitle: "Ajusta el maniquí, la tela y la prenda por ti.",
    historyTitle: "Tus conversaciones anteriores",
    history: "Historial",
    newTitle: "Empezar otra conversación: esta se queda en el historial",
    new: "Nueva",
    fold: "Plegar el asistente",
    foldShort: "Plegar",
    kept: "Tus conversaciones, la más reciente primero.",
    messages: (n: number) => `${n} ${plural(n, "mensaje", "mensajes")}`,
    current: " · en curso",
    forget: (title: string) => `Olvidar la conversación «${title}»`,
    forgetShort: "Olvidar esta conversación",
    none: "Ninguna conversación guardada.",
    log: "Conversación con el asistente",
    intro: "Di lo que quieres ver: la estatura o la complexión del maniquí, su pose, la tela, la prenda y sus ajustes. El asistente solo habla de costura.",
    introSaved: "Tus conversaciones se guardan en tu cuenta.",
    signIn: "Inicia sesión para hablar con el asistente: ajusta el maniquí, la tela y la prenda por ti, y dibuja patrones. Está reservado a las personas conectadas, con un límite diario.",
    working: "El asistente está trabajando en la prenda…",
    thinking: "El asistente está pensando…",
    arriving: (n: number) => `El patrón está llegando: ${n} pieza${n > 1 ? "s" : ""}`,
    again: "segundo intento",
    placeholder: "Pedir un ajuste…",
    message: "Mensaje para el asistente",
    stop: "Detener",
    send: "Enviar",
    attach: "Adjuntar una imagen (un boceto que reproducir, 3 como máximo)",
    removeImage: (name: string) => `Quitar la imagen ${name}`,
    sketch: "Boceto",
  },
  de: {
    ideas: ["Mach sie größer und schlanker", "Wechsle zu Leinen in Salbeigrün", "Zieh ihr ein Kleid an und lass sie gehen", "Zeichne einen weiten Kapuzenpulli"],
    title: "Assistent",
    subtitle: "Stellt die Puppe, den Stoff und das Kleidungsstück für Sie ein.",
    historyTitle: "Ihre bisherigen Unterhaltungen",
    history: "Verlauf",
    newTitle: "Neue Unterhaltung beginnen: diese bleibt im Verlauf",
    new: "Neu",
    fold: "Assistenten einklappen",
    foldShort: "Einklappen",
    kept: "Ihre Unterhaltungen, die neuesten zuerst.",
    messages: (n: number) => `${n} ${plural(n, "Nachricht", "Nachrichten")}`,
    current: " · aktuell",
    forget: (title: string) => `Vergessen: „${title}“`,
    forgetShort: "Diese Unterhaltung vergessen",
    none: "Keine Unterhaltung gespeichert.",
    log: "Unterhaltung mit dem Assistenten",
    intro: "Sagen Sie, was Sie sehen möchten: Größe oder Statur der Puppe, ihre Pose, den Stoff, das Kleidungsstück und seine Einstellungen. Der Assistent spricht nur über das Nähen.",
    introSaved: "Ihre Unterhaltungen werden in Ihrem Konto gespeichert.",
    signIn: "Melden Sie sich an, um mit dem Assistenten zu sprechen: Er stellt Puppe, Stoff und Kleidungsstück für Sie ein und zeichnet Schnittmuster. Nur für angemeldete Personen, mit einem Tageslimit.",
    working: "Der Assistent arbeitet am Kleidungsstück…",
    thinking: "Der Assistent denkt nach…",
    arriving: (n: number) => `Das Schnittmuster kommt: ${n} Teil${n > 1 ? "e" : ""}`,
    again: "zweiter Versuch",
    placeholder: "Um eine Änderung bitten…",
    message: "Nachricht an den Assistenten",
    stop: "Stopp",
    send: "Senden",
    attach: "Bild anhängen (eine Skizze zum Nachbilden, höchstens 3)",
    removeImage: (name: string) => `Bild entfernen: ${name}`,
    sketch: "Skizze",
  },
});

/** When a conversation was last added to: the time today, else the day. */
function when(at: number, locale: string): string {
  const date = new Date(at), now = new Date();
  const today = date.toDateString() === now.toDateString();
  return today ? date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }) : date.toLocaleDateString(locale, { day: "numeric", month: "short", ...(date.getFullYear() !== now.getFullYear() && { year: "numeric" }) });
}

/**
 * The assistant's conversation (lib/assistant/tools.ts), a column kept open beside the 3D
 * view: the user's messages, the assistant's answers, and — between them — what it set in the
 * workshop, each as a line that is ticked once done. Its header opens the history: the
 * conversations kept on the account (hooks/useAssistant.ts), to take up again or to forget.
 * Only for the signed-in: someone not signed in is asked to sign in (the AI is theirs to use
 * within a daily allowance, app/api/assistant).
 */
/** Pieces side by side, a gap between them (cm): where each starts, the width of the row, its top and bottom. */
function laidOut(pieces: StreamedPiece[]) {
  const GAP = 6;
  const boxes = pieces.map((p) => {
    const xs = p.points.map((q) => q.x), ys = p.points.map((q) => q.y);
    return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
  });
  const starts = boxes.map((_, i) => boxes.slice(0, i).reduce((x, b) => x + b.maxX - b.minX + GAP, 0));
  const placed = pieces.map((p, i) => ({ ...p, at: starts[i] - boxes[i].minX, mid: starts[i] + (boxes[i].maxX - boxes[i].minX) / 2 }));
  const last = boxes.length - 1;
  return {
    placed,
    width: Math.max(1, starts[last] + boxes[last].maxX - boxes[last].minX),
    top: Math.min(...boxes.map((b) => b.minY)),
    bottom: Math.max(...boxes.map((b) => b.maxY)),
  };
}

/**
 * The pieces of the pattern being drawn, as they come (lib/pattern/drawingProgress.ts): each
 * outline as far as it is drawn, side by side at the same scale, with its name. Shown while the
 * assistant waits for the pattern maker (a minute or so).
 */
function DrawingPreview() {
  const t = useT(T);
  const progress = useSyncExternalStore(subscribeDrawingProgress, drawingProgress, () => null);
  if (!progress?.pieces.length) return null;
  const { placed, width, top, bottom } = laidOut(progress.pieces);
  const height = Math.max(1, bottom - top);
  return (
    <figure className="rounded-lg border border-line bg-white/70 px-3 py-2" aria-live="polite">
      <figcaption className="mb-1 text-[11px] text-muted">
        {t.arriving(progress.pieces.length)}
        {progress.attempt > 0 ? ` · ${t.again}` : ""}
      </figcaption>
      <svg viewBox={`-2 ${-bottom - 2} ${width + 4} ${height + 10}`} className="max-h-40 w-full" role="img" aria-label={progress.pieces.map((p) => p.name).join(", ")}>
        {placed.map((p, i) => (
          <g key={i}>
            <polygon
              points={p.points.map((q) => `${q.x + p.at},${-q.y}`).join(" ")}
              fill="white"
              stroke="var(--color-ink)"
              strokeWidth={Math.max(0.3, width / 300)}
              strokeLinejoin="round"
              className="transition-all"
            />
            <text x={p.mid} y={-top + 6} textAnchor="middle" fontSize={Math.max(2.5, width / 45)} fill="var(--color-muted)">
              {p.name}
            </text>
          </g>
        ))}
      </svg>
    </figure>
  );
}

export function AssistantPanel({ assistant, onClose }: Props) {
  const { messages, busy, error } = assistant;
  const language = useLanguage();
  const t = T[language];
  const account = useAccount();
  const guest = account.status === "guest";
  const [draft, setDraft] = useState("");
  const [browsing, setBrowsing] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages, busy, error]);

  // Pictures to send with the message (a sketch to draw from): previewed under the field, removed one by one.
  const [images, setImages] = useState<{ file: File; url: string }[]>([]);
  const [sending, setSending] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const addImages = (files: Iterable<File>) => {
    const ok = [...files].filter((f) => ["image/png", "image/jpeg", "image/webp"].includes(f.type)).slice(0, IMAGES_MAX - images.length);
    if (!ok.length) return;
    setImages((list) => [...list, ...ok.map((file) => ({ file, url: URL.createObjectURL(file) }))]);
  };
  const dropImage = (url: string) =>
    setImages((list) => {
      URL.revokeObjectURL(url);
      return list.filter((i) => i.url !== url);
    });
  const send = async (text: string) => {
    if (busy || sending || (!text.trim() && !images.length)) return;
    setSending(true);
    const sent = await assistant.send(text, images.map((i) => i.file));
    setSending(false);
    if (!sent) return;
    setDraft("");
    for (const i of images) URL.revokeObjectURL(i.url);
    setImages([]);
  };
  // Waiting for the first words of an answer (or between two steps of one).
  const last = messages[messages.length - 1];
  const waiting = busy && (last?.role !== "assistant" || !last.parts.some((p) => isTextUIPart(p) && p.state === "streaming"));

  return (
    <div className="flex h-full min-h-0 flex-col bg-panel">
      <header className="flex items-center gap-2 border-b border-line px-4 py-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold tracking-tight">{t.title}</h2>
          <p className="truncate text-[11px] text-muted">{t.subtitle}</p>
        </div>
        {!guest && assistant.conversations.length > 0 && (
          <button
            type="button"
            onClick={() => setBrowsing((b) => !b)}
            aria-pressed={browsing}
            title={t.historyTitle}
            className="rounded-full border border-line px-2.5 py-1 text-[11px] font-medium text-muted transition-colors hover:border-ink hover:text-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white"
          >
            {t.history}
          </button>
        )}
        {!guest && (messages.length > 0 || browsing) && (
          <button
            type="button"
            onClick={() => {
              assistant.clear();
              setBrowsing(false);
            }}
            title={t.newTitle}
            className="rounded-full border border-line px-2.5 py-1 text-[11px] font-medium text-muted transition-colors hover:border-ink hover:text-ink"
          >
            {t.new}
          </button>
        )}
        <button type="button" onClick={onClose} aria-label={t.fold} title={t.foldShort} className="grid size-7 shrink-0 place-items-center rounded-full border border-line text-muted transition-colors hover:border-ink hover:text-ink">
          <svg viewBox="0 0 20 20" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
            <path d="M8 5l5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </header>

      {browsing && (
        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
          <p className="px-1 pb-2 text-[11px] leading-snug text-muted">{t.kept}</p>
          <ul className="space-y-1">
            {assistant.conversations.map((c) => (
              <li key={c.id} className="group flex items-stretch gap-1">
                <button
                  type="button"
                  onClick={() => {
                    assistant.open(c.id);
                    setBrowsing(false);
                  }}
                  aria-current={c.id === assistant.current}
                  className="min-w-0 flex-1 rounded-lg border border-transparent px-2.5 py-2 text-left transition-colors hover:border-line hover:bg-white/70 aria-[current=true]:border-line aria-[current=true]:bg-white/80"
                >
                  <span className="block truncate text-xs font-medium">{c.title}</span>
                  <span className="block text-[10.5px] text-muted">
                    {when(c.updatedAt, LOCALE[language])} · {t.messages(c.messages.filter((m) => m.role === "user").length)}
                    {c.id === assistant.current ? t.current : ""}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => assistant.forget(c.id)}
                  aria-label={t.forget(c.title)}
                  title={t.forgetShort}
                  className="grid w-7 shrink-0 place-items-center rounded-lg text-muted opacity-60 transition hover:bg-white/70 hover:text-[#b2442f] hover:opacity-100"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
          {assistant.conversations.length === 0 && <p className="px-1 text-xs text-muted">{t.none}</p>}
        </div>
      )}

      <div className={`min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4 ${browsing ? "hidden" : ""}`} role="log" aria-live="polite" aria-label={t.log}>
        {messages.length === 0 && guest && (
          <div className="space-y-3">
            <p className="text-xs leading-relaxed text-muted">{t.signIn}</p>
            <SignInButton className="inline-flex h-9 items-center gap-2 rounded-full bg-ink px-4 text-xs font-semibold text-white transition-opacity hover:opacity-90" />
          </div>
        )}
        {messages.length === 0 && !guest && (
          <div className="space-y-3">
            <p className="text-xs leading-relaxed text-muted">
              {t.intro} {account.saving ? t.introSaved : ""}
            </p>
            <div className="flex flex-col items-start gap-1.5">
              {t.ideas.map((idea) => (
                <button key={idea} type="button" onClick={() => send(idea)} className="rounded-full border border-line bg-white/70 px-3 py-1.5 text-left text-xs transition-colors hover:border-ink">
                  {idea}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((message) =>
          message.role === "user" ? (
            <div key={message.id} className="ml-auto flex w-fit max-w-[85%] flex-col items-end gap-1">
              {message.parts.some(isFileUIPart) && (
                <div className="flex flex-wrap justify-end gap-1">
                  {message.parts.filter(isFileUIPart).map((p, i) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={i} src={p.url} alt={p.filename ?? t.sketch} className="size-20 rounded-xl border border-line bg-white object-contain" />
                  ))}
                </div>
              )}
              {message.parts.some((p) => isTextUIPart(p) && p.text.trim()) && (
                <p className="whitespace-pre-wrap rounded-2xl rounded-br-md bg-ink px-3 py-2 text-xs leading-relaxed text-white">{message.parts.filter(isTextUIPart).map((p) => p.text).join("")}</p>
              )}
            </div>
          ) : (
            <div key={message.id} className="mr-6 space-y-1.5">
              {message.parts.map((part, i) => {
                if (isTextUIPart(part))
                  return part.text.trim() ? (
                    <p key={i} className="w-fit max-w-full whitespace-pre-wrap rounded-2xl rounded-bl-md border border-line bg-white/80 px-3 py-2 text-xs leading-relaxed">
                      <Gloss>{part.text}</Gloss>
                    </p>
                  ) : null;
                if (!isToolUIPart(part)) return null;
                const failed = part.state === "output-error";
                const done = part.state === "output-available";
                return (
                  <p key={part.toolCallId} className={`flex items-start gap-1.5 pl-1 text-[11px] leading-snug ${failed ? "text-[#b2442f]" : "text-muted"}`}>
                    <span className="mt-px w-3 shrink-0 text-center" aria-hidden>
                      {failed ? "×" : done ? "✓" : "…"}
                    </span>
                    <span>
                      {callLabel(getToolName(part), part.input, done ? part.output : undefined)}
                      {failed && part.errorText ? ` — ${part.errorText}` : ""}
                    </span>
                  </p>
                );
              })}
            </div>
          ),
        )}
        {waiting && (
          <p className="pl-1 text-[11px] text-muted" role="status">
            {assistant.working ? t.working : t.thinking}
          </p>
        )}
        {assistant.working && <DrawingPreview />}
        {error && (
          <p className="rounded-lg border border-[#b2442f]/30 bg-[#b2442f]/5 px-3 py-2 text-[11px] leading-snug text-[#b2442f]" role="alert">
            {error}
          </p>
        )}
        <div ref={end} />
      </div>

      <form
        className={`border-t border-line p-3 ${browsing || guest ? "hidden" : ""}`}
        onSubmit={(e) => {
          e.preventDefault();
          void send(draft);
        }}
      >
        {images.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {images.map((i) => (
              <span key={i.url} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={i.url} alt={i.file.name} className="size-14 rounded-lg border border-line bg-white object-contain" />
                <button
                  type="button"
                  onClick={() => dropImage(i.url)}
                  aria-label={t.removeImage(i.file.name)}
                  className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full border border-line bg-white text-[10px] text-muted hover:text-ink"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
        <div className="flex items-end gap-2 rounded-2xl border border-line bg-white/80 p-1.5 pl-1.5 focus-within:border-ink">
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            disabled={images.length >= IMAGES_MAX || busy}
            aria-label={t.attach}
            title={t.attach}
            className="grid size-7 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-canvas hover:text-ink disabled:opacity-30"
          >
            <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <rect x="3" y="4" width="14" height="12" rx="2" />
              <circle cx="7.5" cy="8.5" r="1.3" />
              <path d="M3.5 14l4-4 3 3 2-2 4 4" />
            </svg>
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            className="sr-only"
            onChange={(e) => {
              addImages(e.target.files ?? []);
              e.target.value = "";
            }}
          />
          <textarea
            onPaste={(e) => {
              const pasted = [...e.clipboardData.files];
              if (pasted.length) {
                e.preventDefault();
                addImages(pasted);
              }
            }}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send(draft);
              }
            }}
            rows={Math.min(5, Math.max(1, draft.split("\n").length))}
            maxLength={1000}
            placeholder={t.placeholder}
            aria-label={t.message}
            className="min-h-7 flex-1 resize-none bg-transparent py-1 text-xs leading-relaxed outline-none placeholder:text-muted"
          />
          {busy ? (
            <button type="button" onClick={() => void assistant.stop()} className="shrink-0 rounded-full border border-ink px-3 py-1.5 text-[11px] font-medium transition-colors hover:bg-ink hover:text-white">
              {t.stop}
            </button>
          ) : (
            <button type="submit" disabled={(!draft.trim() && !images.length) || sending} aria-label={t.send} className="grid size-7 shrink-0 place-items-center rounded-full bg-ink text-white transition-opacity hover:opacity-90 disabled:opacity-30">
              <svg viewBox="0 0 20 20" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
                <path d="M10 15V5M5.5 9.5 10 5l4.5 4.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
