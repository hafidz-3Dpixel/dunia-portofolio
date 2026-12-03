// Input: keyboard, mouse (geser untuk melihat), scroll zoom, dan joystick sentuh.

export function createControls({ canvas, onInteract, onMap, onMusic, onEscape, onAnyMove }) {
  const keys = new Set();
  const joy = { active: false, id: null, x: 0, y: 0 };
  const look = { dragging: false, id: null, lx: 0, ly: 0, dyaw: 0, dpitch: 0, zoom: 0 };
  let jumpQueued = false;

  const isTyping = (e) => ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName);

  window.addEventListener('keydown', (e) => {
    if (isTyping(e)) return;
    const k = e.key.toLowerCase();
    if (e.key === 'Escape') return onEscape?.();
    if (k === 'e') return onInteract?.();
    if (k === 'm') return onMap?.();
    if (k === 'b') return onMusic?.();
    if (k === '+' || k === '=') look.zoom -= 1.2;
    if (k === '-' || k === '_') look.zoom += 1.2;
    if (e.code === 'Space') {
      e.preventDefault();
      jumpQueued = true;
    }
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) {
      if (k.startsWith('arrow')) e.preventDefault();
      keys.add(k);
      if (k !== 'shift') onAnyMove?.();
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  // Geser kamera dengan mouse/jari (selain joystick)
  canvas.addEventListener('pointerdown', (e) => {
    if (joy.active && e.pointerId === joy.id) return;
    look.dragging = true;
    look.id = e.pointerId;
    look.lx = e.clientX;
    look.ly = e.clientY;
    canvas.setPointerCapture?.(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!look.dragging || e.pointerId !== look.id) return;
    look.dyaw -= (e.clientX - look.lx) * 0.006;
    look.dpitch += (e.clientY - look.ly) * 0.004;
    look.lx = e.clientX;
    look.ly = e.clientY;
  });
  const endLook = (e) => {
    if (e.pointerId === look.id) look.dragging = false;
  };
  canvas.addEventListener('pointerup', endLook);
  canvas.addEventListener('pointercancel', endLook);
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      look.zoom += Math.sign(e.deltaY) * 1.2;
    },
    { passive: false }
  );

  // Joystick
  const joyEl = document.getElementById('joystick');
  const knob = document.getElementById('joystick-knob');
  if (joyEl && knob) {
    const R = 46;
    const setKnob = (dx, dy) => {
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    const update = (e) => {
      const r = joyEl.getBoundingClientRect();
      let dx = e.clientX - (r.left + r.width / 2);
      let dy = e.clientY - (r.top + r.height / 2);
      const d = Math.hypot(dx, dy);
      if (d > R) {
        dx = (dx / d) * R;
        dy = (dy / d) * R;
      }
      joy.x = dx / R;
      joy.y = dy / R;
      setKnob(dx, dy);
    };
    joyEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      joy.active = true;
      joy.id = e.pointerId;
      joyEl.setPointerCapture?.(e.pointerId);
      update(e);
      onAnyMove?.();
    });
    joyEl.addEventListener('pointermove', (e) => {
      if (joy.active && e.pointerId === joy.id) update(e);
    });
    const endJoy = (e) => {
      if (e.pointerId !== joy.id) return;
      joy.active = false;
      joy.x = 0;
      joy.y = 0;
      setKnob(0, 0);
    };
    joyEl.addEventListener('pointerup', endJoy);
    joyEl.addEventListener('pointercancel', endJoy);
  }

  const jumpBtn = document.getElementById('btn-jump');
  jumpBtn?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    jumpQueued = true;
  });
  document.getElementById('btn-explore')?.addEventListener('click', () => onInteract?.());

  return {
    // forward: +1 maju, right: +1 kanan, magnitudo 0..1
    read() {
      let f = 0;
      let r = 0;
      if (keys.has('w') || keys.has('arrowup')) f += 1;
      if (keys.has('s') || keys.has('arrowdown')) f -= 1;
      if (keys.has('d') || keys.has('arrowright')) r += 1;
      if (keys.has('a') || keys.has('arrowleft')) r -= 1;
      if (joy.active) {
        f += -joy.y;
        r += joy.x;
      }
      const len = Math.hypot(f, r);
      if (len > 1) {
        f /= len;
        r /= len;
      }
      return { f, r, run: keys.has('shift'), jump: jumpQueued };
    },
    consumeJump() {
      jumpQueued = false;
    },
    consumeLook() {
      const out = { dyaw: look.dyaw, dpitch: look.dpitch, zoom: look.zoom };
      look.dyaw = 0;
      look.dpitch = 0;
      look.zoom = 0;
      return out;
    },
    clear() {
      keys.clear();
      jumpQueued = false;
      joy.x = 0;
      joy.y = 0;
    },
    get joystickActive() {
      return joy.active;
    },
  };
}
