import { createHash } from "node:crypto";
import { headers } from "next/headers";

export async function publicClientKey() {
  const requestHeaders = await headers();
  const forwarded = requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim();
  const address = forwarded || requestHeaders.get("x-real-ip") || "local";
  const agent = requestHeaders.get("user-agent") ?? "";
  return createHash("sha256").update(`${address}|${agent.slice(0, 200)}`).digest("hex");
}
