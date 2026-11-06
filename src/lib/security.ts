function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary);
}

function base64ToBytes(value: string) {
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

/** Store a password verifier, never the password itself. */
export async function hashPassword(password: string) {
  if (!crypto?.subtle) throw new Error("Secure password storage is unavailable in this environment");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 120_000, hash: "SHA-256" }, material, 256);
  return `pbkdf2-sha256$120000$${bytesToBase64(salt)}$${bytesToBase64(new Uint8Array(bits))}`;
}

/** Verify a password against a stored PBKDF2 verifier. */
export async function verifyPassword(password: string, storedHash: string | null | undefined) {
  if (!storedHash || !crypto?.subtle) return false;
  const [algorithm, iterationsText, saltText, expectedText] = storedHash.split("$");
  const iterations = Number(iterationsText);
  if (algorithm !== "pbkdf2-sha256" || !Number.isFinite(iterations) || !saltText || !expectedText) {
    return false;
  }

  try {
    const material = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(password),
      "PBKDF2",
      false,
      ["deriveBits"],
    );
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt: base64ToBytes(saltText), iterations, hash: "SHA-256" },
      material,
      256,
    );
    const actual = new Uint8Array(bits);
    const expected = base64ToBytes(expectedText);
    if (actual.length !== expected.length) return false;

    let difference = 0;
    actual.forEach((value, index) => {
      difference |= value ^ expected[index];
    });
    return difference === 0;
  } catch {
    return false;
  }
}
