export type Piece = {
    readonly source: 'original' | 'add';
    readonly start: number;
    readonly length: number;
    readonly newlineCount: number;
};

export type PieceNode = {
    readonly piece: Piece;
    readonly priority: number;
    readonly left: PieceNode | null;
    readonly right: PieceNode | null;
    readonly subTreeLength: number;
    readonly subtreeLines: number;
};

export type MakePiece = (source: Piece['source'], start: number, length: number) => Piece;

export class PieceTableTreap {
    private _root: PieceNode | null = null;

    constructor(private readonly makePiece: MakePiece) {}

    makeNode(p: Piece): PieceNode {
        return {
            piece: p,
            priority: Math.random(),
            left: null,
            right: null,
            subTreeLength: p.length,
            subtreeLines: p.newlineCount,
        };
    }

    private replicateWithChildren(
        n: PieceNode,
        left: PieceNode | null,
        right: PieceNode | null,
    ): PieceNode {
        return {
            piece: n.piece,
            priority: n.priority,
            left,
            right,
            subTreeLength: n.piece.length + this.nodeTreeLen(left) + this.nodeTreeLen(right),
            subtreeLines: n.piece.newlineCount + this.nodeLines(left) + this.nodeLines(right),
        };
    }

    private nodeTreeLen(n: PieceNode | null): number {
        return n?.subTreeLength ?? 0;
    }

    private nodeLines(n: PieceNode | null): number {
        return n?.subtreeLines ?? 0;
    }

    get size() {
        return this.nodeTreeLen(this._root);
    }

    get lines() {
        return this.nodeLines(this._root);
    }

    get root(): PieceNode | null {
        return this._root;
    }

    set root(n: PieceNode | null) {
        this._root = n;
    }

    private SubTreapToArray(n: PieceNode | null): Piece[] {
        if (n === null) return [];
        return this.SubTreapToArray(n.left).concat(n.piece).concat(this.SubTreapToArray(n.right));
    }

    get array(): Piece[] {
        return this.SubTreapToArray(this._root);
    }

    merge(a: PieceNode | null, b: PieceNode | null): PieceNode | null {
        if (a === null) return b;
        if (b === null) return a;
        if (a.priority > b.priority) {
            return this.replicateWithChildren(a, a.left, this.merge(a.right, b));
        } else {
            return this.replicateWithChildren(b, this.merge(a, b.left), b.right);
        }
    }

    split(n: PieceNode | null, count: number): [PieceNode | null, PieceNode | null] {
        if (n === null) return [null, null];

        const leftLength = this.nodeTreeLen(n.left);
        if (count <= leftLength) {
            const [before, after] = this.split(n.left, count);
            return [before, this.replicateWithChildren(n, after, n.right)];
        }

        const pieceEnd = leftLength + n.piece.length;
        if (count < pieceEnd) {
            //cut is inside a piece; must split piece.
            const leftPieceLength = count - leftLength;
            const { source, start, length } = n.piece;

            const before = this.makeNode(this.makePiece(source, start, leftPieceLength));
            const after = this.makeNode(
                this.makePiece(source, start + leftPieceLength, length - leftPieceLength),
            );
            return [this.merge(n.left, before), this.merge(after, n.right)];
        } else {
            const [before, after] = this.split(n.right, count - leftLength - n.piece.length);
            return [this.replicateWithChildren(n, n.left, before), after];
        }
    }

    insert(v: Piece, index: number): PieceNode {
        let newNode = this.makeNode(v);
        let [before, after] = this.split(this._root, index);
        this._root = this.merge(this.merge(before, newNode), after);
        return this._root!;
    }

    remove(index: number): PieceNode | null {
        const [before, after] = this.split(this._root, index);
        const [, remaining] = this.split(after, 1);
        this._root = this.merge(before, remaining);
        return this._root;
    }

    private detachLast(node: PieceNode): [PieceNode | null, PieceNode] {
        if (!node.right) {
            return [node.left, this.replicateWithChildren(node, null, null)];
        }
        const [rest, last] = this.detachLast(node.right);
        return [this.replicateWithChildren(node, node.left, rest), last];
    }

    private detachFirst(node: PieceNode): [PieceNode, PieceNode | null] {
        if (!node.left) {
            return [this.replicateWithChildren(node, null, null), node.right];
        }
        const [first, rest] = this.detachFirst(node.left);
        return [first, this.replicateWithChildren(node, rest, node.right)];
    }
}
