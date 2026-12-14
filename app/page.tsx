import { AccountButton } from "@/components/AccountButton";
import Studio from "@/components/Studio";

export default function Home() {
  // The account is read by the page itself (lib/account/client.ts): the shell stays static.
  return <Studio account={<AccountButton />} />;
}
