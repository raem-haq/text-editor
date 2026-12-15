import type { Position } from '../model/types.js';
import { Scenario } from '../performance_analysis/benchmarkTypes.js';
import type { PieceNode } from './treap.js';

export type BackendMemento =
    | {
          readonly kind: 'array-lines';
          readonly lines: readonly string[];
          readonly cursor: Position;
      }
    | {
          readonly kind: 'gap-buffer';
          readonly buffer: Uint16Array;
          readonly gapStart: number;
          readonly gapEnd: number;
          readonly cursorOffset: number;
      }
    | {
          readonly kind: 'piece-table';
          readonly original: string;
          readonly addBuffer: string;
          readonly treap: PieceNode | null;
          readonly cursorOffset: number;
          readonly priorityState: number;
      };

export interface TextBackend {
    readonly kind: BackendMemento['kind'];
    readonly length: number;
    readonly lineCount: number;
    readonly text: string;

    getCursor(): Position;
    getLine(line: number): string;
    moveCursor(position: Position): void;
    insertText(position: Position, text: string): void;
    deleteRange(start: Position, end: Position): void;
    getTextRange(start: Position, end: Position): string;

    positionToOffset(position: Position): number;
    offsetToPosition(offset: number): Position;
    captureMemento(): BackendMemento;
    restoreMemento(memento: BackendMemento): void;
    mimicScenario(scenario: Scenario): void;
}
