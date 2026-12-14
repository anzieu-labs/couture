import { ssoConfigured } from "@/lib/auth/oidc";
import { currentUser } from "@/lib/auth/session";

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

/** Shown before the session is read, and to anyone not signed in. */
export function SignInButton({ disabled = false }: { disabled?: boolean }) {
  if (disabled) {
    return (
      <span className={`${SIGN_IN} cursor-not-allowed opacity-50`} title="La connexion n'est pas encore configurée.">
        <PersonIcon />
        Se connecter
      </span>
    );
  }
  return (
    <a href="/api/auth/login?redirectUrl=/" className={SIGN_IN}>
      <PersonIcon />
      Se connecter
    </a>
  );
}

/** Top right of the workshop (Studio.tsx): sign in through the SSO, or the signed-in person and their menu. */
export async function AccountButton() {
  if (!ssoConfigured()) return <SignInButton disabled />;
  const user = await currentUser();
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
        <a href="/api/auth/logout" className="mt-3 block rounded-full border border-line px-3 py-2 text-center font-medium text-ink transition-colors hover:border-ink">
          Se déconnecter
        </a>
      </div>
    </details>
  );
}
