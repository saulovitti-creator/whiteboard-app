import { create } from 'zustand';
import { nanoid } from 'nanoid';

export type ElementType = 'rectangle' | 'ellipse' | 'diamond' | 'arrow' | 'line' | 'text' | 'freedraw';

export interface CanvasElement {
  id: string;
  type: ElementType;
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
  strokeColor: string;
  backgroundColor: string;
  fillStyle: 'none' | 'hachure' | 'solid' | 'cross-hatch';
  strokeWidth: 1 | 2 | 4;
  strokeStyle: 'solid' | 'dashed' | 'dotted';
  roughness: number;
  opacity: number;
  text?: string;
  fontSize?: number;
  textAlign?: 'left' | 'center' | 'right';
  points?: [number, number][];
  isDeleted: boolean;
  seed: number;
  groupId?: string;
  roundness?: number;
}

export const DEFAULT_PROPS = {
  strokeColor: '#e0e0e0',
  backgroundColor: 'transparent',
  fillStyle: 'none' as const,
  strokeWidth: 1 as const,
  strokeStyle: 'solid' as const,
  roughness: 1,
  opacity: 100,
  roundness: 0,
  fontSize: 20,
  textAlign: 'center' as const,
};

const STORAGE_KEY = 'canvas_scene';
const MAX_HISTORY = 100;

interface HistoryEntry {
  elements: CanvasElement[];
}

function loadFromStorage(): { elements: CanvasElement[]; scrollX: number; scrollY: number; zoom: number; theme: 'light' | 'dark' } | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        elements: parsed.elements || [],
        scrollX: parsed.scrollX || 0,
        scrollY: parsed.scrollY || 0,
        zoom: parsed.zoom || 1,
        theme: parsed.theme || 'dark',
      };
    }
  } catch {
    // ignore
  }
  return null;
}

function saveToStorage(elements: CanvasElement[], scrollX: number, scrollY: number, zoom: number, theme: 'light' | 'dark') {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ elements, scrollX, scrollY, zoom, theme }));
  } catch {
    // ignore
  }
}

const stored = loadFromStorage();

interface AppState {
  elements: CanvasElement[];
  activeTool: string;
  scrollX: number;
  scrollY: number;
  zoom: number;
  selectedElementIds: string[];
  showGrid: boolean;
  editingTextId: string | null;
  clipboard: CanvasElement[];
  theme: 'light' | 'dark';
  defaultProps: typeof DEFAULT_PROPS;

  // History
  history: HistoryEntry[];
  historyIndex: number;

  // Actions
  setElements: (elements: CanvasElement[] | ((prev: CanvasElement[]) => CanvasElement[])) => void;
  addElement: (element: CanvasElement) => void;
  updateElement: (id: string, updates: Partial<CanvasElement>) => void;
  deleteElements: (ids: string[]) => void;
  setActiveTool: (tool: string) => void;
  setViewport: (updates: Partial<{ scrollX: number; scrollY: number; zoom: number }>) => void;
  setSelectedElementIds: (ids: string[]) => void;
  setShowGrid: (show: boolean) => void;
  setEditingTextId: (id: string | null) => void;
  setTheme: (theme: 'light' | 'dark') => void;
  setDefaultProps: (updates: Partial<typeof DEFAULT_PROPS>) => void;

  // History
  pushToHistory: () => void;
  undo: () => void;
  redo: () => void;

  // Clipboard
  copySelected: () => void;
  pasteFromClipboard: () => void;
  duplicateSelected: () => void;

  // Z-ordering
  sendBackward: () => void;
  bringForward: () => void;

  // Group
  groupSelected: () => void;
  ungroupSelected: () => void;

  // Select all
  selectAll: () => void;

  // Clear all
  clearAll: () => void;

  // Persist
  persist: () => void;
}

