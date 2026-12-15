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

export class PieceTableTreap {
    private _root: PieceNode | null = null;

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

    split(
        n: PieceNode | null,
        count: number,
    ): { lTreap: PieceNode | null; rTreap: PieceNode | null } {
        if (n === null) return { lTreap: null, rTreap: null };
        if (count <= this.nodeTreeLen(n.left)) {
            const { lTreap, rTreap } = this.split(n.left, count);
            this.replicateWithChildren(n, rTreap, n.right);
            return { lTreap, rTreap: n };
        }

        const leftLength = this.nodeTreeLen(n.left);
        const pieceEnd = leftLength + n.piece.length;
        if (count < pieceEnd) {
            //splitting a piece.
            const leftPieceLength = count - leftLength;
            const leftPiece: Piece = {
                ...n.piece,
                length: leftPieceLength,
                newlineCount: 0,
            };
            const rightPiece: Piece = {
                ...n.piece,
                start: n.piece.start + leftPieceLength,
                length: n.piece.length - leftPieceLength,
                newlineCount: 0,
            };
            const beforePiece = this.makeNode(leftPiece);
            const afterPiece = this.makeNode(rightPiece);
            return {
                lTreap: this.merge(n.left, beforePiece),
                rTreap: this.merge(afterPiece, n.right),
            };
        } else {
            const { lTreap, rTreap } = this.split(n.right, count - leftLength - n.piece.length);
            this.replicateWithChildren(n, n.left, lTreap);
            return { lTreap: n, rTreap };
        }
    }

    insert(v: Piece, index: number): PieceNode {
        let newNode = this.makeNode(v);
        let { lTreap, rTreap } = this.split(this._root, index);
        this._root = this.merge(this.merge(lTreap, newNode), rTreap);
        return this._root!;
    }

    remove(index: number): PieceNode | null {
        const { lTreap: lT, rTreap: r } = this.split(this._root, index);
        const { rTreap: rT } = this.split(r, 1);
        this._root = this.merge(lT, rT);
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
