import { ssoConfigured } from "@/lib/auth/oidc";
import { currentUser } from "@/lib/auth/session";

const PILL =
  "inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-white/60 px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-ink";

function PersonIcon() {
  return (
    <svg viewBox="0 0 20 20" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden>
      <circle cx="10" cy="7" r="3" />
      <path d="M4 17c.8-3 3.2-4.5 6-4.5s5.2 1.5 6 4.5" />
    </svg>
  );
}

/** Shown before the session is read, and to anyone not signed in. */
export function SignInButton({ disabled = false }: { disabled?: boolean }) {
  if (disabled) {
    return (
      <span className={`${PILL} cursor-not-allowed opacity-50`} title="La connexion n'est pas encore configurée.">
        <PersonIcon />
        Se connecter
      </span>
    );
  }
  return (
    <a href="/api/auth/login?redirectUrl=/" className={PILL}>
      <PersonIcon />
      Se connecter
    </a>
  );
}

/** Bottom of the side panel, beside Réglages: sign in through the SSO, or the signed-in person. */
export async function AccountButton() {
  if (!ssoConfigured()) return <SignInButton disabled />;
  const user = await currentUser();
  if (!user) return <SignInButton />;
  const first = user.name.split(" ")[0] || user.email;
  return (
    <details className="relative shrink-0">
      <summary className={`${PILL} cursor-pointer list-none [&::-webkit-details-marker]:hidden`} title={user.email}>
        <span className="grid size-4 place-items-center rounded-full bg-ink text-[9px] font-semibold uppercase text-white">{first[0]}</span>
        <span className="max-w-24 truncate">{first}</span>
      </summary>
      <div className="absolute bottom-full right-0 z-10 mb-2 w-52 rounded-xl border border-line bg-white p-3 text-xs shadow-lg">
        <p className="truncate font-medium text-ink">{user.name}</p>
        <p className="truncate text-muted">{user.email}</p>
        <a href="/api/auth/logout" className="mt-2.5 block rounded-lg border border-line px-2.5 py-1.5 text-center font-medium text-ink transition-colors hover:border-ink">
          Se déconnecter
        </a>
      </div>
    </details>
  );
}
