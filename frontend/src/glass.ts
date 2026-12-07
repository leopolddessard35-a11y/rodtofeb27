/** "Verre" style: clear glass. Real refraction (an SVG displacement map used by backdrop-filter)
 *  where the engine supports it (Chromium); elsewhere the CSS-only glass look. */
export type StyleChoice = "normal" | "clear";
const KEY = "roadtofeb27.style";
const SELECTOR = ".tile, .tabbar";
const NS = "http://www.w3.org/2000/svg";

export function getStyle(): StyleChoice {
  return localStorage.getItem(KEY) === "clear" ? "clear" : "normal";
}

/** Safari (macOS, iOS and every iOS browser) ignores url() filters in backdrop-filter. */
export function refractionSupported(ua: string = navigator.userAgent): boolean {
  return /Chrome\/|Chromium\/|Edg\//.test(ua) && !/CriOS|FxiOS|iPhone|iPad|iPod/.test(ua);
}

/** RGBA displacement map for a rounded rectangle: R/G encode where each pixel samples the backdrop
 *  from (128 = no shift). Inside the bezel the sample point is pulled inward, strongest at the rim,
 *  like light bending through the curved edge of a lens. */
export function displacementMap(w: number, h: number, radius: number, bezel: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4);
  const hx = w / 2, hy = h / 2, r = Math.min(radius, hx, hy);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - hx, py = y + 0.5 - hy;
      const qx = Math.abs(px) - (hx - r), qy = Math.abs(py) - (hy - r);
      let nx = 0, ny = 0, d: number;
      if (qx > 0 && qy > 0) {
        const len = Math.hypot(qx, qy);
        d = Math.max(0, r - len);
        nx = -Math.sign(px) * (qx / len);
        ny = -Math.sign(py) * (qy / len);
      } else if (qx > qy) {
        d = hx - Math.abs(px);
        nx = -Math.sign(px);
      } else {
        d = hy - Math.abs(py);
        ny = -Math.sign(py);
      }
      const t = Math.min(1, d / bezel);
      const m = t >= 1 ? 0 : (1 - t) * (1 - t);
      const i = (y * w + x) * 4;
      out[i] = Math.round(128 + 127 * m * nx);
      out[i + 1] = Math.round(128 + 127 * m * ny);
      out[i + 2] = 128;
      out[i + 3] = 255;
    }
  }
  return out;
}

let svg: SVGSVGElement | null = null;
let seq = 0;
const tracked = new Map<Element, { id: string; w: number; h: number }>();
let ro: ResizeObserver | null = null;
let mo: MutationObserver | null = null;

function host(): SVGSVGElement {
  if (!svg) {
    svg = document.createElementNS(NS, "svg");
    svg.setAttribute("width", "0");
    svg.setAttribute("height", "0");
    svg.setAttribute("aria-hidden", "true");
    svg.style.cssText = "position:absolute;width:0;height:0;pointer-events:none";
    document.body.appendChild(svg);
  }
  return svg;
}

function toDataUrl(map: Uint8ClampedArray, w: number, h: number): string {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  c.getContext("2d")!.putImageData(new ImageData(map as unknown as Uint8ClampedArray<ArrayBuffer>, w, h), 0, 0);
  return c.toDataURL("image/png");
}

function build(el: HTMLElement) {
  const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight);
  if (w < 24 || h < 24) return;
  const prev = tracked.get(el);
  if (prev && prev.w === w && prev.h === h) return;
  const id = prev?.id ?? `lg-${++seq}`;
  const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 28;
  const bezel = Math.min(26, Math.min(w, h) / 2);
  const url = toDataUrl(displacementMap(w, h, radius, bezel), w, h);
  host().querySelector(`#${id}`)?.remove();
  const f = document.createElementNS(NS, "filter");
  f.setAttribute("id", id);
  f.setAttribute("filterUnits", "userSpaceOnUse");
  f.setAttribute("color-interpolation-filters", "sRGB");
  f.setAttribute("x", "0"); f.setAttribute("y", "0");
  f.setAttribute("width", String(w)); f.setAttribute("height", String(h));
  f.innerHTML =
    `<feImage href="${url}" x="0" y="0" width="${w}" height="${h}" result="map" preserveAspectRatio="none"/>` +
    `<feDisplacementMap in="SourceGraphic" in2="map" scale="${Math.round(bezel * 1.05)}" xChannelSelector="R" yChannelSelector="G"/>`;
  host().appendChild(f);
  el.style.setProperty("--lens", `url(#${id})`);
  tracked.set(el, { id, w, h });
}

function scan() {
  document.querySelectorAll<HTMLElement>(SELECTOR).forEach((el) => {
    if (!tracked.has(el)) ro?.observe(el);
    build(el);
  });
  for (const el of [...tracked.keys()]) {
    if (!el.isConnected) { host().querySelector(`#${tracked.get(el)!.id}`)?.remove(); tracked.delete(el); ro?.unobserve(el); }
  }
}

function startRefraction() {
  if (ro) return;
  ro = new ResizeObserver((entries) => entries.forEach((e) => build(e.target as HTMLElement)));
  let queued = false;
  mo = new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; scan(); });
  });
  mo.observe(document.body, { childList: true, subtree: true });
  scan();
}

function stopRefraction() {
  ro?.disconnect(); mo?.disconnect(); ro = mo = null;
  tracked.clear();
  svg?.remove(); svg = null;
  document.querySelectorAll<HTMLElement>(SELECTOR).forEach((el) => el.style.removeProperty("--lens"));
}

export function applyStyle(choice: StyleChoice = getStyle()) {
  const root = document.documentElement;
  if (choice === "clear") {
    root.setAttribute("data-style", "clear");
    if (refractionSupported()) { root.setAttribute("data-lens", ""); startRefraction(); }
  } else {
    root.removeAttribute("data-style");
    root.removeAttribute("data-lens");
    stopRefraction();
  }
}

export function setStyle(choice: StyleChoice) {
  if (choice === "clear") localStorage.setItem(KEY, "clear");
  else localStorage.removeItem(KEY);
  applyStyle(choice);
}
