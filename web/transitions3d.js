// Transições entre a visão 2D (embaixo) e a 3D (por cima). "p" vai de 0 (só 2D)
// a 1 (só 3D); voltando para o 2D, o mesmo desenho roda de trás para a frente.
// A ordem dos nomes é a de VIEW_TRANSITIONS no jogo (0 = aleatória).
export const STYLES = ['random', 'dive', 'fade', 'iris', 'wipe', 'blinds', 'mosaic', 'flash', 'dust'];
const SECONDS = { dive: 1.5, fade: 0.8, iris: 0.9, wipe: 0.8, blinds: 0.9, mosaic: 0.9, flash: 0.7, dust: 1.1 };

const clamp01 = (v) => Math.max(0, Math.min(1, v));
export const ease = (v) => v * v * (3 - 2 * v);

export function createTransitions(canvas, stage) {
  const overlay = document.createElement('div');
  overlay.id = 'view-fx';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.style.cssText = 'position:absolute;inset:0;pointer-events:none;opacity:0;overflow:hidden';
  stage.insertBefore(overlay, canvas.nextSibling);
  const still = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  let last = '', order = null;

  // Escolhe o estilo da próxima troca. Em "aleatória" não repete o anterior.
  function pick(index) {
    if (still.matches) return 'fade';
    let style = STYLES[index] || 'random';
    if (style === 'random') {
      const pool = STYLES.slice(1).filter((s) => s !== last);
      style = pool[Math.floor(Math.random() * pool.length)];
    }
    last = style;
    order = null;
    return style;
  }

  function reset() {
    canvas.style.clipPath = '';
    canvas.style.maskImage = canvas.style.webkitMaskImage = '';
    overlay.style.opacity = '0';
    overlay.style.background = '';
    overlay.style.transform = '';
  }

  // Quadradinhos que aparecem em ordem sorteada.
  function mosaic(p) {
    const w = canvas.clientWidth, h = canvas.clientHeight, size = Math.ceil(w / 18), cols = 18, rows = Math.ceil(h / size);
    if (!order || order.length !== cols * rows) {
      // A ordem mistura sorteio e distância do carro, para abrir a partir dele.
      order = Array.from({ length: cols * rows }, (_, i) => {
        const x = (i % cols + 0.5) / cols - 0.5, y = (Math.floor(i / cols) + 0.5) / rows - 0.66;
        return Math.random() * 0.65 + Math.hypot(x, y) * 0.45;
      });
    }
    let d = '';
    for (let i = 0; i < order.length; i++) {
      if (order[i] < p * 1.12) d += `M${(i % cols) * size} ${Math.floor(i / cols) * size}h${size + 1}v${size + 1}h${-size - 1}z`;
    }
    canvas.style.clipPath = `path("${d || 'M0 0h0v0z'}")`;
  }

  // Desenha o passo "p" da transição e devolve a opacidade da camada 3D.
  function apply(style, p) {
    if (p <= 0 || p >= 1) { reset(); canvas.style.opacity = p >= 1 ? '1' : '0'; return; }
    reset();
    let opacity = 1;
    const bell = 1 - Math.abs(p - 0.5) * 2;
    if (style === 'dive') opacity = clamp01(p / 0.22);
    else if (style === 'fade') opacity = ease(p);
    else if (style === 'iris') canvas.style.clipPath = `circle(${(ease(p) * 125).toFixed(1)}% at 50% 66%)`;
    else if (style === 'wipe') {
      const x = ease(p) * 140;
      canvas.style.clipPath = `polygon(0 0, ${x}% 0, ${x - 32}% 100%, 0 100%)`;
      const edge = x - 16;
      overlay.style.background = `linear-gradient(102deg, transparent ${edge - 3}%, #ff5a1f ${edge - 1}%, #ffd23f ${edge + 1}%, transparent ${edge + 3}%)`;
      overlay.style.opacity = String(clamp01(bell * 3));
    } else if (style === 'blinds') {
      const open = (ease(p) * 74).toFixed(1);
      canvas.style.maskImage = canvas.style.webkitMaskImage = `repeating-linear-gradient(105deg, #000 0 ${open}px, transparent ${open}px 72px)`;
    } else if (style === 'mosaic') mosaic(p);
    else if (style === 'flash') {
      opacity = p < 0.5 ? 0 : 1;
      overlay.style.background = 'radial-gradient(circle at 50% 66%, #fff 0%, #fff6e0 45%, #ffd9a0 100%)';
      overlay.style.opacity = String(ease(bell));
    } else if (style === 'dust') {
      opacity = clamp01((p - 0.4) / 0.2);
      const blob = (x, y, r) => `radial-gradient(circle at ${x}% ${y}%, #c9ae86 0%, rgba(201,174,134,.95) ${r * 0.5}%, rgba(201,174,134,0) ${r}%)`;
      overlay.style.background = [blob(50, 70, 55), blob(18, 55, 48), blob(82, 60, 48), blob(35, 20, 46), blob(70, 18, 46), blob(8, 92, 40), blob(93, 90, 40)].join(',');
      overlay.style.opacity = String(clamp01(bell * 1.5));
      overlay.style.transform = `scale(${1 + p * 0.45})`;
    }
    canvas.style.opacity = String(opacity);
  }

  return { pick, apply, seconds: (style) => SECONDS[style] || 0.8, clear: () => { reset(); canvas.style.opacity = '0'; } };
}
