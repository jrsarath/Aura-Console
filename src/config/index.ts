import { config } from 'dotenv';
config({ path: `.env.${process.env.NODE_ENV || 'development'}.local` });

export const CREDENTIALS = process.env.CREDENTIALS === 'true';
export const { NODE_ENV, PORT, DB_HOST, DB_PORT, DB_DATABASE, SECRET_KEY, LOG_FORMAT, LOG_DIR, ORIGIN } = process.env;

// Directory (relative to project root) where firmware files are stored. Can be overridden by FIRMWARE_DIR env var.
export const FIRMWARE_DIR = process.env.FIRMWARE_DIR || 'firmwares';
