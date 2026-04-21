import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useStore, CanvasElement, ElementType, createNewElement } from '../store/useStore';
import { renderScene, renderSelectionOverlay, hitTestElement, getElementsInRect, getElementBounds } from '../utils/renderer';

type InteractionMode =
  | 'idle'
  | 'drawing'
  | 'panning'
  | 'selecting-marquee'
  | 'moving'
  | 'resizing'
  | 'rotating'
  | 'editing-text';

interface DragState {
  startX: number;
  startY: number;
  origElementPositions?: { id: string; x: number; y: number }[];
  handleIndex?: number;
  origBounds?: { x: number; y: number; width: number; height: number };
  origElement?: CanvasElement;
}

export default function Canvas() {
  const sceneCanvasRef = useRef<HTMLCanvasElement>(null);
  const interactionCanvasRef = useRef<HTMLCanvasElement>(null);
  const textInputRef = useRef<HTMLTextAreaElement>(null);

  const [mode, setMode] = useState<InteractionMode>('idle');
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [marquee, setMarquee] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [textEditPos, setTextEditPos] = useState<{ x: number; y: number } | null>(null);

  // Subscribe to store
  const elements = useStore((s) => s.elements);
  const activeTool = useStore((s) => s.activeTool);
  const scrollX = useStore((s) => s.scrollX);
  const scrollY = useStore((s) => s.scrollY);
  const zoom = useStore((s) => s.zoom);
  const selectedElementIds = useStore((s) => s.selectedElementIds);
  const showGrid = useStore((s) => s.showGrid);
  const editingTextId = useStore((s) => s.editingTextId);

  const store = useStore;

  // -- Resize Handling --
  const setupCanvas = useCallback(() => {
    const dpr = window.devicePixelRatio || 1;
    [sceneCanvasRef.current, interactionCanvasRef.current].forEach((canvas) => {
      if (!canvas) return;
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
    });
  }, []);

  useEffect(() => {
    setupCanvas();
    window.addEventListener('resize', setupCanvas);
    return () => window.removeEventListener('resize', setupCanvas);
  }, [setupCanvas]);

  // -- Render Loop --
  useEffect(() => {
    let animId: number;
    const loop = () => {
      const s = store.getState();
      if (sceneCanvasRef.current) {
        renderScene(sceneCanvasRef.current, s.elements, s.scrollX, s.scrollY, s.zoom, s.showGrid, s.theme);
      }
      if (interactionCanvasRef.current) {
        renderSelectionOverlay(
          interactionCanvasRef.current,
          s.elements,
          s.selectedElementIds,
          s.scrollX,
          s.scrollY,
          s.zoom,
          marquee
        );
      }
      animId = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(animId);
  }, [marquee]);

  // -- Coordinate helpers --
  const getSceneCoords = useCallback((clientX: number, clientY: number) => {
    const s = store.getState();
    return {
      x: clientX / s.zoom - s.scrollX,
      y: clientY / s.zoom - s.scrollY,
    };
  }, []);

  const getScreenCoords = useCallback((sceneX: number, sceneY: number) => {
    const s = store.getState();
    return {
      x: (sceneX + s.scrollX) * s.zoom,
      y: (sceneY + s.scrollY) * s.zoom,
    };
  }, []);

  // -- Keyboard shortcuts --
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const s = store.getState();
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      // Space for panning
      if (e.code === 'Space' && !spaceHeld) {
        e.preventDefault();
        setSpaceHeld(true);
        return;
      }

      // Tool shortcuts
      if (!e.ctrlKey && !e.metaKey) {
        const toolMap: Record<string, string> = {
          v: 'select', s: 'select',
          r: 'rectangle', e: 'ellipse', d: 'diamond',
          a: 'arrow', l: 'line', t: 'text', p: 'freedraw',
          x: 'eraser',
        };
        if (toolMap[e.key.toLowerCase()] && !e.ctrlKey) {
          store.getState().setActiveTool(toolMap[e.key.toLowerCase()]);
          return;
        }
      }

      // Escape
      if (e.key === 'Escape') {
        store.getState().setSelectedElementIds([]);
        store.getState().setEditingTextId(null);
        store.getState().setActiveTool('select');
        setMode('idle');
        return;
      }

      // Delete / Backspace
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (s.selectedElementIds.length > 0) {
          store.getState().deleteElements(s.selectedElementIds);
        }
        return;
      }

      // Ctrl/Cmd shortcuts
      if (e.ctrlKey || e.metaKey) {
        if (e.key === 'z' && !e.shiftKey) { e.preventDefault(); store.getState().undo(); }
        if (e.key === 'z' && e.shiftKey) { e.preventDefault(); store.getState().redo(); }
        if (e.key === 'y') { e.preventDefault(); store.getState().redo(); }
        if (e.key === 'a') { e.preventDefault(); store.getState().selectAll(); }
        if (e.key === 'c') { e.preventDefault(); store.getState().copySelected(); }
        if (e.key === 'v') { e.preventDefault(); store.getState().pasteFromClipboard(); }
        if (e.key === 'd') { e.preventDefault(); store.getState().duplicateSelected(); }
        if (e.key === 'g' && !e.shiftKey) { e.preventDefault(); store.getState().groupSelected(); }
        if (e.key === 'g' && e.shiftKey) { e.preventDefault(); store.getState().ungroupSelected(); }
        if (e.key === "'") { e.preventDefault(); store.getState().setShowGrid(!s.showGrid); }
      }

      // [ and ] for z-order
      if (e.key === '[') { store.getState().sendBackward(); }
      if (e.key === ']') { store.getState().bringForward(); }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpaceHeld(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [spaceHeld]);

  // -- Check if clicking on a resize handle --
  const getHandleAtPoint = (sceneX: number, sceneY: number, elementId: string): number | null => {
    const el = store.getState().elements.find((e) => e.id === elementId);
    if (!el) return null;
    const bounds = getElementBounds(el);
    const z = store.getState().zoom;
    const pad = 5;
    const handleSize = 12 / z;

    const positions = [
      { x: bounds.x - pad, y: bounds.y - pad },
      { x: bounds.x + bounds.width / 2, y: bounds.y - pad },
      { x: bounds.x + bounds.width + pad, y: bounds.y - pad },
      { x: bounds.x + bounds.width + pad, y: bounds.y + bounds.height / 2 },
      { x: bounds.x + bounds.width + pad, y: bounds.y + bounds.height + pad },
      { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height + pad },
      { x: bounds.x - pad, y: bounds.y + bounds.height + pad },
      { x: bounds.x - pad, y: bounds.y + bounds.height / 2 },
    ];

    for (let i = 0; i < positions.length; i++) {
      const p = positions[i];
      if (Math.abs(sceneX - p.x) < handleSize && Math.abs(sceneY - p.y) < handleSize) {
        return i;
      }
    }

    // Check rotation handle
    const rotX = bounds.x + bounds.width / 2;
    const rotY = bounds.y - pad - 25 / z;
    if (Math.abs(sceneX - rotX) < handleSize && Math.abs(sceneY - rotY) < handleSize) {
      return -1; // rotation
    }

    return null;
  };

  // -- Pointer Events --
  const onPointerDown = (e: React.PointerEvent) => {
    const s = store.getState();
    const { x, y } = getSceneCoords(e.clientX, e.clientY);

    // Middle mouse or space+click → pan
    if (e.button === 1 || (spaceHeld && e.button === 0)) {
      setMode('panning');
      setDragState({ startX: e.clientX, startY: e.clientY });
      return;
    }

    if (e.button !== 0) return;

    const tool = s.activeTool;

    // -- Eraser --
    if (tool === 'eraser') {
      const hit = [...s.elements].reverse().find((el) => hitTestElement(el, x, y));
      if (hit) {
        store.getState().deleteElements([hit.id]);
      }
      return;
    }

    // -- Text --
    if (tool === 'text') {
      const newEl = createNewElement('text', x, y, {
        width: 200,
        height: 30,
        text: '',
      });
      store.getState().addElement(newEl);
      store.getState().setSelectedElementIds([newEl.id]);
      store.getState().setEditingTextId(newEl.id);
      const screenCoords = getScreenCoords(x, y);
      setTextEditPos({ x: screenCoords.x, y: screenCoords.y });
      setMode('editing-text');
      setTimeout(() => textInputRef.current?.focus(), 50);
      return;
    }

    // -- Select tool --
    if (tool === 'select') {
      // Check if clicking on a handle of an already-selected element
      if (s.selectedElementIds.length === 1) {
        const handle = getHandleAtPoint(x, y, s.selectedElementIds[0]);
        if (handle !== null) {
          const el = s.elements.find((e) => e.id === s.selectedElementIds[0])!;
          if (handle === -1) {
            // Rotation
            setMode('rotating');
            setDragState({
              startX: x,
              startY: y,
              origElement: { ...el },
            });
          } else {
            // Resize
            setMode('resizing');
            setDragState({
              startX: x,
              startY: y,
              handleIndex: handle,
              origBounds: getElementBounds(el),
              origElement: { ...el },
            });
          }
          return;
        }
      }

      // Hit test for elements (reverse order = top first)
      const hit = [...s.elements].reverse().find((el) => hitTestElement(el, x, y));

      if (hit) {
        // If shift is held, toggle selection
        if (e.shiftKey) {
          const newIds = s.selectedElementIds.includes(hit.id)
            ? s.selectedElementIds.filter((id) => id !== hit.id)
            : [...s.selectedElementIds, hit.id];
          store.getState().setSelectedElementIds(newIds);
        } else {
          if (!s.selectedElementIds.includes(hit.id)) {
            store.getState().setSelectedElementIds([hit.id]);
          }
        }

        // Also select grouped elements
        if (hit.groupId) {
          const groupIds = s.elements
            .filter((el) => el.groupId === hit.groupId && !el.isDeleted)
            .map((el) => el.id);
          store.getState().setSelectedElementIds(groupIds);
        }

        // Start moving
        setMode('moving');
        const currentSelected = store.getState().selectedElementIds;
        setDragState({
          startX: x,
          startY: y,
          origElementPositions: s.elements
            .filter((el) => currentSelected.includes(el.id))
            .map((el) => ({ id: el.id, x: el.x, y: el.y })),
        });
      } else {
        // Start marquee selection
        if (!e.shiftKey) store.getState().setSelectedElementIds([]);
        setMode('selecting-marquee');
        setMarquee({ x, y, width: 0, height: 0 });
        setDragState({ startX: x, startY: y });
      }
      return;
    }

    // -- Drawing tools (rectangle, ellipse, diamond, line, arrow, freedraw) --
    const drawTools: string[] = ['rectangle', 'ellipse', 'diamond', 'line', 'arrow', 'freedraw'];
    if (drawTools.includes(tool)) {
      const isPointBased = tool === 'freedraw' || tool === 'arrow' || tool === 'line';
      const newEl = createNewElement(tool as ElementType, x, y, {
        points: isPointBased ? [[0, 0]] : undefined,
      });
      store.getState().addElement(newEl);
      setCurrentId(newEl.id);
      setMode('drawing');
      setDragState({ startX: x, startY: y });
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const s = store.getState();
    const { x, y } = getSceneCoords(e.clientX, e.clientY);

    if (mode === 'panning' && dragState) {
      const dx = (e.clientX - dragState.startX) / s.zoom;
      const dy = (e.clientY - dragState.startY) / s.zoom;
      store.getState().setViewport({ scrollX: s.scrollX + dx, scrollY: s.scrollY + dy });
      setDragState({ ...dragState, startX: e.clientX, startY: e.clientY });
      return;
    }

    if (mode === 'drawing' && currentId && dragState) {
      const el = s.elements.find((e) => e.id === currentId);
      if (!el) return;
      const tool = s.activeTool;

      if (tool === 'freedraw' && el.points) {
        const newPoints: [number, number][] = [...el.points, [x - el.x, y - el.y]];
        store.getState().updateElement(currentId, { points: newPoints });
      } else if ((tool === 'arrow' || tool === 'line') && el.points) {
        const lastPoint: [number, number] = [x - el.x, y - el.y];
        store.getState().updateElement(currentId, {
          points: [el.points[0], lastPoint],
          width: lastPoint[0],
          height: lastPoint[1],
        });
      } else {
        store.getState().updateElement(currentId, {
          width: x - el.x,
          height: y - el.y,
        });
      }
      return;
    }

    if (mode === 'selecting-marquee' && dragState) {
      setMarquee({
        x: dragState.startX,
        y: dragState.startY,
        width: x - dragState.startX,
        height: y - dragState.startY,
      });
      return;
    }

    if (mode === 'moving' && dragState && dragState.origElementPositions) {
      const dx = x - dragState.startX;
      const dy = y - dragState.startY;
      dragState.origElementPositions.forEach((orig) => {
        store.getState().updateElement(orig.id, {
          x: orig.x + dx,
          y: orig.y + dy,
        });
      });
      return;
    }

    if (mode === 'resizing' && dragState && dragState.origElement && dragState.handleIndex !== undefined) {
      const orig = dragState.origElement;
      const dx = x - dragState.startX;
      const dy = y - dragState.startY;
      const handle = dragState.handleIndex;

      let newX = orig.x, newY = orig.y, newW = orig.width, newH = orig.height;

      // Handle positions: 0=TL, 1=TC, 2=TR, 3=MR, 4=BR, 5=BC, 6=BL, 7=ML
      if (handle === 0) { newX = orig.x + dx; newY = orig.y + dy; newW = orig.width - dx; newH = orig.height - dy; }
      if (handle === 1) { newY = orig.y + dy; newH = orig.height - dy; }
      if (handle === 2) { newY = orig.y + dy; newW = orig.width + dx; newH = orig.height - dy; }
      if (handle === 3) { newW = orig.width + dx; }
      if (handle === 4) { newW = orig.width + dx; newH = orig.height + dy; }
      if (handle === 5) { newH = orig.height + dy; }
      if (handle === 6) { newX = orig.x + dx; newW = orig.width - dx; newH = orig.height + dy; }
      if (handle === 7) { newX = orig.x + dx; newW = orig.width - dx; }

      // Shift for aspect ratio
      if (e.shiftKey && dragState.origBounds) {
        const ratio = dragState.origBounds.width / (dragState.origBounds.height || 1);
        if ([0, 2, 4, 6].includes(handle)) {
          newH = newW / ratio;
        }
      }

      store.getState().updateElement(orig.id, { x: newX, y: newY, width: newW, height: newH });
      return;
    }

    if (mode === 'rotating' && dragState && dragState.origElement) {
      const el = dragState.origElement;
      const cx = el.x + el.width / 2;
      const cy = el.y + el.height / 2;
      const angle = Math.atan2(y - cy, x - cx) + Math.PI / 2;
      store.getState().updateElement(el.id, { angle });
      return;
    }
  };

  const onPointerUp = () => {
    const s = store.getState();

    if (mode === 'selecting-marquee' && marquee) {
      const ids = getElementsInRect(s.elements, marquee);
      store.getState().setSelectedElementIds(ids);
      setMarquee(null);
    }

    if (mode === 'drawing' || mode === 'moving' || mode === 'resizing' || mode === 'rotating') {
      store.getState().pushToHistory();
    }

    // After drawing, switch back to select
    if (mode === 'drawing' && s.activeTool !== 'freedraw') {
      // Keep tool active for freedraw for convenience
    }

    setMode('idle');
    setDragState(null);
    setCurrentId(null);
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    const s = store.getState();
    const { x, y } = getSceneCoords(e.clientX, e.clientY);
    const hit = [...s.elements].reverse().find((el) => hitTestElement(el, x, y));
    if (hit && hit.type === 'text') {
      store.getState().setSelectedElementIds([hit.id]);
      store.getState().setEditingTextId(hit.id);
      const screenCoords = getScreenCoords(hit.x, hit.y);
      setTextEditPos({ x: screenCoords.x, y: screenCoords.y });
      setMode('editing-text');
      setTimeout(() => textInputRef.current?.focus(), 50);
    }
  };

  const onWheel = (e: React.WheelEvent) => {
    const s = store.getState();
    if (e.ctrlKey || e.metaKey) {
      e.stopPropagation();
      const sensitivity = 0.005;
      const mouseX = e.clientX;
      const mouseY = e.clientY;

      // Zoom toward cursor
      const oldZoom = s.zoom;
      const newZoom = Math.min(Math.max(oldZoom - e.deltaY * sensitivity, 0.1), 30);
      const factor = newZoom / oldZoom;

      const newScrollX = mouseX / newZoom - (mouseX / oldZoom - s.scrollX);
      const newScrollY = mouseY / newZoom - (mouseY / oldZoom - s.scrollY);

      store.getState().setViewport({ zoom: newZoom, scrollX: newScrollX, scrollY: newScrollY });
    } else {
      store.getState().setViewport({
        scrollX: s.scrollX - e.deltaX / s.zoom,
        scrollY: s.scrollY - e.deltaY / s.zoom,
      });
    }
  };

  // Prevent default ctrl+wheel
  useEffect(() => {
    const cancel = (e: WheelEvent) => { if (e.ctrlKey) e.preventDefault(); };
    document.addEventListener('wheel', cancel, { passive: false });
    return () => document.removeEventListener('wheel', cancel);
  }, []);

  // -- Text editing --
  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    if (editingTextId) {
      const text = e.target.value;
      const lines = text.split('\n');
      const fontSize = store.getState().elements.find(el => el.id === editingTextId)?.fontSize || 20;
      const lineHeight = fontSize * 1.4;
      store.getState().updateElement(editingTextId, {
        text,
        height: Math.max(30, lines.length * lineHeight),
      });
    }
  };

  const finishTextEdit = () => {
    if (editingTextId) {
      const el = store.getState().elements.find(e => e.id === editingTextId);
      if (el && (!el.text || el.text.trim() === '')) {
        store.getState().deleteElements([editingTextId]);
      } else {
        store.getState().pushToHistory();
      }
      store.getState().setEditingTextId(null);
      setMode('idle');
      setTextEditPos(null);
    }
  };

  const handleTextKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Escape') {
      finishTextEdit();
    }
    e.stopPropagation();
  };

  // Get cursor style
  const getCursor = () => {
    if (spaceHeld || mode === 'panning') return 'grab';
    const tool = store.getState().activeTool;
    if (tool === 'select') return mode === 'moving' ? 'move' : 'default';
    if (tool === 'text') return 'text';
    if (tool === 'eraser') return 'crosshair';
    return 'crosshair';
  };

  // Get editing text element
  const editingEl = editingTextId ? elements.find(e => e.id === editingTextId) : null;
  const editScreenPos = editingEl ? getScreenCoords(editingEl.x, editingEl.y) : null;

  return (
    <div
      className="absolute inset-0"
      style={{ cursor: getCursor() }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onDoubleClick={onDoubleClick}
      onWheel={onWheel}
    >
      <canvas ref={sceneCanvasRef} className="absolute inset-0 z-0 pointer-events-none" />
      <canvas ref={interactionCanvasRef} className="absolute inset-0 z-10 pointer-events-none" />

      {/* Inline text editor */}
      {editingTextId && editingEl && editScreenPos && (
        <textarea
          ref={textInputRef}
          value={editingEl.text || ''}
          onChange={handleTextChange}
          onKeyDown={handleTextKeyDown}
          onBlur={finishTextEdit}
          style={{
            position: 'absolute',
            left: editScreenPos.x,
            top: editScreenPos.y,
            width: Math.max(200, editingEl.width * zoom),
            minHeight: 30,
            fontSize: (editingEl.fontSize || 20) * zoom,
            lineHeight: 1.4,
            color: editingEl.strokeColor,
            background: 'transparent',
            border: '2px solid #6c63ff',
            borderRadius: 4,
            outline: 'none',
            resize: 'none',
            fontFamily: '"Segoe UI", Virgil, sans-serif',
            padding: '2px 4px',
            zIndex: 100,
            textAlign: editingEl.textAlign || 'center',
          }}
        />
      )}
    </div>
  );
}
