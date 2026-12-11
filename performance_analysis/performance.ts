import { ArrayLinesBackend } from '../backends/arrayLines.js';
import { PieceTableBackend } from '../backends/pieceTable.js';
import { GapBufferBackend } from '../backends/gapBuffer.js';
import type { TextBackend } from '../backends/types.js';
import { Editor } from '../editor/editor.js';
import { EditorHistory } from '../history/history.js';
import type { ActionType, EditorAction } from '../input/keyboard.js';
import { DOMRenderer } from '../view/domRenderer.js';

type BenchmarkScenario = {
    documentChars: number;
    documentLines: number;
    payloadLength: number;
};

type BenchmarkRow = {
    implementation: string;
    operation: ActionType;
    opDuration: number;
    renderDuration: number;
    cursorIndex: number;
    currentLineChars: number;
    documentChars: number;
    documentLines: number;
    payloadLength: number;
    selectionLength: number;
};

type Implementation = {
    name: string;
    createBackend: () => TextBackend;
};

const implementations: Implementation[] = [
    { name: 'ArrayLines', createBackend: () => new ArrayLinesBackend() },
    { name: 'PieceTable', createBackend: () => new PieceTableBackend() },
    { name: 'GapBuffer', createBackend: () => new GapBufferBackend() },
];

const actionTypes: ActionType[] = [
    'insert',
    'enter',
    'backspace',
    'tab',
    'cut',
    'undo',
    'redo',
    'move',
];

function createPayload(length: number): string {
    return 'x'.repeat(Math.max(0, length));
}

function constructAction(type: ActionType, payloadLength: number): EditorAction {
    switch (type) {
        case 'insert':
            return { type: 'insert', text: createPayload(payloadLength) };
        case 'paste':
            return { type: 'paste', text: createPayload(payloadLength) };
        case 'enter':
            return { type: 'enter' };
        case 'backspace':
            return { type: 'backspace' };
        case 'tab':
            return { type: 'tab' };
        case 'cut':
            return { type: 'cut' };
        case 'undo':
            return { type: 'undo' };
        case 'redo':
            return { type: 'redo' };
        case 'move':
            return {
                type: 'move',
                key: payloadLength % 2 === 0 ? 'ArrowLeft' : 'ArrowRight',
                shift: false,
            };
    }
}

function prepareScenario(
    editor: Editor,
    documentLines: number,
    lineLength: number,
    cursorPercent: number,
    payloadLength: number,
): void {
    editor.mimicScenario({
        charsPerLine: lineLength,
        documentLines,
        payloadLength,
    });

    const targetLine = Math.floor((documentLines - 1) / 2);
    const targetColumn = Math.round(lineLength * cursorPercent);
    editor.setCursor({ line: targetLine, column: targetColumn });
}

function lengthOfSelection(editor: Editor): number {
    const selection = editor.getSelection();
    if (selection === null) return 0;

    const { anchor, focus } = selection;
    const start =
        anchor.line < focus.line || (anchor.line === focus.line && anchor.column <= focus.column)
            ? anchor
            : focus;
    const end = start === anchor ? focus : anchor;

    if (start.line === end.line) return end.column - start.column;

    let total = editor.backend.getLine(start.line).length - start.column + 1;
    for (let line = start.line + 1; line < end.line; line++) {
        total += editor.backend.getLine(line).length + 1;
    }
    total += end.column;
    return total;
}

function prepareStateForAction( // makes sure action has a meaningful action.
    editor: Editor,
    history: EditorHistory,
    action: EditorAction,
    payloadLength: number,
): void {
    if (action.type !== 'undo' && action.type !== 'redo') {
        if (action.type === 'cut') {
            const cursor = editor.cursor;
            const startColumn = Math.max(0, cursor.column - payloadLength);
            editor.setSelection(
                { line: cursor.line, column: startColumn },
                { line: cursor.line, column: cursor.column },
            );
        }
        return;
    }

    const setupAction: EditorAction = {
        type: 'insert',
        text: 'x',
    };
    history.record(editor, setupAction);
    editor.apply(setupAction);

    if (action.type === 'redo') {
        history.undo(editor);
    }
}

