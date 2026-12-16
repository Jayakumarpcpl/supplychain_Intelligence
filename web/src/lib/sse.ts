export interface SseMessage {
  event: string;
  data: string;
}

/** Parses one SSE frame ("event: x\ndata: {...}"). Comment-only frames (": keep-alive") return null. */
export function parseSseFrame(frame: string): SseMessage | null {
  let event = 'message';
  const data: string[] = [];
  for (const line of frame.split('\n')) {
    if (line === '' || line.startsWith(':')) continue;
    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? '' : line.slice(colon + 1);
    if (value.startsWith(' ')) value = value.slice(1);
    if (field === 'event') event = value;
    else if (field === 'data') data.push(value);
  }
  return data.length > 0 ? { event, data: data.join('\n') } : null;
}

/** Incremental parser: push decoded text chunks, get back the complete messages seen so far. */
export function createSseParser(): { push(chunk: string): SseMessage[] } {
  let buffer = '';
  return {
    push(chunk: string): SseMessage[] {
      buffer = (buffer + chunk).replace(/\r\n/g, '\n');
      const messages: SseMessage[] = [];
      let index = buffer.indexOf('\n\n');
      while (index !== -1) {
        const message = parseSseFrame(buffer.slice(0, index));
        if (message) messages.push(message);
        buffer = buffer.slice(index + 2);
        index = buffer.indexOf('\n\n');
      }
      return messages;
    },
  };
}

/** Reads a fetch() response body as an SSE stream until it ends. */
export async function readSseStream(body: ReadableStream<Uint8Array>, onMessage: (message: SseMessage) => void): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const parser = createSseParser();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parser.push(decoder.decode(value, { stream: true })).forEach(onMessage);
  }
  parser.push(`${decoder.decode()}\n\n`).forEach(onMessage);
}
