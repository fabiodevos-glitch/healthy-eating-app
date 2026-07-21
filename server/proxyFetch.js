// A fetch()-like helper that works both:
//   1. In production (no proxy env vars) — uses native fetch directly.
//   2. In this dev sandbox, which requires an HTTP CONNECT proxy for outbound
//      traffic that Node's built-in fetch doesn't route through automatically
//      (unlike curl, which reads the standard *_proxy env vars). We shell out
//      to curl in that case — it's a system tool already proven reliable
//      against AH's edge/bot-protection in manual testing, whereas a hand
//      rolled TLS-over-CONNECT tunnel proved flaky (~1 in 5 requests came
//      back 403 for no discernible reason — almost certainly a TLS
//      fingerprinting quirk of the manual tunnel, not real rate limiting).
//
// This branch never runs outside this dev sandbox: it only activates when
// https_proxy/HTTPS_PROXY is set, which won't be the case once deployed.

const { execFile } = require("child_process");

function hasProxy() {
  return Boolean(process.env.https_proxy || process.env.HTTPS_PROXY);
}

const STATUS_MARKER = "__STATUS_CODE__:";

function curlFetch(url, options = {}) {
  return new Promise((resolve, reject) => {
    const args = ["-s", "-w", `\n${STATUS_MARKER}%{http_code}`, url];
    if (options.method) args.push("-X", options.method);
    for (const [key, value] of Object.entries(options.headers || {})) {
      args.push("-H", `${key}: ${value}`);
    }
    if (options.body) {
      args.push("--data-raw", options.body);
    }

    execFile(
      "curl",
      args,
      { maxBuffer: 20 * 1024 * 1024, timeout: 20000 },
      (err, stdout) => {
        if (err) return reject(err);
        const markerIndex = stdout.lastIndexOf(`\n${STATUS_MARKER}`);
        if (markerIndex === -1) {
          return reject(new Error("curlFetch: couldn't find status marker in output"));
        }
        const status = parseInt(
          stdout.slice(markerIndex + STATUS_MARKER.length + 1).trim(),
          10
        );
        const body = stdout.slice(0, markerIndex);
        resolve({
          ok: status >= 200 && status < 300,
          status,
          statusText: "",
          text: async () => body,
          json: async () => JSON.parse(body),
        });
      }
    );
  });
}

async function fetchJson(url, options = {}) {
  if (hasProxy()) {
    return curlFetch(url, options);
  }
  return fetch(url, options);
}

module.exports = { fetchJson };
