// Undo/Redo bằng ảnh chụp (snapshot) trạng thái bất biến: rẻ vì các trang không đổi dùng chung tham chiếu.
export class History {
  constructor(initial, limit = 200) { this.stack = [initial]; this.index = 0; this.limit = limit; }
  get current() { return this.stack[this.index]; }
  get canUndo() { return this.index > 0; }
  get canRedo() { return this.index < this.stack.length - 1; }
  /** Thao tác mới sau Undo làm mất nhánh Redo cũ. */
  push(state) {
    if (state === this.current) return;
    this.stack = this.stack.slice(0, this.index + 1);
    this.stack.push(state);
    if (this.stack.length > this.limit) this.stack.shift();
    this.index = this.stack.length - 1;
  }
  undo() { if (this.canUndo) this.index--; return this.current; }
  redo() { if (this.canRedo) this.index++; return this.current; }
}