function timeOneAction(
    implementation: Implementation,
    documentLines: number,
    lineLength: number,
    cursorPercent: number,
    payloadLength: number,
    action: EditorAction,
    renderer: DOMRenderer,
): { opDuration: number; renderDuration: number; selectionLength: number } {
    const editor = new Editor(implementation.createBackend());
    const history = new EditorHistory();

    prepareScenario(editor, documentLines, lineLength, cursorPercent, payloadLength);
    prepareStateForAction(editor, history, action, payloadLength);

    renderer.render(editor);

    const selectionLength = lengthOfSelection(editor);
    let opDuration = 0;
    let renderDuration = 0;

    if (action.type === 'undo') {
        const start = performance.now();
        history.undo(editor);
        opDuration = performance.now() - start;

        const renderStart = performance.now();
        renderer.render(editor);
        renderDuration = performance.now() - renderStart;
    } else if (action.type === 'redo') {
        const start = performance.now();
        history.redo(editor);
        opDuration = performance.now() - start;

        const renderStart = performance.now();
        renderer.render(editor);
        renderDuration = performance.now() - renderStart;
    } else {
        const start = performance.now();
        history.record(editor, action);
        const change = editor.apply(action);
        opDuration = performance.now() - start;

        const renderStart = performance.now();
        renderer.render(editor, change);
        renderDuration = performance.now() - renderStart;
    }

    return { opDuration, renderDuration, selectionLength };
}

function writeCSV(rows: BenchmarkRow[]): void {
    if (rows.length === 0) return;

    const headers = Object.keys(rows[0]!) as (keyof BenchmarkRow)[];
    const escapeCSV = (value: unknown): string => `"${String(value ?? '').replace(/"/g, '""')}"`;

    const csv = [
        headers.map(escapeCSV).join(','),
        ...rows.map((row) => headers.map((header) => escapeCSV(row[header])).join(',')),
    ].join('\r\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'text-editor-benchmarks.csv';
    link.click();
    URL.revokeObjectURL(url);
}

function yieldToBrowser(): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, 0));
}

async function test(): Promise<void> {
    const documentLineScales = [1, 10, 100, 1000];
    const lineLengthScales = [10, 100, 1000, 10000];
    const cursorPosScales = [0.0, 0.3, 0.6, 1.0];
    const payloadLengthScales = [10, 100, 1000, 10000];
    const sampleCount = 15;
    const rows: BenchmarkRow[] = [];

    const textBox = document.querySelector<HTMLDivElement>('#text-box')!;
    const placeholder = document.querySelector<HTMLDivElement>('#placeholder')!;
    placeholder.textContent = 'Benchmark in progress';
    const renderer = new DOMRenderer(textBox, placeholder);

    for (const implementation of implementations) {
        for (const documentLines of documentLineScales) {
            for (const lineLength of lineLengthScales) {
                for (const cursorPercent of cursorPosScales) {
                    for (const payloadLength of payloadLengthScales) {
                        const context: BenchmarkScenario = {
                            documentChars: documentLines * lineLength,
                            documentLines,
                            payloadLength,
                        };

                        for (const type of actionTypes) {
                            const action = constructAction(type, payloadLength);
                            let opDuration = 0;
                            let renderDuration = 0;
                            let selectionLength = 0;
                            let cursorIndex = 0;
                            let currentLineChars = 0;

                            for (let sample = 0; sample < sampleCount; sample++) {
                                const editor = new Editor(implementation.createBackend());
                                prepareScenario(
                                    editor,
                                    documentLines,
                                    lineLength,
                                    cursorPercent,
                                    payloadLength,
                                );

                                cursorIndex = editor.cursor.column;
                                currentLineChars = editor.backend.getLine(
                                    editor.cursor.line,
                                ).length;

                                const result = timeOneAction(
                                    implementation,
                                    documentLines,
                                    lineLength,
                                    cursorPercent,
                                    payloadLength,
                                    action,
                                    renderer,
                                );
                                opDuration += result.opDuration;
                                renderDuration += result.renderDuration;
                                selectionLength = result.selectionLength;
                            }

                            rows.push({
                                implementation: implementation.name,
                                operation: action.type,
                                opDuration: opDuration / sampleCount,
                                renderDuration: renderDuration / sampleCount,
                                cursorIndex,
                                currentLineChars,
                                documentChars: context.documentChars,
                                documentLines,
                                payloadLength,
                                selectionLength,
                            });
                            await yieldToBrowser();
                        }
                    }
                }
            }
        }
    }

    placeholder.textContent = 'Benchmark complete';
    writeCSV(rows);
}

const button: HTMLButtonElement = document.querySelector('#button')!;

button.addEventListener('click', test);

//export const benchmarkRun = test();
