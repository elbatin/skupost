import { Polar } from "@polar-sh/sdk";
import { polarEnv, polarMode, type PolarMode } from "@/lib/polar/env";

export function polarClient(mode: PolarMode = polarMode()): Polar | null {
  const token =
    mode === "production"
      ? polarEnv.productionAccessToken
      : polarEnv.sandboxAccessToken;
  if (!token) return null;
  return new Polar({
    accessToken: token,
    server: mode === "production" ? "production" : "sandbox",
  });
}
