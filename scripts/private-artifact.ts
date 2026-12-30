import { CompactEncrypt, compactDecrypt } from "jose";

// Artifacts in the public repository are readable even if committing the
// approved change later fails. The key stays with the active administration run.
export async function sealCandidate(bytes: Uint8Array, key: string, release: string) {
  return new CompactEncrypt(bytes)
    .setProtectedHeader({ alg: "dir", enc: "A256GCM", kid: release })
    .encrypt(Buffer.from(key, "base64url"));
}

export async function openCandidate(sealed: string, key: string, release: string) {
  const { plaintext, protectedHeader } = await compactDecrypt(
    sealed,
    Buffer.from(key, "base64url"),
    {
      keyManagementAlgorithms: ["dir"],
      contentEncryptionAlgorithms: ["A256GCM"],
    },
  );
  if (protectedHeader.kid !== release) throw new Error("Das Paket gehört zu einem anderen Commit.");
  return plaintext;
}
