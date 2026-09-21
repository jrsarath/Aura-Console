#!/usr/bin/env node
/*
  Script: register-firmware.ts
  Scans the firmware directory (FIRMWARE_DIR) and registers firmware files into MongoDB
  - Finds files under <FIRMWARE_DIR>/<device>/*.bin
  - Derives a version from filename (strips leading firmware- or firmware_ and .bin)
  - Upserts a FirmwareModel record with a device, filename, version, size, path

  Usage:
    tsx src/scripts/register-firmware.ts [--device=<device>] [--dir=<path>] [--dry-run]

  Flags:
    --device, -d Scan only a specific device subfolder
    --dir Override the firmware directory
    --dry-run doesn't write to the database; just report what would be done
    --help Show this help and exit
*/

import 'dotenv/config';
import { join } from 'path';
import { stat, readdir } from 'fs/promises';
import { existsSync } from 'fs';
import { connect } from 'mongoose';
import minimist from 'minimist';
import { dbConnection } from '@database';
import { logger } from '@utils/logger';
import { FIRMWARE_DIR } from '@config';
import FirmwareModel from '@modules/ota/firmware.model';

type Options = {
  device?: string;
  dir?: string;
  dryRun?: boolean;
  help?: boolean;
};

const argv = minimist(process.argv.slice(2), {
  string: ['device', 'dir'],
  boolean: ['dry-run', 'help'],
  alias: { d: 'device' },
  default: { 'dry-run': false },
});

const options: Options = {
  device: argv.device as string | undefined,
  dir: argv.dir as string | undefined,
  dryRun: argv['dry-run'] as boolean,
  help: argv.help as boolean,
};

if (options.help) {
  console.log('Usage: register-firmware [--device=(device)] [--dir=(path)] [--dry-run]');
  process.exit(0);
}

async function scanAndRegister(opts: Options) {
  const firmwareDir = opts.dir ? join(process.cwd(), opts.dir) : join(__dirname, '..', '..', FIRMWARE_DIR);

  if (!existsSync(firmwareDir)) {
    logger.warn(`Firmware directory does not exist: ${firmwareDir}`);
    return;
  }

  let connected = false;
  if (!opts.dryRun) {
    // initialize DB connection
    await connect(dbConnection.url);
    connected = true;
  } else {
    logger.info('Running in dry-run mode; database writes will be skipped');
  }

  const dirents = await readdir(firmwareDir, { withFileTypes: true });
  const devices = dirents.filter(d => d.isDirectory()).map(d => d.name);

  const toProcess = opts.device ? devices.filter(d => d === opts.device) : devices;
  if (opts.device && toProcess.length === 0) {
    logger.warn(`Device '${opts.device}' not found under ${firmwareDir}`);
    return;
  }

  let total = 0;

  for (const device of toProcess) {
    const deviceDir = join(firmwareDir, device);
    let dirents = [] as any[];
    try {
      dirents = await readdir(deviceDir, { withFileTypes: true });
    } catch (err) {
      logger.error(`Failed reading device directory ${deviceDir}: ${err}`);
      continue;
    }

    // Process files directly under device/ (legacy layout)
    for (const d of dirents) {
      try {
        if (d.isFile() && d.name.toLowerCase().endsWith('.bin')) {
          const item = d.name;
          const p = join(deviceDir, item);
          const s = await stat(p);
          const versionFromFilename = item.replace(/^(firmware[-_])?/, '').replace(/\.bin$/i, '');

          if (opts.dryRun) {
            logger.info(`[dry-run] Found ${device}/${item} (version=${versionFromFilename}, size=${s.size})`);
          } else {
            const existing = await FirmwareModel.findOne({ device, filename: item });
            if (existing) {
              let changed = false;
              if (existing.size !== s.size) {
                existing.size = s.size;
                changed = true;
              }
              if (existing.path !== p) {
                existing.path = p;
                changed = true;
              }
              if ((existing.version || '') !== (versionFromFilename || '')) {
                existing.version = versionFromFilename || null;
                changed = true;
              }
              if (changed) {
                await existing.save();
                logger.info(`Updated firmware record: ${device}/${item}`);
              } else {
                logger.debug(`No change for firmware record: ${device}/${item}`);
              }
            } else {
              await FirmwareModel.create({ device, filename: item, version: versionFromFilename || null, size: s.size, path: p });
              logger.info(`Created firmware record: ${device}/${item}`);
            }
          }

          total++;
        }

        // If it's a directory, treat it as a version folder and scan inside
        if (d.isDirectory()) {
          const versionDir = join(deviceDir, d.name);
          let filesInside: string[] = [];
          try {
            filesInside = await readdir(versionDir);
          } catch (err) {
            logger.error(`Failed reading version directory ${versionDir}: ${err}`);
            continue;
          }

          for (const file of filesInside) {
            if (!file.toLowerCase().endsWith('.bin')) continue;
            const p = join(versionDir, file);
            try {
              const s = await stat(p);
              const versionFromDir = d.name;

              if (opts.dryRun) {
                logger.info(`[dry-run] Found ${device}/${versionFromDir}/${file} (version=${versionFromDir}, size=${s.size})`);
              } else {
                const existing = await FirmwareModel.findOne({ device, filename: file });
                if (existing) {
                  let changed = false;
                  if (existing.size !== s.size) {
                    existing.size = s.size;
                    changed = true;
                  }
                  if (existing.path !== p) {
                    existing.path = p;
                    changed = true;
                  }
                  if ((existing.version || '') !== (versionFromDir || '')) {
                    existing.version = versionFromDir || null;
                    changed = true;
                  }
                  if (changed) {
                    await existing.save();
                    logger.info(`Updated firmware record: ${device}/${versionFromDir}/${file}`);
                  } else {
                    logger.debug(`No change for firmware record: ${device}/${versionFromDir}/${file}`);
                  }
                } else {
                  await FirmwareModel.create({ device, filename: file, version: versionFromDir || null, size: s.size, path: p });
                  logger.info(`Created firmware record: ${device}/${versionFromDir}/${file}`);
                }
              }

              total++;
            } catch (err) {
              logger.error(`Failed to stat/register file ${p}: ${err}`);
            }
          }
        }
      } catch (err) {
        logger.error(`Error processing entry in ${deviceDir}: ${err}`);
      }
    }
  }

  logger.info(`Firmware registration complete. Total files processed: ${total}`);

  if (connected) {
    // optionally close connection -- mongoose will typically exit when process ends
  }
}

scanAndRegister(options)
  .then(() => process.exit(0))
  .catch((err: any) => {
    logger.error(`registerFirmware failed: ${err}`);
    process.exit(1);
  });
