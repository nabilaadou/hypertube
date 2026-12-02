const spacing = 3;
const radius = 0.7;

type Particle = { x: number; y: number; dx: number; dy: number; opacity: number };

function clamp(value: number) {
  return Math.max(0, Math.min(1, value));
}

export function createImageParticleSurface(canvas: HTMLCanvasElement, card: HTMLElement, source: string) {
  const context = canvas.getContext("2d");
  const sample = document.createElement("canvas");
  const sampleContext = sample.getContext("2d", { willReadFrequently: true });
  if (!context || !sampleContext) return null;

  const image = new window.Image();
  image.crossOrigin = "anonymous";
  let particles: Particle[] = [];
  let frame = 0;
  let dimensions = { width: 0, height: 0, left: 0, top: 0, cardWidth: 0, pixelRatio: 1 };
  let disposed = false;

  const draw = (progress: number) => {
    frame = progress;
    const { width, height, left, top, cardWidth, pixelRatio } = dimensions;
    if (!width || !height) return;
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.clearRect(0, 0, width, height);
    if (progress <= 0 || progress >= 1) return;
    const gather = clamp(progress / 0.55);
    const eased = gather * gather * (3 - 2 * gather);
    const fill = clamp((progress - 0.55) / 0.45);
    const bands = Array.from({ length: 5 }, () => new Path2D());
    for (const particle of particles) {
      if (particle.x < cardWidth * fill) continue;
      const x = left + particle.x + particle.dx * (1 - eased);
      const y = top + particle.y + particle.dy * (1 - eased);
      const band = bands[Math.min(4, Math.floor(particle.opacity * 5))];
      band.moveTo(x + radius, y);
      band.arc(x, y, radius, 0, Math.PI * 2);
    }
    context.fillStyle = "#b6ae9f";
    bands.forEach((band, index) => {
      context.globalAlpha = ((index + 1) / 5) * clamp(progress / 0.15);
      context.fill(band);
    });
    context.globalAlpha = 1;
  };

  const refresh = () => {
    if (disposed || !image.complete || !image.naturalWidth) return;
    const area = canvas.getBoundingClientRect();
    const bounds = card.getBoundingClientRect();
    if (!area.width || !area.height || !bounds.width || !bounds.height) return;
    sample.width = Math.round(bounds.width);
    sample.height = Math.round(bounds.height);
    sampleContext.drawImage(image, 0, 0, sample.width, sample.height);
    let pixels: Uint8ClampedArray;
    try {
      pixels = sampleContext.getImageData(0, 0, sample.width, sample.height).data;
    } catch {
      return;
    }
    let seed = 98271;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    particles = [];
    for (let y = spacing / 2; y < sample.height; y += spacing) {
      for (let x = spacing / 2; x < sample.width; x += spacing) {
        const offset = (Math.floor(y) * sample.width + Math.floor(x)) * 4;
        const light = (pixels[offset] + pixels[offset + 1] + pixels[offset + 2]) / 765;
        particles.push({ x, y, dx: (random() - 0.5) * area.width * 0.8, dy: (random() - 0.5) * area.height * 0.75, opacity: 0.15 + light * 0.85 });
      }
    }
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(area.width * pixelRatio);
    canvas.height = Math.round(area.height * pixelRatio);
    dimensions = { width: area.width, height: area.height, left: bounds.left - area.left, top: bounds.top - area.top, cardWidth: bounds.width, pixelRatio };
    canvas.dataset.ready = "true";
    draw(frame);
  };

  const observer = new ResizeObserver(refresh);
  observer.observe(canvas);
  observer.observe(card);
  image.onload = refresh;
  image.src = source;

  return {
    draw,
    dispose() {
      disposed = true;
      observer.disconnect();
      image.onload = null;
      delete canvas.dataset.ready;
    },
  };
}
