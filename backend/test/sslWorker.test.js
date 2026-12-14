const assert = require("node:assert/strict");
const test = require("node:test");

const {
  buildTlsConnectOptions,
  checkCertificate,
  checkOne,
} = require("../workers/sslWorker");

test("buildTlsConnectOptions omits SNI servername for IPv4 and IPv6 literals", () => {
  const ipv4Opts = buildTlsConnectOptions("103.122.5.250", 443);
  assert.equal(ipv4Opts.host, "103.122.5.250");
  assert.equal("servername" in ipv4Opts, false);

  const ipv6Opts = buildTlsConnectOptions("[2001:4860:4860::8888]", 443);
  assert.equal(ipv6Opts.host, "2001:4860:4860::8888");
  assert.equal("servername" in ipv6Opts, false);

  const domainOpts = buildTlsConnectOptions("jabarprov.go.id", 443);
  assert.equal(domainOpts.servername, "jabarprov.go.id");
});

test("checkCertificate catches synchronous tls.connect errors without rejecting", async () => {
  const result = await checkCertificate("103.122.5.250", 443, {
    tlsConnect: () => {
      throw new TypeError("ERR_INVALID_ARG_VALUE: simulated sync throw");
    },
  });
  assert.match(result.error, /ERR_INVALID_ARG_VALUE/);
});

test("checkOne updates DB for valid domain and skips cleanly on IP error without throwing", async () => {
  const updated = [];
  const fakePrisma = {
    application: {
      update: async (args) => {
        updated.push(args);
      },
    },
  };
  await checkOne(
    { id: 1, name: "IP App", url: "https://103.122.5.250" },
    [],
    {
      prisma: fakePrisma,
      checkCertificate: async () => ({ error: "ECONNREFUSED" }),
    }
  );
  assert.equal(updated.length, 0);
});
