import { redactUrlCredentials } from '@utils/url.util';

/**
 * Start-up diagnostics print the database target, and managed providers put credentials in that URL.
 * These lines are exactly what gets pasted into tickets, so redaction is a security boundary rather
 * than a nicety.
 */
describe('redactUrlCredentials', () => {
  it('removes a username and password', () => {
    const redacted = redactUrlCredentials('mongodb://app-user:s3cret-password@db.example.com:27017/aura');

    expect(redacted).not.toContain('s3cret-password');
    expect(redacted).not.toContain('app-user');
    expect(redacted).toContain('db.example.com');
    expect(redacted).toContain('/aura');
  });

  it('removes a username with no password', () => {
    const redacted = redactUrlCredentials('mongodb://app-user@db.example.com:27017/aura');

    expect(redacted).not.toContain('app-user');
    expect(redacted).toContain('db.example.com');
  });

  it('handles the mongodb+srv form used by Atlas', () => {
    const redacted = redactUrlCredentials('mongodb+srv://cluster-user:p%40ssw0rd@cluster0.abcde.mongodb.net/aura?retryWrites=true');

    expect(redacted).not.toContain('cluster-user');
    expect(redacted).not.toContain('ssw0rd');
    expect(redacted).toContain('cluster0.abcde.mongodb.net');
  });

  it('leaves a credential-free URL intact so the diagnostic still identifies the target', () => {
    const url = 'mongodb://127.0.0.1:27017/dev';

    expect(redactUrlCredentials(url)).toContain('127.0.0.1');
    expect(redactUrlCredentials(url)).toContain('27017');
  });

  it('redacts rather than passing through when the URL cannot be parsed', () => {
    // A seed list with spaces is not a valid URL; the fallback must still not echo credentials.
    const redacted = redactUrlCredentials('mongodb://user:secret@host1:27017,host2:27017/db');

    expect(redacted).not.toContain('secret');
    expect(redacted).toContain('host1');
  });

  it('returns an empty string for empty or non-string input', () => {
    expect(redactUrlCredentials('')).toBe('');
    expect(redactUrlCredentials(undefined as unknown as string)).toBe('');
    expect(redactUrlCredentials(null as unknown as string)).toBe('');
  });

  it('never returns the original password for a variety of shapes', () => {
    const secrets = [
      'mongodb://u:pa55word@h:27017/d',
      'mongodb://:onlypassword@h:27017/d',
      'mongodb+srv://u:pa55word@h/d?opt=1',
      'redis://u:pa55word@h:6379',
    ];

    for (const secret of secrets) {
      expect(redactUrlCredentials(secret)).not.toContain('pa55word');
    }
  });
});
