import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

function walkTsFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkTsFiles(full));
    } else if (full.endsWith(".ts")) {
      files.push(full);
    }
  }
  return files;
}

describe("Backend Clean Architecture & Edge Guardrails", () => {
  const srcDir = fileURLToPath(new URL("../src", import.meta.url).href);
  const domainDir = path.join(srcDir, "domain");

  it("uses zero Node built-in modules or Buffer in apps/api/src", () => {
    for (const file of walkTsFiles(srcDir)) {
      const content = fs.readFileSync(file, "utf8");
      expect(/node:(fs|path|crypto)|from\s+["'](fs|path|crypto)["']|\bBuffer\b/.test(content)).toBe(
        false
      );
    }
  });

  it("keeps apps/api/src/domain free of external imports", () => {
    for (const file of walkTsFiles(domainDir)) {
      const content = fs.readFileSync(file, "utf8");
      const imports = [...content.matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1] ?? "");
      for (const imp of imports) {
        expect(imp.startsWith(".")).toBe(true);
      }
    }
  });

  it("contains zero any, as any, or ts-ignore in apps/api/src", () => {
    for (const file of walkTsFiles(srcDir)) {
      const content = fs.readFileSync(file, "utf8");
      expect(/@ts-ignore|@ts-nocheck|\bas any\b|:\s*any\b/.test(content)).toBe(false);
    }
  });
});
