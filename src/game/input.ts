export type LogicalSize = () => { width: number; height: number };

export class Input {
  keys = new Set<string>();
  mouseX = 0;
  mouseY = 0;
  mouseDown = false;
  mouseRight = false;
  justPressed = new Set<string>();
  /** Single-frame left click / tap, consumed in tick before endFrame. */
  clickQueued = false;
  /** True after a coarse pointer/touch environment check. */
  prefersPointer = false;

  private pointerDownX = 0;
  private pointerDownY = 0;
  private getLogical: LogicalSize = () => ({ width: 1280, height: 720 });

  consumePress(key: string): boolean {
    if (this.justPressed.has(key)) {
      this.justPressed.delete(key);
      return true;
    }
    return false;
  }

  attach(canvas: HTMLCanvasElement, getLogical: LogicalSize): void {
    this.getLogical = getLogical;
    this.prefersPointer =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0);

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (!this.keys.has(k)) this.justPressed.add(k);
      this.keys.add(k);
      if (['space', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });

    const updatePointer = (clientX: number, clientY: number): void => {
      const r = canvas.getBoundingClientRect();
      const { width, height } = this.getLogical();
      this.mouseX = ((clientX - r.left) / r.width) * width;
      this.mouseY = ((clientY - r.top) / r.height) * height;
    };

    canvas.addEventListener('mousemove', (e) => {
      updatePointer(e.clientX, e.clientY);
    });

    canvas.addEventListener('mousedown', (e) => {
      updatePointer(e.clientX, e.clientY);
      if (e.button === 0) {
        this.mouseDown = true;
        if (!this.prefersPointer) this.clickQueued = true;
      }
      if (e.button === 2) this.mouseRight = true;
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseDown = false;
      if (e.button === 2) this.mouseRight = false;
    });

    canvas.addEventListener(
      'pointerdown',
      (e) => {
        if (e.pointerType === 'mouse') return;
        e.preventDefault();
        this.pointerDownX = e.clientX;
        this.pointerDownY = e.clientY;
        updatePointer(e.clientX, e.clientY);
        this.mouseDown = true;
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
      },
      { passive: false },
    );

    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse') return;
      updatePointer(e.clientX, e.clientY);
    });

    const finishPointer = (e: PointerEvent): void => {
      if (e.pointerType === 'mouse') return;
      updatePointer(e.clientX, e.clientY);
      if (e.button === 0) {
        this.mouseDown = false;
        const dist = Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY);
        if (dist < 14) this.clickQueued = true;
      }
    };

    canvas.addEventListener('pointerup', finishPointer);
    canvas.addEventListener('pointercancel', finishPointer);

    canvas.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        const t = e.changedTouches[0];
        if (!t) return;
        this.pointerDownX = t.clientX;
        this.pointerDownY = t.clientY;
        updatePointer(t.clientX, t.clientY);
        this.mouseDown = true;
      },
      { passive: false },
    );

    canvas.addEventListener(
      'touchend',
      (e) => {
        e.preventDefault();
        const t = e.changedTouches[0];
        if (!t) return;
        updatePointer(t.clientX, t.clientY);
        this.mouseDown = false;
        const dist = Math.hypot(t.clientX - this.pointerDownX, t.clientY - this.pointerDownY);
        if (dist < 14) this.clickQueued = true;
      },
      { passive: false },
    );

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  consumeClick(): boolean {
    if (this.clickQueued) {
      this.clickQueued = false;
      return true;
    }
    return false;
  }

  endFrame(): void {
    this.justPressed.clear();
    this.clickQueued = false;
  }

  get movement(): { x: number; y: number } {
    let x = 0;
    let y = 0;
    if (this.keys.has('w') || this.keys.has('arrowup')) y -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) y += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) x -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) x += 1;
    const len = Math.hypot(x, y) || 1;
    return { x: x / len, y: y / len };
  }
}