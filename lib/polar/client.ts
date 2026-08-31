import { Polar } from "@polar-sh/sdk";
import { polarEnv, polarMode } from "@/lib/polar/env";

export function polarClient(): Polar | null {
  if (!polarEnv.accessToken) return null;
  return new Polar({
    accessToken: polarEnv.accessToken,
    server: polarMode() === "production" ? "production" : "sandbox",
  });
}
