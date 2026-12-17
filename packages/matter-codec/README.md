# `@aura/matter-codec` — Pure Matter 1.x Setup Payload Codec

Zero-dependency TypeScript implementation of:
- **Matter 1.x Base-38 QR Setup Payload** (88-bit LSB-first packing, `MT:` prefix) — `encodeQrPayload` & independent `decodeQrPayload`.
- **Matter 1.x 11-digit & 21-digit Manual Pairing Codes** with Verhoeff check digit — `encodeManualCode`, `decodeManualCode`, `formatManualCode`.
- **Passcode Validation** (`isValidPasscode` excluding all 12 spec-forbidden values).

Verified against official Matter 1.x and Espressif test vectors in `src/codec.test.ts`.
