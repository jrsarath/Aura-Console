# Hardware-in-the-Loop (HIL) Verification Checklist — ESP32 / Matter

Manual bench verification checklist for real ESP32-C6 / ESP32-S3 hardware (Spec §10.2 #2):

- [ ] `--toolchain` exits `0` with supported `esptool.py` and `esp-matter-mfg-tool` versions.
- [ ] `--preflight` exits `0` with reachable API and accessible USB serial port.
- [ ] `--dry-run --job=<id>` validates specification without claiming or touching the board.
- [ ] `esp-matter` provider reads pre-write MAC (`read_mac`), generates local CSPRNG passcode/discriminator inside `0o700` job dir, flashes manufacturing partition, reads back partition and verifies byte-for-byte SHA-256, and re-reads post-write MAC.
- [ ] Resulting `MatterManufacturingCredential` shows `hardwareVerification: manufacturing_verified` and zero secret fields in API payload or PostgreSQL.
- [ ] Unplugging USB mid-flash reports `TARGET_NOT_CONNECTED` or `PROVISIONING_TOOL_FAILED`, leaves job non-terminal `failed`, and releases `TargetLock`.
- [ ] Selecting `production` credential profile fails eagerly with `CONFIGURATION_INVALID` without falling back to `development` or `mock`.
