import { DB_DATABASE, DB_HOST, DB_PORT } from '@config';

/**
 * Connection settings for MongoDB.
 *
 * `DB_URI` takes precedence when set. A single connection string is what managed providers (Atlas),
 * replica sets and TLS-enabled clusters require, and it is also how the integration tests point the
 * application at an in-memory server. When it is absent, the discrete host/port/database variables
 * are composed exactly as before.
 */
const composedUrl = `mongodb://${DB_HOST}:${DB_PORT}/${DB_DATABASE}`;

export const dbConnection = {
  url: process.env.DB_URI || composedUrl,
  options: {
    useNewUrlParser: true,
    useUnifiedTopology: true,
  },
};
