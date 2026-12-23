// Tamper-evident Privacy Receipt using standard Web Crypto (SHA-256 hash chain + ECDSA P-256).
// Records ONLY origins, timestamps, decisions, and field names (never private field values),
// giving visitors portable, cryptographically verifiable proof of what left their browser.

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function toBase64Url(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str) {
  const padded = String(str || "").replace(/-/g, "+").replace(/_/g, "/") + "===".slice((String(str || "").length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out.buffer;
}

async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return toHex(digest);
}

/** Canonical JSON for deterministic hashing and signature verification across engines. */
function canonicalEntry(item) {
  return JSON.stringify({
    index: item.index,
    at: item.at,
    kind: item.kind,
    peer: item.peer,
    origin: item.origin,
    sent: [...(item.sent || [])].sort(),
    withheld: [...(item.withheld || [])].sort(),
    note: item.note,
    prevHash: item.prevHash,
  });
}

let sessionKeyPromise = null;

export class Receipt {
  static PROTOCOL = "opendoor-privacy-receipt/v1";
  static GENESIS_HASH = "0".repeat(64);

  /** Ephemeral in-memory ECDSA P-256 keypair for this browser tab session. */
  static getSessionKeyPair() {
    sessionKeyPromise ??= globalThis.crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      true,
      ["sign", "verify"]
    );
    return sessionKeyPromise;
  }

  /**
   * Build and cryptographically sign a verifiable privacy receipt from Ledger entries.
   * Contains field identifiers only—never private values.
   */
  static async generate(entries, siteOrigin = globalThis.location?.origin || "https://opendoor-frontdoor.vercel.app") {
    const chain = [];
    let prevHash = Receipt.GENESIS_HASH;
    for (let i = 0; i < entries.length; i += 1) {
      const e = entries[i];
      const item = {
        index: i + 1,
        at: String(e.at || new Date().toISOString()),
        kind: String(e.kind || "unknown"),
        peer: String(e.peer || ""),
        origin: String(e.origin || ""),
        sent: [...(e.sent || [])].sort(),
        withheld: [...(e.withheld || [])].sort(),
        note: String(e.note || ""),
        prevHash,
      };
      item.hash = await sha256Hex(canonicalEntry(item));
      prevHash = item.hash;
      chain.push(item);
    }

    const issuedAt = new Date().toISOString();
    const summary = {
      totalEvents: chain.length,
      sentCount: chain.filter((c) => c.kind === "sent").length,
      blockedCount: chain.filter((c) => c.kind === "blocked").length,
      declinedCount: chain.filter((c) => c.kind === "declined").length,
      privateValuesIncluded: false,
      scope: "Contacts with community services. Chat messages sent to the AI service are not listed.",
    };

    const headPayload = JSON.stringify({
      protocol: Receipt.PROTOCOL,
      issuerOrigin: siteOrigin,
      issuedAt,
      headHash: prevHash,
      eventCount: chain.length,
    });
    const payloadHash = await sha256Hex(headPayload);

    const { privateKey, publicKey } = await Receipt.getSessionKeyPair();
    const sigBuffer = await globalThis.crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      privateKey,
      new TextEncoder().encode(headPayload)
    );
    const publicKeyJwk = await globalThis.crypto.subtle.exportKey("jwk", publicKey);

    return {
      protocol: Receipt.PROTOCOL,
      issuerOrigin: siteOrigin,
      issuedAt,
      summary,
      headHash: prevHash,
      payloadHash,
      chain,
      proof: {
        algorithm: "ECDSA-P256-SHA256",
        publicKeyJwk,
        signature: toBase64Url(sigBuffer),
      },
    };
  }

  /**
   * Deterministically verify a receipt's SHA-256 hash chain, head hash, and ECDSA P-256 signature.
   *
   * :return: { valid: boolean, errors: string[], eventCount: number }
   */
  static async verify(receipt) {
    const errors = [];
    if (!receipt || typeof receipt !== "object") {
      return { valid: false, errors: ["Receipt is not a valid JSON object."], eventCount: 0 };
    }
    if (receipt.protocol !== Receipt.PROTOCOL) {
      errors.push(`Unsupported receipt protocol '${receipt.protocol || "(missing)"}'.`);
    }
    if (!Array.isArray(receipt.chain)) {
      return { valid: false, errors: [...errors, "Receipt is missing its event 'chain' array."], eventCount: 0 };
    }

    let prevHash = Receipt.GENESIS_HASH;
    for (let i = 0; i < receipt.chain.length; i += 1) {
      const item = receipt.chain[i];
      if (!item || typeof item !== "object") {
        errors.push(`Event #${i + 1} is malformed.`);
        continue;
      }
      if (item.prevHash !== prevHash) {
        errors.push(`Broken chain link at event #${i + 1}: prevHash does not match event #${i}.`);
      }
      const expectedHash = await sha256Hex(canonicalEntry(item));
      if (item.hash !== expectedHash) {
        errors.push(`Tampered event #${i + 1} (${item.peer || "unknown"}): SHA-256 hash mismatch.`);
      }
      prevHash = item.hash || expectedHash;
    }

    if (receipt.headHash !== prevHash) {
      errors.push("Receipt headHash does not match the final event hash in the chain.");
    }

    const headPayload = JSON.stringify({
      protocol: receipt.protocol,
      issuerOrigin: receipt.issuerOrigin,
      issuedAt: receipt.issuedAt,
      headHash: receipt.headHash,
      eventCount: receipt.chain.length,
    });

    try {
      const jwk = receipt.proof?.publicKeyJwk;
      const sig = receipt.proof?.signature;
      if (!jwk || !sig) {
        errors.push("Missing cryptographic ECDSA proof or public key.");
      } else {
        const pubKey = await globalThis.crypto.subtle.importKey(
          "jwk",
          jwk,
          { name: "ECDSA", namedCurve: "P-256" },
          false,
          ["verify"]
        );
        const sigOk = await globalThis.crypto.subtle.verify(
          { name: "ECDSA", hash: "SHA-256" },
          pubKey,
          fromBase64Url(sig),
          new TextEncoder().encode(headPayload)
        );
        if (!sigOk) {
          errors.push("Cryptographic ECDSA-P256 signature verification failed (header or chain was altered).");
        }
      }
    } catch (err) {
      errors.push(`Signature check error: ${String(err?.message || err)}`);
    }

    return {
      valid: errors.length === 0,
      errors,
      eventCount: receipt.chain.length,
    };
  }

  /** Format a plain-language text receipt suitable for copying or keeping. */
  static toPlainText(receipt) {
    const lines = [
      `OPEN DOOR PRIVACY RECEIPT (${receipt.protocol})`,
      `Issued: ${receipt.issuedAt}`,
      `Origin: ${receipt.issuerOrigin}`,
      `Events: ${receipt.summary.totalEvents} (${receipt.summary.sentCount} sent, ${receipt.summary.blockedCount} blocked, ${receipt.summary.declinedCount} declined)`,
      `Covers: ${receipt.summary.scope}`,
      `Chain Head SHA-256: ${receipt.headHash}`,
      `ECDSA-P256 Signature: ${receipt.proof.signature.slice(0, 32)}...`,
      "------------------------------------------------------------",
    ];
    if (!receipt.chain.length) {
      lines.push("No community service was contacted during this session.");
    }
    for (const c of receipt.chain) {
      lines.push(
        `#${c.index} [${c.kind.toUpperCase()}] ${c.peer} (${c.origin}) @ ${c.at}`,
        `   Shared fields: ${c.sent.length ? c.sent.join(", ") : "none"}`,
        `   Withheld fields: ${c.withheld.length ? c.withheld.join(", ") : "none"}`,
        `   Event SHA-256: ${c.hash.slice(0, 24)}...`
      );
    }
    return lines.join("\n");
  }
}
