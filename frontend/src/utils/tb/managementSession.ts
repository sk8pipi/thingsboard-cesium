export class ManagementSession {
  private generation = 0;
  next() {
    return ++this.generation;
  }
  current() {
    return this.generation;
  }
  active(ticket: number) {
    return ticket === this.generation;
  }
  async wait<T>(promise: Promise<T>, ticket: number): Promise<T> {
    const value = await promise;
    if (!this.active(ticket)) throw new Error('编辑会话已关闭');
    return value;
  }
}
