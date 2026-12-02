import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { summarizeHarnessError } from '../../src/app/harness-error';

const tempDirs: string[] = [];

function logFile(lines: Array<{ stream: string; line: string }>): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'crew-harness-error-'));
  tempDirs.push(dir);
  const file = path.join(dir, 'run.jsonl');
  writeFileSync(
    file,
    lines
      .map(({ stream, line }) =>
        JSON.stringify({ ts: new Date().toISOString(), stream, line }),
      )
      .join('\n'),
  );
  return file;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('summarizeHarnessError', () => {
  it('reports the status and provider/model of a rate-limited run', () => {
    const rateLimit = JSON.stringify({
      type: 'error',
      error: {
        type: 'provider.rate-limit',
        message: 'Provider returned error',
        status: 429,
        response: {
          body: JSON.stringify({
            error: {
              message: 'Provider returned error',
              code: 429,
              metadata: {
                raw: 'google/gemma-4-31b-it:free is temporarily rate-limited upstream',
              },
            },
          }),
        },
      },
    });
    const file = logFile([
      {
        stream: 'crew',
        line: 'process started: opencode run --format json --model openrouter/google/gemma-4-31b-it:free#none',
      },
      { stream: 'stdout', line: JSON.stringify({ type: 'retry', attempt: 1, error: JSON.parse(rateLimit).error }) },
      { stream: 'stdout', line: rateLimit },
      { stream: 'crew', line: 'process exited: code=1 signal=null timed_out=false' },
    ]);

    const summary = summarizeHarnessError(file);

    expect(summary).toContain('429');
    expect(summary).toContain('rate limited');
    expect(summary).toContain('openrouter/google/gemma-4-31b-it:free');
  });

  it('returns null when the log has no structured error event', () => {
    const file = logFile([
      { stream: 'crew', line: 'process started: fake-agent' },
      { stream: 'stderr', line: 'fake agent: crashing without a report' },
      { stream: 'crew', line: 'process exited: code=3 signal=null timed_out=false' },
    ]);

    expect(summarizeHarnessError(file, 'fake agent: crashing without a report')).toBeNull();
  });

  it('falls back to the output tail for harnesses that only print text', () => {
    const file = logFile([{ stream: 'crew', line: 'process started: plain-agent' }]);

    const summary = summarizeHarnessError(
      file,
      'starting\nHTTP 429 Too Many Requests: quota exhausted for provider openrouter',
    );

    expect(summary).toContain('429');
    expect(summary).toContain('openrouter');
  });

  it('returns null when the log file does not exist', () => {
    expect(summarizeHarnessError('/tmp/crew-missing-run-log.jsonl')).toBeNull();
  });
});
