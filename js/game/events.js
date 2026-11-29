// Minimal event hub. Gameplay emits moments ('collect', 'pulse', 'convert',
// 'deny', 'recover', 'complete', 'level') so sound, haptics or analytics can
// subscribe later without touching game rules. Nothing listens for audio yet.

export class Events {
  constructor() { this.map = new Map(); }

  on(name, fn) {
    let list = this.map.get(name);
    if (!list) this.map.set(name, (list = []));
    list.push(fn);
    return () => list.splice(list.indexOf(fn), 1);
  }

  emit(name, arg) {
    const list = this.map.get(name);
    if (!list) return;
    for (let i = 0; i < list.length; i++) list[i](arg);
  }
}
