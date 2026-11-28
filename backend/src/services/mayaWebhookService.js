import crypto from "node:crypto";

function flattenObject(
  obj,
  prefix = "",
  result = []
) {
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix
      ? `${prefix}.${key}`
      : key;

    if (
      value === null ||
      value === "" ||
      value === undefined ||
      (
        Array.isArray(value) &&
        value.length === 0
      ) ||
      (
        typeof value === "object" &&
        !Array.isArray(value) &&
        Object.keys(value).length === 0
      )
    ) {
      continue;
    }

    if (typeof value === "object") {
      flattenObject(
        value,
        fullKey,
        result
      );
    } else {
      result.push(
        `${fullKey}=${String(value)}`
      );
    }
  }

  return result;
}

function getPublicKeys() {
  return [
    process.env.MAYA_WEBHOOK_PUBLIC_KEY_1,
    process.env.MAYA_WEBHOOK_PUBLIC_KEY_2
  ]
    .filter(
      key =>
        typeof key === "string" &&
        key.trim()
    )
    .map(key =>
      key.trim().replace(/\\n/g, "\n")
    );
}

export function verifyMayaWebhook(req) {
  try {
    const signatureHeader =
      req.headers["x-maya-webhook-signature"];

    const timestamp =
      req.headers["x-maya-webhook-timestamp"];

    if (
      typeof signatureHeader !== "string" ||
      typeof timestamp !== "string"
    ) {
      console.error(
        "MAYA WEBHOOK: Missing signature headers."
      );

      return false;
    }

    let timestampNumber = Number(timestamp);

    if (!Number.isFinite(timestampNumber)) {
      console.error(
        "MAYA WEBHOOK: Invalid timestamp."
      );

      return false;
    }

    if (timestampNumber < 1000000000000) {
      timestampNumber *= 1000;
    }

    const difference = Math.abs(
      Date.now() - timestampNumber
    );

    if (difference > 5 * 60 * 1000) {
      console.error(
        "MAYA WEBHOOK: Timestamp expired."
      );

      return false;
    }

    const parts = {};

    signatureHeader
      .split(",")
      .forEach(part => {
        const index = part.indexOf("=");

        if (index !== -1) {
          const key = part
            .slice(0, index)
            .trim();

          const value = part
            .slice(index + 1)
            .trim();

          parts[key] = value;
        }
      });

    const nonce = parts.nonce;
    const signature = parts.v1;

    if (!nonce || !signature) {
      console.error(
        "MAYA WEBHOOK: Missing nonce or signature."
      );

      return false;
    }

    if (
      !/^[a-fA-F0-9]+$/.test(signature) ||
      signature.length % 2 !== 0
    ) {
      console.error(
        "MAYA WEBHOOK: Invalid signature format."
      );

      return false;
    }

    if (
      !req.body ||
      typeof req.body !== "object" ||
      Array.isArray(req.body)
    ) {
      console.error(
        "MAYA WEBHOOK: Invalid request body."
      );

      return false;
    }

    const flattened = flattenObject(req.body)
      .sort()
      .join("&");

    const signedMessage =
      `${flattened}&nonce=${nonce}`;

    const publicKeys = getPublicKeys();

    if (publicKeys.length === 0) {
      console.error(
        "MAYA WEBHOOK: Public keys are missing."
      );

      return false;
    }

    const signatureBuffer = Buffer.from(
      signature,
      "hex"
    );

    const messageBuffer = Buffer.from(
      signedMessage,
      "utf8"
    );

    const verified = publicKeys.some(publicKey => {
      try {
        return crypto.verify(
          "RSA-SHA256",
          messageBuffer,
          publicKey,
          signatureBuffer
        );

      } catch (error) {
        console.error(
          "MAYA PUBLIC KEY ERROR:",
          error.message
        );

        return false;
      }
    });

    if (!verified) {
      console.error(
        "MAYA WEBHOOK: Signature verification failed."
      );

      return false;
    }

    console.log(
      "MAYA WEBHOOK: Signature verified."
    );

    return true;

  } catch (error) {
    console.error(
      "MAYA WEBHOOK VERIFICATION ERROR:",
      error.message
    );

    return false;
  }
}