export const useStore = create<AppState>((set, get) => ({
  elements: stored?.elements || [],
  activeTool: 'select',
  scrollX: stored?.scrollX || 0,
  scrollY: stored?.scrollY || 0,
  zoom: stored?.zoom || 1,
  selectedElementIds: [],
  showGrid: false,
  editingTextId: null,
  clipboard: [],
  theme: stored?.theme || 'dark',
  defaultProps: DEFAULT_PROPS,

  history: [{ elements: stored?.elements || [] }],
  historyIndex: 0,

  setElements: (elements) => {
    set((state) => {
      const newEls = typeof elements === 'function' ? elements(state.elements) : elements;
      return { elements: newEls };
    });
    get().persist();
  },

  addElement: (element) => {
    set((state) => ({ elements: [...state.elements, element] }));
    get().persist();
  },

  updateElement: (id, updates) => {
    set((state) => ({
      elements: state.elements.map((el) => (el.id === id ? { ...el, ...updates } : el)),
    }));
    get().persist();
  },

  deleteElements: (ids) => {
    set((state) => ({
      elements: state.elements.map((el) => (ids.includes(el.id) ? { ...el, isDeleted: true } : el)),
      selectedElementIds: state.selectedElementIds.filter((id) => !ids.includes(id)),
    }));
    get().pushToHistory();
    get().persist();
  },

  setActiveTool: (activeTool) => set({ activeTool }),

  setViewport: (updates) => {
    set((state) => ({ ...state, ...updates }));
    get().persist();
  },

  setSelectedElementIds: (selectedElementIds) => set({ selectedElementIds }),
  setShowGrid: (showGrid) => set({ showGrid }),
  setEditingTextId: (editingTextId) => set({ editingTextId }),
  setTheme: (theme) => {
    set({ theme });
    get().persist();
  },
  setDefaultProps: (updates) => {
    set((state) => ({ defaultProps: { ...state.defaultProps, ...updates } }));
  },

  pushToHistory: () => {
    set((state) => {
      const newHistory = state.history.slice(0, state.historyIndex + 1);
      newHistory.push({ elements: JSON.parse(JSON.stringify(state.elements)) });
      if (newHistory.length > MAX_HISTORY) newHistory.shift();
      return { history: newHistory, historyIndex: newHistory.length - 1 };
    });
  },

  undo: () => {
    set((state) => {
      if (state.historyIndex <= 0) return state;
      const newIndex = state.historyIndex - 1;
      return {
        historyIndex: newIndex,
        elements: JSON.parse(JSON.stringify(state.history[newIndex].elements)),
        selectedElementIds: [],
      };
    });
    get().persist();
  },

  redo: () => {
    set((state) => {
      if (state.historyIndex >= state.history.length - 1) return state;
      const newIndex = state.historyIndex + 1;
      return {
        historyIndex: newIndex,
        elements: JSON.parse(JSON.stringify(state.history[newIndex].elements)),
        selectedElementIds: [],
      };
    });
    get().persist();
  },

  copySelected: () => {
    const state = get();
    const copied = state.elements.filter(
      (el) => state.selectedElementIds.includes(el.id) && !el.isDeleted
    );
    set({ clipboard: JSON.parse(JSON.stringify(copied)) });
  },

  pasteFromClipboard: () => {
    const state = get();
    if (state.clipboard.length === 0) return;
    const newElements = state.clipboard.map((el) => ({
      ...el,
      id: nanoid(),
      x: el.x + 10,
      y: el.y + 10,
    }));
    set((s) => ({
      elements: [...s.elements, ...newElements],
      selectedElementIds: newElements.map((el) => el.id),
    }));
    get().pushToHistory();
    get().persist();
  },

  duplicateSelected: () => {
    get().copySelected();
    get().pasteFromClipboard();
  },

  sendBackward: () => {
    set((state) => {
      const selected = new Set(state.selectedElementIds);
      const newElements = [...state.elements];
      for (let i = 1; i < newElements.length; i++) {
        if (selected.has(newElements[i].id) && !selected.has(newElements[i - 1].id)) {
          [newElements[i - 1], newElements[i]] = [newElements[i], newElements[i - 1]];
        }
      }
      return { elements: newElements };
    });
    get().pushToHistory();
    get().persist();
  },

  bringForward: () => {
    set((state) => {
      const selected = new Set(state.selectedElementIds);
      const newElements = [...state.elements];
      for (let i = newElements.length - 2; i >= 0; i--) {
        if (selected.has(newElements[i].id) && !selected.has(newElements[i + 1].id)) {
          [newElements[i], newElements[i + 1]] = [newElements[i + 1], newElements[i]];
        }
      }
      return { elements: newElements };
    });
    get().pushToHistory();
    get().persist();
  },

  groupSelected: () => {
    const state = get();
    if (state.selectedElementIds.length < 2) return;
    const groupId = nanoid();
    set((s) => ({
      elements: s.elements.map((el) =>
        s.selectedElementIds.includes(el.id) ? { ...el, groupId } : el
      ),
    }));
    get().pushToHistory();
    get().persist();
  },

  ungroupSelected: () => {
    const state = get();
    set((s) => ({
      elements: s.elements.map((el) =>
        s.selectedElementIds.includes(el.id) ? { ...el, groupId: undefined } : el
      ),
    }));
    get().pushToHistory();
    get().persist();
  },

  selectAll: () => {
    set((state) => ({
      selectedElementIds: state.elements.filter((el) => !el.isDeleted).map((el) => el.id),
    }));
  },

  clearAll: () => {
    set({ elements: [], selectedElementIds: [], historyIndex: 0, history: [{ elements: [] }] });
    get().persist();
  },

  persist: () => {
    const state = get();
    saveToStorage(state.elements, state.scrollX, state.scrollY, state.zoom, state.theme);
  },
}));

export function createNewElement(
  type: ElementType,
  x: number,
  y: number,
  overrides?: Partial<CanvasElement>
): CanvasElement {
  // Try to use the store's defaultProps if available, fallback to DEFAULT_PROPS
  const defaults = useStore.getState().defaultProps || DEFAULT_PROPS;

  return {
    id: nanoid(),
    type,
    x, y,
    width: 0,
    height: 0,
    angle: 0,
    strokeColor: defaults.strokeColor,
    backgroundColor: defaults.backgroundColor,
    fillStyle: defaults.fillStyle,
    strokeWidth: defaults.strokeWidth,
    strokeStyle: defaults.strokeStyle,
    roughness: defaults.roughness,
    opacity: defaults.opacity,
    isDeleted: false,
    seed: Math.floor(Math.random() * 2 ** 31),
    roundness: defaults.roundness,
    fontSize: defaults.fontSize,
    textAlign: defaults.textAlign,
    ...overrides,
  };
}

