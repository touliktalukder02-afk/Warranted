"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");

const app = fs.readFileSync(require("node:path").join(__dirname, "../web/app.js"), "utf8");
test("authentication source is valid JavaScript", () => assert.doesNotThrow(() => new Function(app)));
test("recovery target is explicitly Warranted and not a shared provider Site URL", () => {
  assert.match(app, /const WARRANTED_ORIGIN = "https:\/\/warranted-two\.vercel\.app"/);
  assert.match(app, /RECOVERY_REDIRECT = WARRANTED_ORIGIN \+ "\/\?flow=password-recovery"/);
  assert.match(app, /resetPasswordForEmail\(address,\s*\{redirectTo:RECOVERY_REDIRECT\}\)/);
  assert.doesNotMatch(app, /queuedesk/i);
});
test("sign-up confirmation directs to Warranted", () => {
  assert.match(app, /emailRedirectTo:WARRANTED_ORIGIN\+'\/'/);
});
test("recovery callback waits for a session and does not expose an unverified password form", () => {
  assert.match(app, /await sb\.auth\.getSession\(\)/);
  assert.match(app, /if \(recoveryCallback\)/);
  assert.match(app, /if \(sessionData\?\.session\?\.user\)/);
  assert.match(app, /PASSWORD_RECOVERY/);
});
test("password change signs out and old callback state is cleared", () => {
  assert.match(app, /await db\(sb\.auth\.updateUser\(\{password:checkPw\(\)\}\)\)/);
  assert.match(app, /await db\(sb\.auth\.signOut\(\{scope:"local"\}\)\)/);
  assert.match(app, /history\.replaceState\(null,"",location\.pathname\)/);
});
