# Manufacturing Bench Setup — `@aura/manufacturing-agent`

## Prerequisites
- Node.js 22+
- `esptool.py` (3.x / 4.x / 5.x) on `PATH`
- `esp-matter-mfg-tool` (1.x / 2.x) on `PATH` (for `esp-matter` provider)
- Agent bearer credential minted via `pnpm --filter @aura/api cli:create-agent` or `/admin/agent-credentials`

## Configuration (`apps/manufacturing-agent/.env`)
```bash
AURA_API_URL=http://localhost:3010
AURA_AGENT_ID=bench-01
AURA_AGENT_TOKEN=<one-time-token>
AURA_AGENT_PROVIDER=esp-matter   # mock | esptool | esp-matter (no default)
AURA_AGENT_SERIAL_PORT=/dev/cu.usbserial-0001
```

## Verification Commands
```bash
pnpm --filter @aura/manufacturing-agent start -- --toolchain
pnpm --filter @aura/manufacturing-agent start -- --preflight
pnpm --filter @aura/manufacturing-agent start -- --dry-run --job=<jobId>
pnpm --filter @aura/manufacturing-agent start -- --once
```
