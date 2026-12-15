import type { Metadata } from "next";
import Landing from "@/components/Landing";

export const metadata: Metadata = {
  title: "Couture — L'atelier de couture en ligne, gratuit",
  description:
    "Patrons à vos mesures selon les règles du métier, essayés en 3D dans votre tissu, imprimés avec leur notice de montage. Broderie et assistant inclus. Gratuit, en français, anglais, espagnol et allemand.",
};

/** The landing page; the workshop itself is at /workshop (app/workshop/page.tsx). */
export default function Home() {
  return <Landing />;
}
