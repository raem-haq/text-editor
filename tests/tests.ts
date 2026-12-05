import { describe, expect, test } from 'vitest';
import { ArrayLinesBackend } from '../backends/arrayLines.js';
import { PieceTableBackend } from '../backends/pieceTable.js';
import { GapBufferBackend } from '../backends/gapBuffer.js';
import type { TextBackend } from '../backends/types.js';

type BackendFactory = (text?: string) => TextBackend;

const implementations: Array<[string, BackendFactory]> = [
  ['array lines', (text = '') => new ArrayLinesBackend(text)],
  ['piece table', (text = '') => new PieceTableBackend(text)],
  ['gap buffer', (text = '') => new GapBufferBackend(text)],
];

describe.each(implementations)('%s backend', (_name, createBackend) => {
  test('inserts text at the beginning and in the middle', () => {
    const backend = createBackend();
    backend.insertText({ line: 0, column: 0 }, 'hello');
    backend.insertText({ line: 0, column: 2 }, 'X');
    expect(backend.text).toBe('heXllo');
  });
});

