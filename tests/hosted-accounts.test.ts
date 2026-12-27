import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { NextRequest } from "next/server";
import { signIn, signOut, signUp } from "../lib/auth/actions";
import { proxy } from "../proxy";

const env = process.env.NEXT_PUBLIC_GRAPHLETTER_WORKSPACE;
beforeEach(() => {
  delete process.env.NEXT_PUBLIC_GRAPHLETTER_WORKSPACE;
});
afterEach(() => {
  if (env === undefined) delete process.env.NEXT_PUBLIC_GRAPHLETTER_WORKSPACE;
  else process.env.NEXT_PUBLIC_GRAPHLETTER_WORKSPACE = env;
});

function request(path: string, method = "GET") {
  return proxy(new NextRequest("https://example.invalid" + path, { method }));
}

test("public routing allows only the sample submission, quota and reference reads", () => {
  for (const path of [
    "/api/try-it-out/demo/quota",
    "/api/scf/frameworks",
    "/api/scf/frameworks/nist",
    "/api/scf/controls/search?query=access",
    "/api/scf/controls/IAC-01",
    "/api/scf/assessment-objectives",
    "/api/scf/assessment-objectives/1",
    "/api/scf/stats",
    "/api/scf/erl",
    "/api/scf/evidence-requests",
  ]) {
    for (const method of ["GET", "HEAD"]) {
      assert.equal(request(path, method).headers.get("x-middleware-next"), "1", path);
    }
    assert.equal(request(path, "POST").status, 410, path);
  }
  assert.equal(request("/api/try-it-out/demo", "POST").headers.get("x-middleware-next"), "1");
  assert.equal(request("/api/try-it-out/demo").status, 410);
  for (const path of [
    "/api",
    "/api/scf/import",
    "/api/evidence/",
    "/api/admin",
    "/api/user/profile",
    "/api/unknown",
  ]) {
    for (const method of ["GET", "HEAD", "POST", "PATCH", "DELETE"]) {
      assert.equal(request(path, method).status, 410, path);
    }
  }
});

test("account actions stop before reading form data or contacting a provider", async () => {
  for (const action of [signIn, signUp, signOut]) {
    await assert.rejects(action(new FormData()), {
      message: "NEXT_REDIRECT",
      digest: /\/privacy#former-accounts;/,
    });
  }
});

test("private routes only pass through to workspace authentication after explicit opt-in", () => {
  const path = "/auth/callback?code=old&email=old%40example.invalid";
  assert.equal(
    request(path).headers.get("location"),
    "https://example.invalid/privacy#former-accounts"
  );
  assert.equal(request("/auth", "POST").status, 410);
  process.env.NEXT_PUBLIC_GRAPHLETTER_WORKSPACE = "false";
  assert.equal(request("/api/user/profile").status, 410);
  process.env.NEXT_PUBLIC_GRAPHLETTER_WORKSPACE = "enabled";
  for (const url of [path, "/dashboard", "/api/user/profile"]) {
    assert.equal(request(url).headers.get("x-middleware-next"), "1");
  }
  assert.equal(request("/api/evidence/upload-only", "POST").headers.get("x-middleware-next"), "1");
});
