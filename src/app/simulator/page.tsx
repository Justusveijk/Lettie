import { notFound } from "next/navigation";
import { connection } from "next/server";
import { config } from "@/lib/config";
import { serviceStatus } from "@/lib/deps";
import Simulator from "./simulator";

export const metadata = { title: "Lettie simulator", robots: { index: false } };

export default async function Page() {
  await connection(); // decide at request time, not at build time
  if (!config.simulatorEnabled) notFound();
  const s = serviceStatus();
  return <Simulator realAi={s.claude} realVoice={s.voice} freeChecks={config.freeChecks} />;
}

// Reads the query string or the database on every request.
export const instant = false;
