const assert = require("node:assert/strict");
const test = require("node:test");

const { testSmtp, testWebhook } = require("../src/modules/integrations/integrations.service");
const { getSignedScreenshotFile } = require("../src/modules/screenshots/screenshots.service");

test("integrations.service rejects disallowed SMTP port and internal webhook URLs", async () => {
  const badPort = await testSmtp({ host: "smtp.example.com", port: 22 });
  assert.equal(badPort.status, 400);
  assert.equal(badPort.body.success, false);

  const badWebhook = await testWebhook({ url: "http://127.0.0.1:8080/hook" });
  assert.equal(badWebhook.status, 400);
  assert.equal(badWebhook.body.success, false);
});

test("getSignedScreenshotFile rejects non-numeric IDs with 400", async () => {
  await assert.rejects(
    () => getSignedScreenshotFile({ rawId: "../etc", exp: "9999999999", sig: "abc" }),
    (err) => err.status === 400
  );
});
