// Coordinates are local vp. The UI and hit testing use the same equal-sized rows and cells.
export interface SurfaceOutput {
  key(label: string): void;
  mouse(buttons: number, dx: number, dy: number, wheel: number): void;
  mode(value: string): void;
}
class Contact {
  id = 0; startX = 0; startY = 0; x = 0; y = 0; downAt = 0;
  key = ''; center = false; pad = false; moved = false; multi = false; drag = false;
  canDrag = true; cancelled = false;
}
export class Surface {
  mode = 'keyboard';
  points = new Map<number,Contact>();
  private wheel = 0;
  private sink: SurfaceOutput;
  constructor(sink: SurfaceOutput) { this.sink = sink; }

  change(value: string): void {
    this.mode = value;
    this.sink.mode(value);
  }
  cancel(): void {
    this.points.forEach((p: Contact) => { if (p.drag) this.sink.mouse(0,0,0,0); });
    this.points.clear();
    this.wheel = 0;
  }
  toggle(): void {
    this.cancel();
    this.change(this.mode === 'keyboard' ? 'pinned' : 'keyboard');
  }
  idle(): void {
    if (this.points.size === 0 && this.mode === 'temporary') this.change('keyboard');
  }
  down(id: number, x: number, y: number, center: boolean, key: string, now: number): void {
    const p = new Contact();
    p.id = id; p.startX = p.x = x; p.startY = p.y = y; p.key = key; p.downAt = now;
    p.center = center;
    p.pad = this.mode === 'pinned' || (this.mode === 'temporary' && center);
    if (this.mode === 'temporary' && !p.pad && this.points.size === 0) this.change('keyboard');
    this.points.set(id,p);
    if (p.pad && this.padCount() > 1) {
      this.points.forEach((q: Contact) => {
        if (!q.pad) return;
        q.multi = true;
        if (q.drag) { q.drag = false; this.sink.mouse(0,0,0,0); }
      });
    }
  }
  private padCount(): number {
    let count = 0;
    this.points.forEach((p: Contact) => { if (p.pad) count++; });
    return count;
  }
  move(id: number, x: number, y: number, now: number): void {
    const p = this.points.get(id);
    if (!p || p.cancelled) return;
    const total = Math.hypot(x-p.startX,y-p.startY);
    if (!p.pad) {
      if (total < 12) return;
      if (!p.center || this.points.size > 1) { p.cancelled = true; return; }
      p.pad = true; p.canDrag = false;
      this.change('temporary');
    }
    if (p.multi) {
      const count = this.padCount();
      if (count === 2) {
        this.wheel += (y-p.y)/count;
        const ticks = Math.trunc(this.wheel / 14);
        if (ticks !== 0) { this.sink.mouse(0,0,0,-ticks); this.wheel -= ticks*14; }
      }
    } else {
      if (!p.moved && total < 4) return;
      if (!p.moved && p.canDrag && now-p.downAt >= 350) p.drag = true;
      p.moved = true;
      const dx = Math.round((x-p.x)*1.5);
      const dy = Math.round((y-p.y)*1.5);
      if (dx || dy) this.sink.mouse(p.drag ? 1 : 0,dx,dy,0);
    }
    p.x = x; p.y = y;
  }
  up(id: number, x: number, y: number, now: number): void {
    const p = this.points.get(id);
    if (!p) return;
    this.move(id,x,y,now);
    this.points.delete(id);
    if (p.drag) this.sink.mouse(0,0,0,0);
    else if (p.pad && !p.moved && !p.multi) {
      this.sink.mouse(1,0,0,0); this.sink.mouse(0,0,0,0);
    } else if (!p.pad && !p.cancelled && p.key !== '') this.sink.key(p.key);
    if (!this.points.size) this.wheel = 0;
  }
}
