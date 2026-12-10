import os from "node:os";
import path from "node:path";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
import { test, afterEach } from "node:test";

import EventStore from "../eventStore.js";

const tempDirs = [];

async function createStore() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "tiktok-event-store-"));
  tempDirs.push(dir);

  const store = new EventStore({ dataDir: dir });
  await store.init();
  return store;
}

afterEach(async () => {
  await Promise.all(
    tempDirs
      .splice(0)
      .map((dir) => fs.rm(dir, { force: true, recursive: true })),
  );
});

test("phân event vào file JSONL theo ngày, phiên và type", async () => {
  const store = await createStore();
  await store.startSession();

  await Promise.all([
    store.append({ type: "chat", id: "event-1" }),
    store.append({ type: "gift", id: "event-2" }),
    store.append({ type: "chat", id: "event-3" }),
  ]);
  await store.flush();

  const dateFolder = (await fs.readdir(tempDirs[0]))[0];
  assert.match(dateFolder, /^\d{2}-\d{2}-\d{4}$/);

  const sessionTimestamp = store.sessionTimestamp;
  const chatPath = path.join(
    tempDirs[0],
    dateFolder,
    `${sessionTimestamp}`,
    "chat.jsonl",
  );
  const giftPath = path.join(
    tempDirs[0],
    dateFolder,
    `${sessionTimestamp}`,
    "gift.jsonl",
  );

  assert.deepEqual(
    (await fs.readFile(chatPath, "utf8"))
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line).id),
    ["event-1", "event-3"],
  );
  assert.deepEqual(
    (await fs.readFile(giftPath, "utf8"))
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line).id),
    ["event-2"],
  );
});

test("mỗi phiên dùng timestamp riêng và giữ lại file phiên trước", async () => {
  const store = await createStore();

  await store.startSession();
  await store.append({ type: "chat", id: "event-1" });
  await store.flush();
  const firstTimestamp = store.sessionTimestamp;

  await store.startSession();
  await store.append({ type: "chat", id: "event-2" });
  await store.flush();

  assert.notEqual(firstTimestamp, store.sessionTimestamp);
  const dateFolders = await fs.readdir(tempDirs[0]);
  const sessionDirectories = [];
  for (const dateFolder of dateFolders) {
    sessionDirectories.push(
      ...(await fs.readdir(path.join(tempDirs[0], dateFolder))),
    );
  }

  assert.equal(sessionDirectories.length, 2);
  assert.ok(sessionDirectories.includes(`${firstTimestamp}`));
  assert.ok(sessionDirectories.includes(`${store.sessionTimestamp}`));
  assert.deepEqual(
    await fs.readdir(
      path.join(tempDirs[0], dateFolders[0], `${firstTimestamp}`),
    ),
    ["chat.jsonl"],
  );
});

test("sanitize type không cho phép thoát khỏi thư mục dữ liệu", async () => {
  const store = await createStore();
  await store.startSession();
  await store.append({ id: "event-1", type: "../secret/type" });
  await store.flush();

  const dateFolder = (await fs.readdir(tempDirs[0]))[0];
  const sessionDirectory = path.join(
    tempDirs[0],
    dateFolder,
    `${store.sessionTimestamp}`,
  );
  assert.deepEqual(await fs.readdir(sessionDirectory), ["_secret_type.jsonl"]);
});
