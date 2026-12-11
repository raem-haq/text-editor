type Piece = {
    readonly source: 'original' | 'add';
    readonly start: number;
    readonly length: number;
    readonly newlineCount: number;
};

export type PieceNode = {
    piece: Piece;
    priority: number;
    left: PieceNode | null;
    right: PieceNode | null;
    subTreeLength: number;
    subtreeLines: number;
};

export class PieceTableTreap {
    private root: PieceNode | null = null;

    private makeNode(p: Piece): PieceNode {
        return {
            piece: p,
            priority: Math.random(),
            left: null,
            right: null,
            subTreeLength: p.length,
            subtreeLines: p.newlineCount,
        };
    }

    private update(n: PieceNode): void {
        n.subTreeLength = n.piece.length + this.nodeTreeLen(n.left) + this.nodeTreeLen(n.right);
        n.subtreeLines = n.piece.newlineCount + this.nodeLines(n.left) + this.nodeLines(n.right);
    }

    private nodeTreeLen(n: PieceNode | null): number {
        return n?.subTreeLength ?? 0;
    }

    private nodeLines(n: PieceNode | null): number {
        return n?.subtreeLines ?? 0;
    }

    get size() {
        return this.nodeTreeLen(this.root);
    }

    get lines() {
        return this.nodeLines(this.root);
    }

    private SubTreapToArray(n: PieceNode | null): Piece[] {
        if (n === null) return [];
        return this.SubTreapToArray(n.left).concat(n.piece).concat(this.SubTreapToArray(n.right));
    }

    get array(): Piece[] {
        return this.SubTreapToArray(this.root);
    }

    merge(a: PieceNode | null, b: PieceNode | null): PieceNode | null {
        if (a === null) return b;
        if (b === null) return a;
        if (a.priority > b.priority) {
            a.right = this.merge(a.right, b);
            this.update(a);
            return a;
        } else {
            b.left = this.merge(a, b.left);
            this.update(b);
            return b;
        }
    }

    split(
        n: PieceNode | null,
        count: number,
    ): { lTreap: PieceNode | null; rTreap: PieceNode | null } {
        if (n === null) return { lTreap: null, rTreap: null };
        if (count <= this.nodeTreeLen(n.left)) {
            const { lTreap, rTreap } = this.split(n.left, count);
            n.left = rTreap;
            this.update(n);
            return { lTreap, rTreap: n };
        }

        const leftLength = this.nodeTreeLen(n.left);
        const pieceEnd = leftLength + n.piece.length;
        if (count < pieceEnd) {
            //splitting a piece.
            const leftPieceLength = count - leftLength;
            const leftPiece = {
                ...n.piece,
                length: leftPieceLength,
                newlineCount: 0,
            };
            const rightPiece = {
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
            n.right = lTreap;
            this.update(n);
            return { lTreap: n, rTreap };
        }
    }

    insert(v: Piece, index: number): PieceNode {
        let newNode = this.makeNode(v);
        let { lTreap, rTreap } = this.split(this.root, index);
        this.root = this.merge(this.merge(lTreap, newNode), rTreap);
        return this.root!;
    }

    remove(index: number): PieceNode | null {
        const { lTreap: lT, rTreap: r } = this.split(this.root, index);
        const { rTreap: rT } = this.split(r, 1);
        this.root = this.merge(lT, rT);
        return this.root;
    }
}
