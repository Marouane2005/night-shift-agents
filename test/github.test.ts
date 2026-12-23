import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { GitHubSource } from "../src/github.ts";
import { makeTempDir } from "./helpers.ts";

const RAW_ISSUE = { number: 1, title: "T", body: null, state: "open", labels: [{ name: "bug" }], user: { login: "a" }, updated_at: "2026-01-01T00:00:00Z", html_url: "https://example.com/1" };
const RAW_PULL_REQUEST = { ...RAW_ISSUE, number: 2, pull_request: {} };

function createSource(context: TestContext, cacheMinutes: number, answers: Response[]) {
  const requests: Headers[] = [];
  const fakeFetch = async (_url: unknown, init?: RequestInit) => {
    assert.equal(init?.method ?? "GET", "GET");
    requests.push(new Headers(init?.headers));
    return answers[requests.length - 1];
  };
  const source = new GitHubSource({ cacheDir: makeTempDir(context), cacheMinutes, fetch: fakeFetch as typeof fetch });
  return { source, requests };
}

function budgetHeaders(remaining: number): Record<string, string> {
  return { etag: '"v1"', "x-ratelimit-remaining": String(remaining), "x-ratelimit-reset": String(Math.floor(Date.now() / 1000) + 600) };
}

test("reads every page of open items", async (context) => {
  const pullRequests = Array.from({ length: 100 }, (_, index) => ({ ...RAW_PULL_REQUEST, number: 200 - index }));
  const { source, requests } = createSource(context, 5, [Response.json(pullRequests), Response.json(pullRequests), Response.json([RAW_ISSUE])]);
  const list = await source.listIssues("demo/app");
  assert.deepEqual(list.issues.map(({ number }) => number), [1]);
  assert.equal(list.pullRequests, 200);
  assert.equal(list.truncated, false);
  assert.equal(requests.length, 3);
});

test("separates pull requests and serves a fresh response from the cache", async (context) => {
  const { source, requests } = createSource(context, 5, [Response.json([RAW_ISSUE, RAW_PULL_REQUEST], { headers: budgetHeaders(50) })]);
  const first = await source.listIssues("demo/app");
  const second = await source.listIssues("demo/app");
  assert.equal(first.pullRequests, 1);
  assert.deepEqual(first.issues.map(({ number, body, labels }) => ({ number, body, labels })), [{ number: 1, body: "", labels: ["bug"] }]);
  assert.deepEqual(second, first);
  assert.equal(requests.length, 1);
});

test("asks again with the saved etag and accepts 304", async (context) => {
  const { source, requests } = createSource(context, 0, [
    Response.json(RAW_ISSUE, { headers: budgetHeaders(50) }),
    new Response(null, { status: 304, headers: budgetHeaders(49) })
  ]);
  await source.getIssue({ repo: "demo/app", number: 1 });
  const again = await source.getIssue({ repo: "demo/app", number: 1 });
  assert.equal(again.title, "T");
  assert.equal(requests[1].get("if-none-match"), '"v1"');
});

test("stops sending requests when the budget is nearly used up", async (context) => {
  const { source, requests } = createSource(context, 0, [Response.json(RAW_ISSUE, { headers: budgetHeaders(5) })]);
  await source.getIssue({ repo: "demo/app", number: 1 });
  assert.ok(source.pausedUntil());
  await assert.rejects(source.getIssue({ repo: "demo/app", number: 2 }), /budget used up/);
  assert.equal(requests.length, 1);
});
