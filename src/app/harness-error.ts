import { closeSync, fstatSync, openSync, readSync } from 'node:fs';

/**
 * How much of the run log we inspect when looking for a harness failure. A
 * quota error is always near the end of the run, so reading the tail keeps
 * this cheap even when the agent produced a lot of output.
 */
const LOG_TAIL_BYTES = 256 * 1024;
const MAX_SUMMARY = 240;

type JsonObject = Record<string, unknown>;

function asObject(value: unknown): JsonObject | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as JsonObject)
    : null;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function readTail(filePath: string): string {
  let fd: number;
  try {
    fd = openSync(filePath, 'r');
  } catch {
    return '';
  }
  try {
    const { size } = fstatSync(fd);
    const start = Math.max(0, size - LOG_TAIL_BYTES);
    const length = size - start;
    if (length === 0) {
      return '';
    }
    const buffer = Buffer.alloc(length);
    readSync(fd, buffer, 0, length, start);
    return buffer.toString('utf8');
  } catch {
    return '';
  } finally {
    closeSync(fd);
  }
}

/**
 * The backend writes one JSON wrapper per line (`{ts, stream, line}`), while
 * the harness already emits JSON lines inside `line`. Accept both shapes and
 * ignore anything that is not JSON (crew diagnostics, plain text harnesses).
 */
function parseEvents(text: string): JsonObject[] {
  const events: JsonObject[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const trimmed = raw.trim();
    if (!trimmed) {
      continue;
    }
    const outer = parseJson(trimmed);
    const record = asObject(outer);
    if (!record) {
      continue;
    }
    if (typeof record.line === 'string') {
      const inner = asObject(parseJson(record.line));
      if (inner) {
        events.push(inner);
      }
      continue;
    }
    events.push(record);
  }
  return events;
}

function numericStatus(error: JsonObject): number | undefined {
  const raw = error.status ?? error.code;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw;
  }
  if (typeof raw === 'string' && /^\d{3}$/.test(raw)) {
    return Number(raw);
  }
  return undefined;
}

function stringValue(error: JsonObject, ...keys: string[]): string {
  for (const key of keys) {
    const value = error[key];
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }
  return '';
}

function truncate(text: string, limit = MAX_SUMMARY): string {
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
}

function modelFromText(text: string): string | undefined {
  const hinted = text.match(
    /([A-Za-z0-9][\w.-]*\/[A-Za-z0-9][\w.:-]*)\s+(?:is|was)\s+(?:temporarily\s+)?(?:rate.?limited|unavailable|not available)/i,
  );
  if (hinted) {
    return hinted[1];
  }
  const generic = text.match(/(?:^|[^/\w.:-])([A-Za-z0-9][\w.-]*\/[A-Za-z0-9][\w.:-]*)/);
  return generic?.[1];
}

function modelFor(error: JsonObject, logText: string): string | undefined {
  const direct = stringValue(error, 'model', 'modelID', 'model_id');
  if (direct) {
    return direct.replace(/#.*$/, '');
  }
  // The real harness launch writes the model on its command line, which is
  // the most reliable source of the provider/model pair.
  const fromArgs = logText.match(/--model\s+([^\s"'\\]+)/);
  if (fromArgs?.[1]) {
    return fromArgs[1].replace(/#.*$/, '');
  }
  const response = asObject(error.response);
  const body = typeof response?.body === 'string' ? response.body : '';
  return body ? modelFromText(body) : undefined;
}

function labelFor(status: number | undefined, type: string, message: string): string {
  const text = `${type} ${message}`;
  if (status === 429 || /rate.?limit|too many requests/i.test(text)) {
    return status ? `rate limited (${status})` : 'rate limited';
  }
  if (
    status === 401 ||
    status === 403 ||
    /unauthor|forbidden|authenticat|api key|invalid key/i.test(text)
  ) {
    return status ? `authentication failed (${status})` : 'authentication failed';
  }
  if (/quota|insufficient|billing|credit/i.test(text)) {
    return status ? `quota exceeded (${status})` : 'quota exceeded';
  }
  if (status !== undefined && status >= 400) {
    return `provider error (${status})`;
  }
  return message || type;
}

function summarizeEvent(event: JsonObject, logText: string): string | null {
  const error = asObject(event.error);
  if (!error) {
    return null;
  }
  const status = numericStatus(error);
  const label = labelFor(
    status,
    stringValue(error, 'type'),
    stringValue(error, 'message'),
  );
  const model = modelFor(error, logText);
  const parts = [label, model ? `on ${model}` : ''].filter((part) => part.length > 0);
  return parts.length > 0 ? truncate(parts.join(' ')) : null;
}

const TAIL_ERROR_PATTERN =
  /\b(429|rate.?limit|too many requests|quota|unauthori[sz]ed|forbidden|401|403)\b/i;

function summarizeTail(tail: string): string | null {
  const lines = tail.split(/\r?\n/);
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const line = (lines[index] ?? '').replace(/\s+/g, ' ').trim();
    if (line && TAIL_ERROR_PATTERN.test(line)) {
      return truncate(line);
    }
  }
  return null;
}

/**
 * Extracts a human-readable summary of the last harness/provider failure from
 * a run log. Returns null when the harness reported nothing (a generic crash
 * must keep the existing "exited without a report" message).
 */
export function summarizeHarnessError(
  logPath: string,
  outputTail = '',
): string | null {
  const text = readTail(logPath);
  const events = parseEvents(text);
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index];
    if (!event) {
      continue;
    }
    const type = typeof event.type === 'string' ? event.type : '';
    if (type !== 'error' && type !== 'retry') {
      continue;
    }
    const summary = summarizeEvent(event, text);
    if (summary) {
      return summary;
    }
  }
  // Harnesses without structured output still get a chance: look for the
  // usual quota/rate-limit wording in the captured tail.
  return summarizeTail(outputTail);
}
