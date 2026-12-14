import type { Metadata } from "next";
import { AccountButton } from "@/components/AccountButton";
import Studio from "@/components/Studio";

export const metadata: Metadata = {
  title: "Couture — Atelier",
  description: "L'atelier 3D de Couture : patrons, tissus, broderie et essayage sur un mannequin à vos mesures.",
};

export default function Atelier() {
  // The account is read by the page itself (lib/account/client.ts): the shell stays static.
  return <Studio account={<AccountButton />} />;
}
