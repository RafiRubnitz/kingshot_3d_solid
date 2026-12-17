// =========================================================================
// 2. SOLID REGISTRY PATTERN (Open/Closed Principle)
// =========================================================================
class Registry {
  constructor(name) {
    this.name = name;
    this.items = new Map();
  }
  register(id, definition) {
    if (this.items.has(id)) {
      throw new Error(`Registry "${this.name}" already has id: ${id}`);
    }
    this.items.set(id, { id, ...definition });
    return this;
  }
  get(id) {
    const item = this.items.get(id);
    if (!item) throw new Error(`Registry "${this.name}" missing id: ${id}`);
    return item;
  }
  has(id) {
    return this.items.has(id);
  }
  all() {
    return Array.from(this.items.values());
  }
}
