import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createServer } from "node:http";

test("CLI routing, output, and failures", async t => {
  const calls = [];
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    calls.push([req.method, req.url, req.headers["x-api-key"], body]);
    if (req.url === "/search") res.writeHead(429).end('{"error":"slow down"}');
    else res.end('{"data":{"markdown":{"content":"# Hi"}}}');
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const run = (...args) => promisify(execFile)(process.execPath, ["bin/prefetch.mjs", ...args], {
    env: { ...process.env, PREFETCH_API_KEY: "test", PREFETCH_BASE_URL: "http://127.0.0.1:" + server.address().port },
  });
  assert.match((await run("--help")).stdout, /batch-status/);
  assert.equal((await run("scrape", "a", "--markdown")).stdout, "# Hi");
  assert.deepEqual(calls[0], ["POST", "/scrape", "test", '{"url":"a","formats":["markdown"]}']);
  await run("batch-status", "brand", "id", "--limit", "3");
  assert.equal(calls[1][1], "/batch/brand/id?limit=3");
  await assert.rejects(run("search", "x"), e => e.code === 1 && e.stderr.includes("429") && !e.stdout);
  await assert.rejects(run("cancel-crawl", ".."));
  assert.equal(calls.length, 3);
});
