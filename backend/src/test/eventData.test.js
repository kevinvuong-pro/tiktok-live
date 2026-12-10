import { test } from "node:test";
import assert from "node:assert/strict";

import { selectEventData } from "../eventData.js";

test("chỉ giữ các field cần thiết để hiển thị event", () => {
  const result = selectEventData("chat", {
    comment: "Xin chào",
    content: "duplicate",
    common: {
      roomId: "room-1",
      signature: "large payload",
    },
    user: {
      nickname: "Viewer",
      uniqueId: "viewer_1",
      secretInternalField: "remove me",
      avatarThumb: "https://example.test/avatar.jpg",
    },
  });

  assert.deepEqual(result, {
    comment: "Xin chào",
    room: { roomId: "room-1" },
    user: {
      nickname: "Viewer",
      uniqueId: "viewer_1",
      avatar: "https://example.test/avatar.jpg",
    },
  });
  assert.equal(JSON.stringify(result).includes("large payload"), false);
  assert.equal(JSON.stringify(result).includes("secretInternalField"), false);
});
