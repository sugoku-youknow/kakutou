// 調査用: iPhone シミュレーターの起動と、Appium での指の操作
import { execFileSync, spawn } from "node:child_process"; import fs from "node:fs"; import { sleep } from "./server.mjs";
export const sc = (...a) => execFileSync("xcrun", ["simctl", ...a], { encoding: "utf8", timeout: 240000, maxBuffer: 1 << 26 });
export function pick(want = /^iPhone 17$/) { const d = JSON.parse(sc("list", "devices", "available", "-j")).devices, all = Object.entries(d).filter(([k]) => /iOS/.test(k)).map(([k, v]) => [k.match(/iOS-([\d-]+)/)[1].split("-").map(Number), v]).sort((a, b) => b[0][0] - a[0][0] || (b[0][1] || 0) - (a[0][1] || 0)); for (const [ver, v] of all) { const x = v.find(x => want.test(x.name)); if (x) return { ...x, ver: ver.join(".") }; } const [ver, v] = all.find(([, v]) => v.some(x => /iPhone/.test(x.name))); return { ...v.find(x => /iPhone/.test(x.name)), ver: ver.join(".") }; }
export function boot(dev) { try { sc("boot", dev.udid); } catch (e) {} sc("bootstatus", dev.udid, "-b"); }
export const open = (dev, url) => sc("openurl", dev.udid, url);
export const shot = (dev, f) => { sc("io", dev.udid, "screenshot", "--type=jpeg", f); try { execFileSync("sips", ["-Z", "1000", "-s", "formatOptions", "60", f], { stdio: "ignore" }); } catch (e) {} };
export async function appium(dev, log) {
  const out = fs.openSync(log, "w"); spawn("appium", ["--port", "4723", "--log-level", "info", "--log-no-colors"], { stdio: ["ignore", out, out] }).unref(); const B = "http://127.0.0.1:4723";
  for (let i = 0; i < 60; i++) { try { if ((await fetch(B + "/status")).ok) break; } catch (e) {} await sleep(1000); }
  const call = async (m, p, b) => { const r = await fetch(B + p, { method: m, headers: { "content-type": "application/json" }, body: b === undefined ? undefined : JSON.stringify(b) }), j = await r.json(); if (!r.ok) throw new Error(m + " " + p + ": " + JSON.stringify(j.value).slice(0, 400)); return j.value; };
  const ses = await call("POST", "/session", { capabilities: { alwaysMatch: { platformName: "iOS", "appium:automationName": "XCUITest", "appium:udid": dev.udid, "appium:deviceName": dev.name, "appium:platformVersion": dev.ver, "appium:bundleId": "com.apple.mobilesafari", "appium:noReset": true, "appium:autoLaunch": false, "appium:wdaLaunchTimeout": 480000, "appium:wdaConnectionTimeout": 480000, "appium:newCommandTimeout": 600, "appium:waitForQuiescence": false }, firstMatch: [{}] } }), S = "/session/" + ses.sessionId;
  const x = (script, a = {}) => call("POST", S + "/execute/sync", { script: "mobile: " + script, args: [a] });
  const finger = (id, steps) => ({ type: "pointer", id: "f" + id, parameters: { pointerType: "touch" }, actions: steps });
  return { call, S, x, ses, acts: (...fs) => call("POST", S + "/actions", { actions: fs.map((s, i) => finger(i, s)) }), at: (x, y, ms = 0) => ({ type: "pointerMove", duration: ms, origin: "viewport", x: Math.round(x), y: Math.round(y) }), down: { type: "pointerDown", button: 0 }, up: { type: "pointerUp", button: 0 }, hold: ms => ({ type: "pause", duration: ms }),
    async tap(x, y) { await this.acts([this.at(x, y), this.down, this.hold(60), this.up]); }, rotate: o => call("POST", S + "/orientation", { orientation: o }), source: () => call("GET", S + "/source"), rect: () => call("GET", S + "/window/rect"), quit: () => call("DELETE", S) };
}
