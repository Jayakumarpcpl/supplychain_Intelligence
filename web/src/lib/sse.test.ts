import { describe, expect, it } from 'vitest';
import { createSseParser, parseSseFrame, readSseStream, type SseMessage } from './sse';

describe('parseSseFrame', () => {
  it('reads the event name and data', () => {
    expect(parseSseFrame('event: step\ndata: {"a":1}')).toEqual({ event: 'step', data: '{"a":1}' });
  });

  it('defaults the event to "message" and joins multi-line data', () => {
    expect(parseSseFrame('data: line1\ndata: line2')).toEqual({ event: 'message', data: 'line1\nline2' });
  });

  it('ignores comment-only frames (keep-alive)', () => {
    expect(parseSseFrame(': keep-alive')).toBeNull();
  });
});

describe('createSseParser', () => {
  it('returns complete messages and buffers partial frames across chunks', () => {
    const parser = createSseParser();
    expect(parser.push('event: snapshot\ndata: {"x"')).toEqual([]);
    expect(parser.push(':1}\n\nevent: done\n')).toEqual([{ event: 'snapshot', data: '{"x":1}' }]);
    expect(parser.push('data: {}\n\n')).toEqual([{ event: 'done', data: '{}' }]);
  });

  it('handles several frames in one chunk, CRLF line endings and heartbeats', () => {
    const parser = createSseParser();
    const messages = parser.push('event: step\r\ndata: 1\r\n\r\n: keep-alive\n\nevent: step\ndata: 2\n\n');
    expect(messages.map((m) => m.data)).toEqual(['1', '2']);
  });
});

describe('readSseStream', () => {
  it('reads a fetch body to the end and emits each message', async () => {
    const body = new Response('event: step\ndata: {"n":1}\n\nevent: done\ndata: {"n":2}').body;
    if (!body) throw new Error('no body');
    const seen: SseMessage[] = [];
    await readSseStream(body, (m) => seen.push(m));
    expect(seen).toEqual([
      { event: 'step', data: '{"n":1}' },
      { event: 'done', data: '{"n":2}' },
    ]);
  });
});
