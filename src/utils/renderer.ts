import rough from 'roughjs';
import type { RoughCanvas } from 'roughjs/bin/canvas';
import { CanvasElement } from '../store/useStore';

function getDiamondPath(x: number, y: number, w: number, h: number): string {
  const cx = x + w / 2;
  const cy = y + h / 2;
  return `M ${cx} ${y} L ${x + w} ${cy} L ${cx} ${y + h} L ${x} ${cy} Z`;
}

function drawArrowhead(ctx: CanvasRenderingContext2D, tipX: number, tipY: number, angle: number, size: number, color: string) {
  ctx.save();
  ctx.translate(tipX, tipY);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-size, -size / 2);
  ctx.lineTo(-size, size / 2);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function getStrokeDash(style: string): number[] | undefined {
  if (style === 'dashed') return [12, 8];
  if (style === 'dotted') return [2, 4];
  return undefined;
}

function renderElement(
  rc: RoughCanvas,
  ctx: CanvasRenderingContext2D,
  element: CanvasElement
) {
  if (element.isDeleted) return;

  ctx.save();
  ctx.globalAlpha = element.opacity / 100;

  // Apply rotation from center
  if (element.angle) {
    const cx = element.x + element.width / 2;
    const cy = element.y + element.height / 2;
    ctx.translate(cx, cy);
    ctx.rotate(element.angle);
    ctx.translate(-cx, -cy);
  }

  const options = {
    seed: element.seed,
    stroke: element.strokeColor,
    strokeWidth: element.strokeWidth,
    fill: element.backgroundColor !== 'transparent' ? element.backgroundColor : undefined,
    fillStyle: element.fillStyle === 'none' ? undefined : element.fillStyle,
    roughness: element.roughness,
    strokeLineDash: getStrokeDash(element.strokeStyle),
  };

  switch (element.type) {
    case 'rectangle': {
      if (element.roundness && element.roundness > 0) {
        // Rough.js doesn't support border-radius natively, so draw with Canvas for rounded rectangles
        const r = Math.min(element.roundness, Math.abs(element.width) / 2, Math.abs(element.height) / 2);
        // Use roughjs rectangle for the sketchy look, and note: roughjs path can approximate
        rc.rectangle(element.x, element.y, element.width, element.height, options);
      } else {
        rc.rectangle(element.x, element.y, element.width, element.height, options);
      }
      break;
    }
    case 'ellipse': {
      rc.ellipse(
        element.x + element.width / 2,
        element.y + element.height / 2,
        Math.abs(element.width),
        Math.abs(element.height),
        options
      );
      break;
    }
    case 'diamond': {
      const path = getDiamondPath(element.x, element.y, element.width, element.height);
      rc.path(path, options);
      break;
    }
    case 'line': {
      if (element.points && element.points.length >= 2) {
        const pts = element.points.map(([px, py]) => [element.x + px, element.y + py] as [number, number]);
        rc.linearPath(pts, options);
      } else {
        rc.line(element.x, element.y, element.x + element.width, element.y + element.height, options);
      }
      break;
    }
    case 'arrow': {
      let x1: number, y1: number, x2: number, y2: number;
      if (element.points && element.points.length >= 2) {
        x1 = element.x + element.points[0][0];
        y1 = element.y + element.points[0][1];
        x2 = element.x + element.points[element.points.length - 1][0];
        y2 = element.y + element.points[element.points.length - 1][1];
        const pts = element.points.map(([px, py]) => [element.x + px, element.y + py] as [number, number]);
        rc.linearPath(pts, options);
      } else {
        x1 = element.x;
        y1 = element.y;
        x2 = element.x + element.width;
        y2 = element.y + element.height;
        rc.line(x1, y1, x2, y2, options);
      }
      // Draw arrowhead
      const angle = Math.atan2(y2 - y1, x2 - x1);
      drawArrowhead(ctx, x2, y2, angle, 14, element.strokeColor);
      break;
    }
    case 'freedraw': {
      if (element.points && element.points.length > 1) {
        ctx.beginPath();
        ctx.strokeStyle = element.strokeColor;
        ctx.lineWidth = element.strokeWidth;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        const pts = element.points;
        ctx.moveTo(element.x + pts[0][0], element.y + pts[0][1]);

        if (pts.length === 2) {
          ctx.lineTo(element.x + pts[1][0], element.y + pts[1][1]);
        } else {
          for (let i = 1; i < pts.length - 1; i++) {
            const cpx = (element.x + pts[i][0] + element.x + pts[i + 1][0]) / 2;
            const cpy = (element.y + pts[i][1] + element.y + pts[i + 1][1]) / 2;
            ctx.quadraticCurveTo(element.x + pts[i][0], element.y + pts[i][1], cpx, cpy);
          }
          const last = pts[pts.length - 1];
          ctx.lineTo(element.x + last[0], element.y + last[1]);
        }
        ctx.stroke();
      }
      break;
    }
    case 'text': {
      if (element.text) {
        const fontSize = element.fontSize || 20;
        ctx.font = `${fontSize}px "Segoe UI", Virgil, sans-serif`;
        ctx.fillStyle = element.strokeColor;
        ctx.textAlign = element.textAlign || 'center';
        ctx.textBaseline = 'top';

        const lines = element.text.split('\n');
        const lineHeight = fontSize * 1.4;
        const startX = element.textAlign === 'center'
          ? element.x + element.width / 2
          : element.textAlign === 'right'
            ? element.x + element.width
            : element.x;

        for (let i = 0; i < lines.length; i++) {
          ctx.fillText(lines[i], startX, element.y + i * lineHeight);
        }
      }
      break;
    }
  }

  ctx.restore();
}

