#!/usr/bin/env node
import { parseArgs } from "node:util";
import { readFileSync } from "node:fs";

const commands = {
  "open-browser": ["POST", "/browser", "url"],
  "list-browsers": ["GET", "/browser"],
  "get-browser": ["GET", "/browser/{id}"],
  "close-browser": ["DELETE", "/browser/{id}"],
  "browser-actions": ["POST", "/browser/{id}/actions", null],
  "brand": ["GET", "/brand", "url"],
  "enrich": ["GET", "/enrich", "url"],
  "classify": ["GET", "/classify", "url"],
  "company": ["GET", "/company", "url"],
  "screenshot": ["GET", "/screenshot", "url"],
  "styleguide": ["GET", "/styleguide", "url"],
  "resolve": ["GET", "/resolve", "name"],
  "transaction": ["POST", "/transaction", "descriptor"],
  "scrape": ["POST", "/scrape", "url"],
  "google-search": ["POST", "/scrape/google/search", "query"],
  "amazon-search": ["POST", "/scrape/amazon/search", "query"],
  "amazon-product": ["POST", "/scrape/amazon/product", "asin"],
  "map": ["GET", "/map", "url"],
  "search": ["POST", "/search", "query"],
  "answers": ["POST", "/answers", "task"],
  "crawl": ["POST", "/crawl", "url"],
  "crawl-status": ["GET", "/crawl/{id}", null],
  "cancel-crawl": ["DELETE", "/crawl/{id}"],
  "crawl-errors": ["GET", "/crawl/{id}/errors", null],
  "batch": ["POST", "/batch/{endpoint}", null],
  "batch-status": ["GET", "/batch/{endpoint}/{id}", null],
  "cancel-batch": ["DELETE", "/batch/{endpoint}/{id}"],
  "batch-errors": ["GET", "/batch/{endpoint}/{id}/errors", null],
  "create-monitor": ["POST", "/monitor", null],
  "list-monitors": ["GET", "/monitor", null],
  "preview-monitor": ["POST", "/monitor/preview", null],
  "get-monitor": ["GET", "/monitor/{id}"],
  "update-monitor": ["PATCH", "/monitor/{id}", null],
  "delete-monitor": ["DELETE", "/monitor/{id}"],
  "run-monitor": ["POST", "/monitor/{id}/run"],
  "monitor-checks": ["GET", "/monitor/{id}/checks", null],
  "monitor-check": ["GET", "/monitor/{id}/checks/{checkId}", null],
  "logo-token": ["GET", "/logo/token"],
  "rotate-logo-token": ["POST", "/logo/token/rotate"],
};

function usage() {
  console.log(`Usage: prefetch <command> [arguments] [options]

  prefetch scrape https://example.org --markdown
  prefetch search "space missions" --limit 3
  prefetch crawl-status <id>
  prefetch batch brand --input urls.json

Set PREFETCH_API_KEY in the environment. Responses are JSON by default.
  --input <file|->  JSON object from a file or stdin
  --formats <list>  Comma-separated scrape formats
  --markdown        Print just the scraped Markdown
  --limit <number>  Set the result limit
  --compact         Write JSON on one line
  --help            List commands

Commands (arguments in brackets may also be provided via --input)`);
  for (const [command, [, path, field]] of Object.entries(commands)) {
    const args = [...path.matchAll(/{(\w+)}/g)].map(([, key]) => "<" + key + ">");
    if (field) args.push("[" + field + "]");
    else if (field === null) args.push("[--input file]");
    console.log("  " + [command, ...args].join(" "));
  }
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: "boolean", short: "h" },
      input: { type: "string" }, formats: { type: "string" }, limit: { type: "string" },
      markdown: { type: "boolean" }, compact: { type: "boolean" },
    },
  });
  const [command, ...args] = positionals;
  if (!command || values.help) return usage();
  if (!Object.hasOwn(commands, command)) throw new Error("Unknown command. Run prefetch --help.");
  const [method, template, field] = commands[command];
  const path = template.replace(/{(\w+)}/g, (_, key) => {
    const value = args.shift();
    if (!value || [".", ".."].includes(value) || /[/\\]/.test(value)) {
      throw new Error("Missing or invalid " + key);
    }
    return encodeURIComponent(value);
  });
  const params = values.input
    ? JSON.parse(readFileSync(values.input === "-" ? 0 : values.input, "utf8"))
    : {};
  if (!params || typeof params !== "object" || Array.isArray(params)) throw new Error("Expected a JSON object");
  if (field && args.length) params[field] = args.shift();
  if (args.length) throw new Error("Unexpected argument. Run prefetch --help.");
  if (field && !params[field] && !(field === "url" && params.name)) throw new Error("Missing " + field);
  if (values.formats !== undefined || values.markdown) {
    if (command !== "scrape") throw new Error("--formats and --markdown require scrape");
    params.formats = values.formats?.split(",").map(s => s.trim()) ?? params.formats ?? [];
    if (!params.formats.length || values.markdown && !params.formats.includes("markdown")) {
      params.formats.push("markdown");
    }
  }
  if (values.limit !== undefined) {
    if (!/^[1-9]\d*$/.test(values.limit)) throw new Error("Expected a positive limit");
    params.limit = Number(values.limit);
  }
  if (field === undefined && Object.keys(params).length) throw new Error("This command takes no options");
  const key = process.env.PREFETCH_API_KEY?.trim();
  if (!key) throw new Error("Missing PREFETCH_API_KEY");
  const base = (process.env.PREFETCH_BASE_URL ?? "https://api.prefetch.io").replace(/\/+$/, "");
  const url = new URL(base + path);
  const headers = { "X-API-Key": key };
  let body;
  if (method === "GET") {
    for (const [k, v] of Object.entries(params)) if (v != null) url.searchParams.set(k, String(v));
  } else if (field !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(params);
  }
  const response = await fetch(url, {
    method, headers, body, redirect: "manual", signal: AbortSignal.timeout(120_000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data || typeof data !== "object" || Array.isArray(data) || data.success === false) {
    throw new Error(`HTTP ${response.status} ${data?.error_code ?? ""} ${data?.error ?? "Unexpected response"}`);
  }
  if (values.markdown) {
    const markdown = data.data?.markdown?.content;
    if (typeof markdown !== "string") throw new Error("No Markdown in response");
    process.stdout.write(markdown);
  } else console.log(JSON.stringify(data, null, values.compact ? 0 : 2));
}

main().catch(error => {
  console.error("prefetch:", error.message);
  process.exitCode = 1;
});
