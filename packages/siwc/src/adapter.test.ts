import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { Context } from "@deepseek-ai/cordis";
import Credentials from "@deepseek-ai/dsh-credentials-local";

import { Accounts } from "./accounts.ts";
import { ChatGPTAdapter } from "./adapter.ts";

test("ChatGPTAdapter provides valid image request budget fields for DSH 0.2.1+ and 0.2.3+", async () => {
  const home = await mkdtemp(join(tmpdir(), "dsh-siwc-adapter-"));
  const ctx = new Context();
  try {
    await ctx.plugin(Credentials, { dshHome: home, watch: false });
    const accounts = new Accounts(ctx.credentials);
    const adapter = new ChatGPTAdapter(ctx, accounts);
    const profile = adapter.options.profiles().get("openai") as
      | (Record<string, unknown> & {
          maxRequestImageBytes: number;
          maxRequestImages: number;
          imageOffloadCountQuantum: number;
          requestImageBudgetCount: number;
          requestImagePixelBudget: number;
          requestImageMaxBytes: number;
          maxImageBytes: number;
        })
      | undefined;
    assert.ok(profile);

    for (const field of [
      "maxRequestImageBytes",
      "maxRequestImages",
      "imageOffloadCountQuantum",
      "requestImageBudgetCount",
      "requestImagePixelBudget",
      "requestImageMaxBytes",
      "maxImageBytes",
    ] as const) {
      const value: unknown = profile[field];
      assert.equal(
        typeof value === "number" && Number.isSafeInteger(value) && value > 0,
        true,
        `expected profile.${field} to be a positive integer, got ${String(value)}`,
      );
    }

    const allocatedBytes =
      Math.floor(profile.maxRequestImageBytes / profile.requestImageBudgetCount / 4) * 3;
    const effectiveMaxImageBytes = Math.min(allocatedBytes, profile.maxImageBytes);
    assert.equal(
      Number.isSafeInteger(effectiveMaxImageBytes) && effectiveMaxImageBytes > 0,
      true,
      `expected effective maxImageBytes to be a positive integer, got ${String(effectiveMaxImageBytes)}`,
    );
  } finally {
    await ctx.fiber.dispose();
    await rm(home, { recursive: true, force: true });
  }
});
