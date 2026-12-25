import assert from "node:assert/strict";
import test from "node:test";

import { shouldPollNow, unwrapListResponse, countUnreadNotifications } from "../shared/lib/monitoring-helpers.ts";

test("shouldPollNow pauses polling when hidden, unauthenticated, or auto-refresh disabled", () => {
  assert.equal(shouldPollNow("visible", true), true);
  assert.equal(shouldPollNow("hidden", true), false);
  assert.equal(shouldPollNow("visible", false), false);
  assert.equal(shouldPollNow("visible", true, false), false);
  assert.equal(shouldPollNow("visible", true, true), true);
});

test("unwrapListResponse and countUnreadNotifications handle array or { data } payloads safely", () => {
  assert.deepEqual(unwrapListResponse([{ id: 1 }]), [{ id: 1 }]);
  assert.deepEqual(unwrapListResponse({ data: [{ id: 2 }] }), [{ id: 2 }]);
  assert.deepEqual(unwrapListResponse(null), []);

  assert.equal(
    countUnreadNotifications([{ isRead: false }, { isRead: true }, { isRead: false }]),
    2
  );
});
