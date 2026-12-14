import { Suspense } from "react";
import { AccountButton, SignInButton } from "@/components/AccountButton";
import Studio from "@/components/Studio";

export default function Home() {
  return (
    <Studio
      account={
        // The session is read per request: it streams in behind the static shell.
        <Suspense fallback={<SignInButton />}>
          <AccountButton />
        </Suspense>
      }
    />
  );
}
