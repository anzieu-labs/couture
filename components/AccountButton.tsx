"use client";

import { useAccount } from "@/lib/account/client";
import { setLibraryOpen } from "@/lib/account/library";
import { messages } from "@/lib/i18n";
import { useT } from "./hooks/useT";

const T = messages({
  fr: { library: "Ma bibliothèque", signIn: "Se connecter", signOut: "Se déconnecter", unavailable: "La connexion n'est pas encore configurée.", saved: "Votre atelier est enregistré sur ce compte." },
  en: { library: "My library", signIn: "Sign in", signOut: "Sign out", unavailable: "Signing in is not set up yet.", saved: "Your workshop is saved to this account." },
  es: { library: "Mi biblioteca", signIn: "Iniciar sesión", signOut: "Cerrar sesión", unavailable: "El inicio de sesión aún no está configurado.", saved: "Tu taller se guarda en esta cuenta." },
  de: { library: "Meine Bibliothek", signIn: "Anmelden", signOut: "Abmelden", unavailable: "Die Anmeldung ist noch nicht eingerichtet.", saved: "Ihr Atelier wird in diesem Konto gespeichert." },
});

/** Signed out: the one call to sign in, in ink, at the top right of the workshop — never more insistent than that. */
const SIGN_IN =
  "inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-ink px-5 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90";
/** Signed in: the person, beside the workshop's other floating controls. */
const PILL =
  "inline-flex h-11 shrink-0 items-center gap-2.5 rounded-full border border-line bg-panel/90 pl-4 pr-1.5 text-sm font-medium text-ink shadow-sm backdrop-blur transition-colors hover:border-ink";

function PersonIcon() {
  return (
    <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden>
      <circle cx="10" cy="7" r="3" />
      <path d="M4 17c.8-3 3.2-4.5 6-4.5s5.2 1.5 6 4.5" />
    </svg>
  );
}

/** The link that signs in through the SSO (app/api/auth/login), back to the workshop (/workshop, or `returnTo`) after. */
export function SignInButton({ className = SIGN_IN, returnTo = "/workshop", onLeave }: { className?: string; returnTo?: string; onLeave?: () => void }) {
  const t = useT(T);
  const { sso } = useAccount();
  if (!sso) {
    return (
      <span className={`${className} cursor-not-allowed opacity-50`} title={t.unavailable}>
        <PersonIcon />
        {t.signIn}
      </span>
    );
  }
  return (
    <a href={`/api/auth/login?redirectUrl=${encodeURIComponent(returnTo)}`} onClick={onLeave} className={className}>
      <PersonIcon />
      {t.signIn}
    </a>
  );
}

/** Top right of the workshop (Studio.tsx): sign in through the SSO, or the signed-in person and their menu. */
export function AccountButton() {
  const t = useT(T);
  const { user } = useAccount();
  if (!user) return <SignInButton />;
  const first = user.name.split(" ")[0] || user.email;
  return (
    <details className="relative shrink-0">
      <summary className={`${PILL} cursor-pointer list-none [&::-webkit-details-marker]:hidden`} title={user.email}>
        <span className="max-w-28 truncate">{first}</span>
        <span className="grid size-8 place-items-center rounded-full bg-ink text-xs font-semibold uppercase text-white">{first[0]}</span>
      </summary>
      <div className="absolute right-0 top-full z-30 mt-2 w-60 rounded-2xl border border-line bg-white p-4 text-xs shadow-lg">
        <p className="truncate font-serif text-xl leading-tight text-ink">{user.name}</p>
        <p className="mt-0.5 truncate text-muted">{user.email}</p>
        <p className="mt-2 leading-snug text-muted">{t.saved}</p>
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.closest("details")?.removeAttribute("open");
            setLibraryOpen(true);
          }}
          className="mt-3 block w-full rounded-full bg-ink px-3 py-2 text-center font-medium text-white transition-opacity hover:opacity-90"
        >
          {t.library}
        </button>
        <a href="/api/auth/logout?redirectUrl=/workshop" className="mt-3 block rounded-full border border-line px-3 py-2 text-center font-medium text-ink transition-colors hover:border-ink">
          {t.signOut}
        </a>
      </div>
    </details>
  );
}
