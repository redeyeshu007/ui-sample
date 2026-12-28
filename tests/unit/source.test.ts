/** The source searches of the work order: all must come back empty. */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? (n === "data" ? [] : walk(p)) : [p]; });
const files = walk("src").map((path) => ({
  path,
  // The reference's credit comment must be kept, so comments are left out of the search.
  code: readFileSync(path, "utf8").replace(/\/\*[\s\S]*?\*\//g, ""),
}));
const hits = (re: RegExp, list = files) => list.flatMap((f) => [...f.code.matchAll(new RegExp(re, "g"))].map((m) => `${f.path}: ${m[0]}`));

describe("source", () => {
  it("keeps none of the reference's sample content", () =>
    expect(hits(/Corbel|Mara Reyes|SEED_ORDERS|\bREV\b|\bKPI\b|\bHEAT\b|\bNOTICES\b|Harshit|solaceui|Customer calls|full template/i)).toEqual([]));
  it("writes colour values only in the token file", () =>
    expect(hits(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(|\b(?:bg|text|border)-(?:white|black|red|green|orange|sky|violet|emerald|amber|blue|purple)\b/, files.filter((f) => !f.path.endsWith("tokens.css")))).toEqual([]));
  it("types no demo name, rule, run or money amount into a screen", () => {
    const screens = files.filter((f) => /[\\/](pages|ui)[\\/]/.test(f.path));
    expect(hits(/RUN-0\d\d|CIR-2026|RULE-[A-Z]|POL-[A-Z]+|₹|Arun|Nila|Farah|Joseph|Kavya|Rohan|Meera|@demo\.example|2026/, screens)).toEqual([]);
  });
  it("names no AI model or provider", () => expect(hits(/\b(GPT|Gemini|Claude|OpenAI|Anthropic|Llama|Mistral)\b/i)).toEqual([]));
  it("keeps no address of another site", () => expect(hits(/https?:\/\/(?!www\.w3\.org)/)).toEqual([]));
});
