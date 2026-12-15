/**
 * MCP: the /api/mcp route and the bridge client against a real local app in a temp folder (no network): the tool
 * list, a read, the "Allow changes" switch checked on every call, the app lock, a wrong token, and an app that
 * isn't running. Run: npm run test:server
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { startApp } from "../app";
import { MCP_TOOLS } from "../mcp/tools";
import { bridgeMessage, createBridgeClient } from "../mcp/bridge";
import { check, done } from "./harness";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "kontomate-mcp-test-"));
const appDir = path.join(tmp, "app");
const staticDir = path.join(tmp, "dist");
fs.mkdirSync(staticDir);
fs.writeFileSync(path.join(staticDir, "index.html"), "<!doctype html>");
const errorOf = async (p: Promise<unknown>) => p.then(() => "no error", (e: Error) => e.message);

const app = await startApp({ appDir, staticDir, version: "test", mcp: { command: "KontoMate.exe", args: ["--mcp"] } });
try {
  const server = JSON.parse(fs.readFileSync(path.join(appDir, "server.json"), "utf8")) as { port: number; pid: number };
  check("server.json tells the bridge the port", server.port === app.server.port && server.pid === process.pid, server);

  const call = createBridgeClient({ appDir, version: "test" });
  const info = await call({ action: "info" }) as { available: boolean; command: string; args: string[]; writes: boolean; tools: unknown[] };
  check("info: the command to paste, writes off by default", info.available && info.command === "KontoMate.exe" && info.args[0] === "--mcp"
    && info.writes === false && info.tools.length === MCP_TOOLS.length, info);

  let tools = (await call({ action: "tools" }) as { tools: { name: string; write: boolean; inputSchema: { type: string } }[] }).tools;
  check("with writes off, only read tools are offered", tools.length > 10 && tools.every((t) => !t.write && t.inputSchema.type === "object"), tools.map((t) => t.name));

  await app.db.finance("transactions.add", { amount: -12.5, description: "Coffee beans", booked_at: new Date().toISOString().slice(0, 10) });
  const found = await call({ action: "call", name: "search_transactions", arguments: { q: "coffee" } }) as { items: { description: string }[] };
  check("a read tool returns the data", found.items?.length === 1 && found.items[0].description === "Coffee beans", found);
  const overview = await call({ action: "call", name: "get_overview", arguments: {} }) as Record<string, unknown>;
  check("get_overview answers", typeof overview === "object" && overview !== null && Object.keys(overview).length > 0, Object.keys(overview));

  check("an unknown tool is refused", await errorOf(call({ action: "call", name: "run_sql", arguments: { q: "select 1" } })) === "unknown_tool", null);
  check("a write tool is refused while changes are off", await errorOf(call({ action: "call", name: "add_cash_transaction", arguments: { amount: -5, description: "Lunch" } })) === "mcp_writes_off", null);
  check("…and explained to the AI app", bridgeMessage("mcp_writes_off").includes("Allow changes"), null);

  await app.db.finance("settings.set", { key: "mcp_writes", value: true });
  tools = (await call({ action: "tools" }) as { tools: { name: string; write: boolean; inputSchema: { type: string } }[] }).tools;
  check("with changes allowed, the write tools are offered too", tools.length === MCP_TOOLS.length && tools.some((t) => t.write), tools.length);
  const added = await call({ action: "call", name: "add_cash_transaction", arguments: { amount: -5, description: "Lunch" } });
  const lunch = await app.db.one<{ n: number }>("SELECT count(*)::int AS n FROM transactions WHERE description = 'Lunch'");
  check("a write tool changes data when allowed", lunch?.n === 1, added);
  check("mcp_writes must be a boolean", await errorOf(app.db.finance("settings.set", { key: "mcp_writes", value: "yes" })) !== "no error", null);
  await app.db.finance("settings.set", { key: "mcp_writes", value: false });
  check("turning it off again is checked on the next call", await errorOf(call({ action: "call", name: "add_cash_transaction", arguments: { amount: -5, description: "Lunch" } })) === "mcp_writes_off", null);

  // The app lock: no data while locked.
  const lockRes = await fetch(`http://127.0.0.1:${server.port}/api/lock`, {
    method: "POST", headers: { "Content-Type": "application/json", Cookie: `kontomate_local=${fs.readFileSync(path.join(appDir, "token"), "utf8").trim()}` },
    body: JSON.stringify({ action: "set", password: "correct horse battery", idle_minutes: 15 }),
  });
  await fetch(`http://127.0.0.1:${server.port}/api/lock`, {
    method: "POST", headers: { "Content-Type": "application/json", Cookie: `kontomate_local=${fs.readFileSync(path.join(appDir, "token"), "utf8").trim()}` },
    body: JSON.stringify({ action: "lock" }),
  });
  check("while KontoMate is locked, AI apps get nothing", lockRes.ok && await errorOf(call({ action: "call", name: "get_overview", arguments: {} })) === "app_locked", lockRes.status);

  // Another install's token.
  const otherDir = path.join(tmp, "other");
  fs.mkdirSync(otherDir);
  fs.copyFileSync(path.join(appDir, "server.json"), path.join(otherDir, "server.json"));
  fs.writeFileSync(path.join(otherDir, "token"), "not-the-token");
  check("a bridge with the wrong token is refused", await errorOf(createBridgeClient({ appDir: otherDir, version: "test" })({ action: "tools" })) === "unauthorized", null);
} finally {
  await app.close();
}

check("server.json is removed when the app closes", !fs.existsSync(path.join(appDir, "server.json")), null);
const closed = createBridgeClient({ appDir, version: "test" });
check("app not running and nothing to start it: not_running", await errorOf(closed({ action: "tools" })) === "not_running", null);
let launches = 0;
const starter = createBridgeClient({ appDir, version: "test", startTimeout: 1500, launch: () => { launches += 1; } });
check("app not running: the bridge starts it once, then gives up after the wait", await errorOf(starter({ action: "tools" })) === "not_running" && launches === 1, launches);
check("…and doesn't start it again on the next call", await errorOf(starter({ action: "tools" })) === "not_running" && launches === 1, launches);

fs.rmSync(tmp, { recursive: true, force: true });
done();
