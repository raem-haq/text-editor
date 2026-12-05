import { test, expect } from 'vitest';
import { ArrayLinesBackend } from '../backends/arrayLines.js';
import { PieceTableBackend } from '../backends/pieceTable.js'
import { GapBufferBackend } from '../backends/gapBuffer.js';
import {TextBackend} from "../backends/types.js";

const backends: TextBackend[] = [
  new ArrayLinesBackend(),
  new PieceTableBackend(),
  new GapBufferBackend(),
];

test('inserting text puts it in the document in an array backend', () => {
  const b = new ArrayLinesBackend();
  b.insertText({ line: 0, column: 0 }, 'hi');
  expect(b.text).toBe('hi');
});

test('inserting text puts it in the document in an array backend', () => {
  const b = new PieceTableBackend();
  b.insertText({ line: 0, column: 0 }, 'hi');
  expect(b.text).toBe('hi');
});