export function renderGrid(
  ctx: CanvasRenderingContext2D,
  scrollX: number,
  scrollY: number,
  zoom: number,
  canvasWidth: number,
  canvasHeight: number,
  theme: 'light' | 'dark' = 'dark'
) {
  const gridSize = 20;
  ctx.save();

  const adjustedWidth = canvasWidth / zoom;
  const adjustedHeight = canvasHeight / zoom;
  const startX = -scrollX - ((-scrollX) % gridSize);
  const startY = -scrollY - ((-scrollY) % gridSize);

  ctx.scale(zoom, zoom);
  ctx.translate(scrollX, scrollY);

  ctx.fillStyle = theme === 'dark' ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.08)';

  for (let x = startX; x < startX + adjustedWidth + gridSize; x += gridSize) {
    for (let y = startY; y < startY + adjustedHeight + gridSize; y += gridSize) {
      ctx.beginPath();
      ctx.arc(x, y, 1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

export function renderScene(
  canvas: HTMLCanvasElement,
  elements: CanvasElement[],
  scrollX: number,
  scrollY: number,
  zoom: number,
  showGrid: boolean = false,
  theme: 'light' | 'dark' = 'dark'
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dpr = window.devicePixelRatio || 1;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.restore();

  // Apply device pixel ratio baseline
  ctx.save();
  ctx.scale(dpr, dpr);

  // Draw grid first (below everything)
  if (showGrid) {
    renderGrid(ctx, scrollX, scrollY, zoom, canvas.width / dpr, canvas.height / dpr, theme);
  }

  // Apply viewport transform
  ctx.save();
  ctx.scale(zoom, zoom);
  ctx.translate(scrollX, scrollY);

  const rc = rough.canvas(canvas);

  elements.forEach((element) => {
    renderElement(rc, ctx, element);
  });

  ctx.restore();
  ctx.restore();
}

export function renderSelectionOverlay(
  canvas: HTMLCanvasElement,
  elements: CanvasElement[],
  selectedIds: string[],
  scrollX: number,
  scrollY: number,
  zoom: number,
  marquee?: { x: number; y: number; width: number; height: number } | null
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dpr = window.devicePixelRatio || 1;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.restore();

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.save();
  ctx.scale(zoom, zoom);
  ctx.translate(scrollX, scrollY);

  selectedIds.forEach((id) => {
    const el = elements.find((e) => e.id === id);
    if (!el || el.isDeleted) return;

    const bounds = getElementBounds(el);
    const pad = 5 / zoom;

    // Save/restore around rotation
    ctx.save();
    if (el.angle) {
      const cx = bounds.x + bounds.width / 2;
      const cy = bounds.y + bounds.height / 2;
      ctx.translate(cx, cy);
      ctx.rotate(el.angle);
      ctx.translate(-cx, -cy);
    }

    // Selection box
    ctx.strokeStyle = '#6c63ff';
    ctx.lineWidth = 1.5 / zoom;
    ctx.setLineDash([]);
    ctx.strokeRect(bounds.x - pad, bounds.y - pad, bounds.width + pad * 2, bounds.height + pad * 2);

    // 8 resize handles
    const handleSize = 8 / zoom;
    const half = handleSize / 2;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#6c63ff';
    ctx.lineWidth = 1.5 / zoom;

    const handlePositions = [
      { x: bounds.x - pad, y: bounds.y - pad },                                         // top-left
      { x: bounds.x + bounds.width / 2, y: bounds.y - pad },                           // top-center
      { x: bounds.x + bounds.width + pad, y: bounds.y - pad },                         // top-right
      { x: bounds.x + bounds.width + pad, y: bounds.y + bounds.height / 2 },           // mid-right
      { x: bounds.x + bounds.width + pad, y: bounds.y + bounds.height + pad },         // bottom-right
      { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height + pad },           // bottom-center
      { x: bounds.x - pad, y: bounds.y + bounds.height + pad },                        // bottom-left
      { x: bounds.x - pad, y: bounds.y + bounds.height / 2 },                          // mid-left
    ];

    handlePositions.forEach((pos) => {
      ctx.fillRect(pos.x - half, pos.y - half, handleSize, handleSize);
      ctx.strokeRect(pos.x - half, pos.y - half, handleSize, handleSize);
    });

    // Rotation handle (above top-center)
    const rotHandleY = bounds.y - pad - 25 / zoom;
    const rotHandleX = bounds.x + bounds.width / 2;
    // Line from top-center to rotation handle
    ctx.beginPath();
    ctx.moveTo(rotHandleX, bounds.y - pad);
    ctx.lineTo(rotHandleX, rotHandleY);
    ctx.stroke();
    // Circle
    ctx.beginPath();
    ctx.arc(rotHandleX, rotHandleY, 5 / zoom, 0, Math.PI * 2);
    ctx.fillStyle = '#6c63ff';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    ctx.restore();
  });

  // Marquee selection rectangle
  if (marquee && marquee.width !== 0 && marquee.height !== 0) {
    ctx.strokeStyle = '#6c63ff';
    ctx.lineWidth = 1 / zoom;
    ctx.setLineDash([6 / zoom, 4 / zoom]);
    ctx.fillStyle = 'rgba(108, 99, 255, 0.08)';
    ctx.fillRect(marquee.x, marquee.y, marquee.width, marquee.height);
    ctx.strokeRect(marquee.x, marquee.y, marquee.width, marquee.height);
    ctx.setLineDash([]);
  }

  ctx.restore();
  ctx.restore();
}

export function getElementBounds(el: CanvasElement): { x: number; y: number; width: number; height: number } {
  if ((el.type === 'freedraw' || el.type === 'arrow' || el.type === 'line') && el.points && el.points.length > 0) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    el.points.forEach(([px, py]) => {
      minX = Math.min(minX, el.x + px);
      minY = Math.min(minY, el.y + py);
      maxX = Math.max(maxX, el.x + px);
      maxY = Math.max(maxY, el.y + py);
    });
    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
  }
  const x = Math.min(el.x, el.x + el.width);
  const y = Math.min(el.y, el.y + el.height);
  return {
    x,
    y,
    width: Math.abs(el.width),
    height: Math.abs(el.height),
  };
}

export function hitTestElement(el: CanvasElement, sceneX: number, sceneY: number): boolean {
  if (el.isDeleted) return false;
  const bounds = getElementBounds(el);
  const pad = 4;
  return (
    sceneX >= bounds.x - pad &&
    sceneX <= bounds.x + bounds.width + pad &&
    sceneY >= bounds.y - pad &&
    sceneY <= bounds.y + bounds.height + pad
  );
}

export function getElementsInRect(
  elements: CanvasElement[],
  rect: { x: number; y: number; width: number; height: number }
): string[] {
  const rx = Math.min(rect.x, rect.x + rect.width);
  const ry = Math.min(rect.y, rect.y + rect.height);
  const rw = Math.abs(rect.width);
  const rh = Math.abs(rect.height);

  return elements
    .filter((el) => {
      if (el.isDeleted) return false;
      const b = getElementBounds(el);
      return !(b.x + b.width < rx || b.x > rx + rw || b.y + b.height < ry || b.y > ry + rh);
    })
    .map((el) => el.id);
}

export function exportToPNG(
  elements: CanvasElement[],
  theme: 'light' | 'dark' = 'dark',
  padding: number = 20
) {
  const visibleElements = elements.filter((el) => !el.isDeleted);
  if (visibleElements.length === 0) return;

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  visibleElements.forEach((el) => {
    const b = getElementBounds(el);
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.width);
    maxY = Math.max(maxY, b.y + b.height);
  });

  const width = maxX - minX + padding * 2;
  const height = maxY - minY + padding * 2;

  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = width * 2;
  exportCanvas.height = height * 2;
  const ctx = exportCanvas.getContext('2d')!;
  ctx.scale(2, 2);

  // Background
  ctx.fillStyle = theme === 'dark' ? '#1e1e2e' : '#ffffff';
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.translate(-minX + padding, -minY + padding);
  const rc = rough.canvas(exportCanvas);
  visibleElements.forEach((el) => {
    renderElement(rc, ctx, el);
  });
  ctx.restore();

  const link = document.createElement('a');
  link.download = 'canvas-export.png';
  link.href = exportCanvas.toDataURL('image/png');
  link.click();
}

export function exportToJSON(elements: CanvasElement[]) {
  const data = JSON.stringify({ elements: elements.filter((e) => !e.isDeleted) }, null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const link = document.createElement('a');
  link.download = 'canvas-scene.json';
  link.href = URL.createObjectURL(blob);
  link.click();
  URL.revokeObjectURL(link.href);
}
