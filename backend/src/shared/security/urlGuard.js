const dns = require("node:dns").promises;
const net = require("node:net");

const BLOCKED_HOST_SUFFIXES = [".local", ".internal", ".localhost", ".localdomain"];

function isPrivateIPv4(ip) {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isPrivateIP(rawIp) {
  const ip = String(rawIp || "").trim().replace(/^\[|\]$/g, "").toLowerCase();
  const family = net.isIP(ip);
  if (family === 4) return isPrivateIPv4(ip);
  if (family === 6) {
    if (ip === "::1" || ip === "::") return true;
    // IPv4-mapped IPv6 e.g. ::ffff:127.0.0.1 or ::ffff:7f00:1
    if (ip.startsWith("::ffff:")) {
      const tail = ip.slice(7);
      if (net.isIP(tail) === 4) return isPrivateIPv4(tail);
      const hex = tail.split(":");
      if (hex.length === 2) {
        const hi = Number.parseInt(hex[0], 16);
        const lo = Number.parseInt(hex[1], 16);
        if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
          return isPrivateIPv4(`${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`);
        }
      }
      return true;
    }
    if (ip.startsWith("fc") || ip.startsWith("fd") || ip.startsWith("fe8") || ip.startsWith("fe9") || ip.startsWith("fea") || ip.startsWith("feb")) {
      return true;
    }
    return false;
  }
  return true;
}

async function assertSafeTargetUrl(rawUrl, options = {}) {
  const allowPrivate =
    options.allowPrivate ?? String(process.env.ALLOW_PRIVATE_TARGETS || "false").toLowerCase() === "true";
  const dnsLookup = options.dnsLookup ?? ((host) => dns.lookup(host, { all: true }));

  let parsed;
  try {
    parsed = new URL(String(rawUrl || "").trim());
  } catch {
    throw new Error("URL tidak valid.");
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new Error("Hanya protokol http:// atau https:// yang diizinkan.");
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!hostname) {
    throw new Error("Hostname URL tidak valid.");
  }

  if (!allowPrivate) {
    if (hostname === "localhost" || BLOCKED_HOST_SUFFIXES.some((s) => hostname.endsWith(s))) {
      throw new Error("Target host internal atau lokal tidak diizinkan (SSRF guard).");
    }

    if (net.isIP(hostname)) {
      if (isPrivateIP(hostname)) {
        throw new Error("Alamat IP privat/internal tidak diizinkan (SSRF guard).");
      }
    } else if (options.dnsLookup || options.resolveDns) {
      const records = await dnsLookup(hostname);
      for (const rec of records || []) {
        if (isPrivateIP(rec.address)) {
          throw new Error("Domain mengarah ke alamat IP privat/internal (SSRF guard).");
        }
      }
    }
  }

  return parsed;
}

module.exports = { assertSafeTargetUrl, isPrivateIP };
