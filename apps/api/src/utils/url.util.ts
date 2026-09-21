/**
 * URL helpers.
 */

/**
 * Removes credentials from a connection string so it can be logged or shown to an operator.
 *
 * `dbConnection.url` may carry a username and password (Atlas and most managed providers require it),
 * and that string ends up in start-up diagnostics — which are exactly the lines people paste into
 * tickets and chat. Redaction happens before the value reaches a log, not after.
 *
 * Handles a URL that `URL` cannot parse (for example a multi-host seed list with unusual options) by
 * dropping everything before the last `@`, which is the only place credentials can appear.
 */
export const redactUrlCredentials = (url: string): string => {
  if (typeof url !== 'string' || url.length === 0) return '';

  try {
    const parsed = new URL(url);

    if (parsed.username || parsed.password) {
      parsed.username = '***';
      parsed.password = '';
    }

    return parsed.toString();
  } catch {
    const atIndex = url.lastIndexOf('@');
    return atIndex === -1 ? url : `***@${url.slice(atIndex + 1)}`;
  }
};
