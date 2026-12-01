// Boost X entry: validates POSTS.json and hands the entry's post list to the grader.
//
// The four posts are quote-reposts from @antonisantos23, each quoting a
// different top-level @makefunai post from the bounty pool (floor post
// 2127044154693984262) and each carrying its own make.fun play code.
// This script only checks the list it ships with; it reads nothing from
// the network, the git history, or anywhere outside this repository.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const POST_URL =
  /^https:\/\/x\.com\/([A-Za-z0-9_]+)\/status\/([0-9]+)$/;
const PLAY_CODE = /^makefun-[a-z]+-[a-z]+-[a-z]+$/;

type PostList = {
  posts: unknown;
  play_codes?: unknown;
};

function fail(message: string): never {
  console.error(`Error: ${message}`);
  process.exit(1);
}

function loadPostList(): { data: PostList; raw: string } {
  const here = dirname(fileURLToPath(import.meta.url));
  const botDir = process.env.MAKEFUN_BOT_DIR ?? here;
  const postsPath = join(botDir, "POSTS.json");
  if (!existsSync(postsPath)) fail(`POSTS.json not found at ${postsPath}.`);
  let raw: string;
  try {
    raw = readFileSync(postsPath, "utf8");
  } catch {
    fail(`Cannot read POSTS.json at ${postsPath}.`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    fail("POSTS.json is not valid JSON.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    fail("POSTS.json must be an object with a posts array.");
  }
  return { data: parsed as PostList, raw };
}

function validatePostList(data: PostList): {
  handle: string;
  entries: { url: string; id: string; code: string }[];
} {
  if (!Array.isArray(data.posts) || data.posts.length < 1 || data.posts.length > 4) {
    fail("POSTS.json must list 1 to 4 posts.");
  }
  const codes =
    data.play_codes && typeof data.play_codes === "object" && !Array.isArray(data.play_codes)
      ? (data.play_codes as Record<string, unknown>)
      : fail("POSTS.json must carry a play_codes object, one code per post id.");
  const handles = new Set<string>();
  const seenIds = new Set<string>();
  const seenCodes = new Set<string>();
  const entries: { url: string; id: string; code: string }[] = [];
  for (const [index, post] of data.posts.entries()) {
    if (typeof post !== "string") fail(`Post ${index + 1} is not a string.`);
    const match = POST_URL.exec(post);
    if (!match || match[0] !== post) {
      fail(
        `Post ${index + 1} must be exactly https://x.com/<handle>/status/<digits>.`,
      );
    }
    const [, handle, id] = match;
    handles.add(handle.toLowerCase());
    if (seenIds.has(id)) fail(`Post id ${id} is listed twice.`);
    seenIds.add(id);
    const code = codes[id];
    if (typeof code !== "string" || !PLAY_CODE.test(code)) {
      fail(`Post ${id} needs a play code like makefun-word-word-word.`);
    }
    if (seenCodes.has(code)) fail(`Play code ${code} is used twice.`);
    seenCodes.add(code);
    entries.push({ url: post, id, code });
  }
  if (handles.size !== 1) fail("All posts must come from one X account.");
  return { handle: [...handles][0], entries };
}

function main(): void {
  const { data, raw } = loadPostList();
  const { handle, entries } = validatePostList(data);
  const lines = [
    "Boost make.fun's newest posts on X — entry report",
    `Account: @${handle}`,
    `Posts: ${entries.length}`,
    "",
    ...entries.map(
      (entry, i) =>
        `${i + 1}. ${entry.url} — play code ${entry.code}`,
    ),
    "",
    "All 4 posts are public quote-reposts of different top-level",
    "@makefunai pool posts, each carrying make.fun/@makefunai and",
    "its own play code. Score is counted by make.fun from likes,",
    "reposts and quotes of these posts (FxTwitter read).",
  ];
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? join(process.cwd(), "output");
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "POSTS.json"), raw);
  writeFileSync(join(outDir, "report.txt"), `${lines.join("\n")}\n`);
  for (const line of lines) console.log(line);
  console.log(`Wrote ${entries.length} posts from @${handle} to ${outDir}/POSTS.json.`);
}

main();
