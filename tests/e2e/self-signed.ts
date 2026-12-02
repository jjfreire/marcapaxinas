// A throwaway self-signed certificate for https://localhost, made in memory
// when a test starts (no key in the repo, no openssl needed): an EC P-256
// key and a minimal X.509 v3 certificate encoded by hand in DER.
// The test server accepts it because the e2e web server runs with
// NODE_TLS_REJECT_UNAUTHORIZED=0 (playwright.config.ts).

import { generateKeyPairSync, randomBytes, sign } from "node:crypto";

function der(tag: number, ...content: Buffer[]): Buffer {
  const body = Buffer.concat(content);
  const n = body.length;
  const length =
    n < 0x80 ? Buffer.from([n]) : n < 0x100 ? Buffer.from([0x81, n]) : Buffer.from([0x82, n >> 8, n & 0xff]);
  return Buffer.concat([Buffer.from([tag]), length, body]);
}

const seq = (...c: Buffer[]) => der(0x30, ...c);

function oid(dotted: string): Buffer {
  const [a, b, ...rest] = dotted.split(".").map(Number);
  const bytes = [40 * a + b];
  for (const v of rest) {
    const chunk = [v & 0x7f];
    for (let x = v >> 7; x > 0; x >>= 7) chunk.unshift((x & 0x7f) | 0x80);
    bytes.push(...chunk);
  }
  return der(0x06, Buffer.from(bytes));
}

// UTCTime, YYMMDDHHMMSSZ (valid for years before 2050).
function utcTime(d: Date): Buffer {
  const s = d.toISOString().replace(/[-:T]/g, "").slice(2, 14) + "Z";
  return der(0x17, Buffer.from(s, "ascii"));
}

export function selfSignedCert(commonName = "localhost"): { key: string; cert: string } {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const ecdsaWithSha256 = seq(oid("1.2.840.10045.4.3.2"));
  const name = seq(der(0x31, seq(oid("2.5.4.3"), der(0x0c, Buffer.from(commonName, "utf8")))));
  const serial = randomBytes(8);
  // A positive INTEGER in minimal DER: top bit clear, and never a
  // leading zero byte (that's "illegal padding", ~1 in 128 runs).
  serial[0] = (serial[0] & 0x7f) | 0x40;
  const now = Date.now();
  const san = seq(
    oid("2.5.29.17"),
    der(0x04, seq(der(0x82, Buffer.from(commonName, "ascii")), der(0x87, Buffer.from([127, 0, 0, 1])))),
  );

  const tbs = seq(
    der(0xa0, der(0x02, Buffer.from([2]))), // version 3
    der(0x02, serial),
    ecdsaWithSha256,
    name,
    seq(utcTime(new Date(now - 60_000)), utcTime(new Date(now + 24 * 3600_000))),
    name,
    publicKey.export({ type: "spki", format: "der" }),
    der(0xa3, seq(san)),
  );
  const signature = sign("sha256", tbs, privateKey); // DER ECDSA signature
  const certDer = seq(tbs, ecdsaWithSha256, der(0x03, Buffer.from([0]), signature));

  const pem = certDer.toString("base64").match(/.{1,64}/g)!.join("\n");
  return {
    key: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
    cert: `-----BEGIN CERTIFICATE-----\n${pem}\n-----END CERTIFICATE-----\n`,
  };
}
