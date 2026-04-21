import React, { useState, useRef, useCallback, useEffect } from 'react';
import { useStore, CanvasElement } from '../store/useStore';
import { ChevronDown, ChevronUp, GripHorizontal } from 'lucide-react';

const STROKE_COLORS = [
  { name: 'Preto', value: '#1e1e2e' },
  { name: 'Branco', value: '#e0e0e0' },
  { name: 'Vermelho', value: '#e03131' },
  { name: 'Verde', value: '#2f9e44' },
  { name: 'Azul', value: '#1971c2' },
  { name: 'Laranja', value: '#e8590c' },
  { name: 'Roxo', value: '#9c36b5' },
  { name: 'Amarelo', value: '#e8c600' },
  { name: 'Rosa', value: '#e64980' },
  { name: 'Ciano', value: '#0ca678' },
];

const BG_COLORS = [
  { name: 'Transparente', value: 'transparent' },
  { name: 'Branco', value: '#ffffff30' },
  { name: 'Vermelho', value: '#e0313140' },
  { name: 'Verde', value: '#2f9e4440' },
  { name: 'Azul', value: '#1971c240' },
  { name: 'Laranja', value: '#e8590c40' },
  { name: 'Roxo', value: '#9c36b540' },
  { name: 'Amarelo', value: '#e8c60040' },
  { name: 'Rosa', value: '#e6498040' },
  { name: 'Ciano', value: '#0ca67840' },
];

function ColorSwatch({ value, active, onClick, title, isTransparent }: {
  value: string; active: boolean; onClick: () => void; title: string; isTransparent?: boolean;
}) {
  return (
    <button
      title={title}
      onClick={onClick}
      className={`w-7 h-7 rounded-lg border-2 transition-all duration-150 flex items-center justify-center flex-shrink-0 ${
        active ? 'border-[#6c63ff] scale-110 shadow-lg shadow-[#6c63ff]/30' : 'border-transparent hover:border-gray-400/60'
      }`}
      style={{
        background: isTransparent
          ? 'repeating-conic-gradient(#3a3a4a 0% 25%, #2a2a3d 0% 50%) 50% / 8px 8px'
          : value,
      }}
    >
      {isTransparent && <span className="text-red-400 font-bold text-sm leading-none select-none">×</span>}
    </button>
  );
}

function ColorPickerSection({ label, colors, value, onChange }: {
  label: string; colors: { name: string; value: string }[]; value: string; onChange: (v: string) => void;
}) {
  return (
    <div className="mb-4">
      <label className="text-[10px] uppercase tracking-widest text-gray-500 mb-2 block font-semibold">{label}</label>
      <div className="flex flex-wrap gap-1.5 mb-2">
        {colors.map((c) => (
          <ColorSwatch
            key={c.value} title={c.name} value={c.value}
            active={value === c.value} onClick={() => onChange(c.value)}
            isTransparent={c.value === 'transparent'}
          />
        ))}
      </div>
      <div className="flex items-center gap-2 mt-1">
        <div className="w-6 h-6 rounded flex-shrink-0 border border-[#3f3f5a] cursor-pointer relative overflow-hidden" title="Cor personalizada">
          <input
            type="color"
            value={value !== 'transparent' ? value : '#ffffff'}
            onChange={(e) => onChange(e.target.value)}
            className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
          />
          <div className="w-full h-full rounded" style={{ background: value !== 'transparent' ? value : '#444' }} />
        </div>
        <span className="text-[10px] text-gray-500 font-mono truncate">{value !== 'transparent' ? value : 'transparente'}</span>
      </div>
    </div>
  );
}

function ButtonGroup<T extends string>({ options, value, onChange, label }: {
  options: { label: string; value: T }[]; value: T; onChange: (val: T) => void; label: string;
}) {
  return (
    <div className="mb-4">
      <label className="text-[10px] uppercase tracking-widest text-gray-500 mb-1.5 block font-semibold">{label}</label>
      <div className="flex gap-1">
        {options.map((opt) => (
          <button
            key={opt.value}
            onClick={() => onChange(opt.value)}
            title={opt.label}
            className={`flex-1 px-1.5 py-1.5 rounded-lg text-[10px] font-medium transition-all min-w-0 truncate ${
              value === opt.value
                ? 'bg-[#6c63ff] text-white'
                : 'bg-[#1e1e2e] text-gray-400 hover:bg-[#3f3f5a] hover:text-gray-200'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function SliderControl({ label, value, min, max, step, onChange, unit }: {
  label: string; value: number; min: number; max: number; step: number;
  onChange: (val: number) => void; unit?: string;
}) {
  return (
    <div className="mb-4">
      <div className="flex items-center justify-between mb-1">
        <label className="text-[10px] uppercase tracking-widest text-gray-500 font-semibold">{label}</label>
        <span className="text-[10px] text-gray-400 font-mono">{value}{unit}</span>
      </div>
      <input
        type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-1.5 bg-[#1e1e2e] rounded-lg appearance-none cursor-pointer accent-[#6c63ff]"
      />
    </div>
  );
}

export default function PropertiesPanel() {
  const selectedElementIds = useStore((s) => s.selectedElementIds);
  const elements = useStore((s) => s.elements);
  const updateElement = useStore((s) => s.updateElement);
  const pushToHistory = useStore((s) => s.pushToHistory);
  const defaultProps = useStore((s) => s.defaultProps);
  const setDefaultProps = useStore((s) => s.setDefaultProps);
  const activeTool = useStore((s) => s.activeTool);

  // Minimizar/Expandir
  const [collapsed, setCollapsed] = useState(false);

  // Arrastar livremente
  const panelRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: window.innerWidth - 260, y: 80 });
  const dragging = useRef(false);
  const dragOffset = useRef({ x: 0, y: 0 });

  const onDragStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    dragging.current = true;
    dragOffset.current = {
      x: e.clientX - pos.x,
      y: e.clientY - pos.y,
    };
  }, [pos]);

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!dragging.current) return;
      const panel = panelRef.current;
      const pw = panel?.offsetWidth ?? 240;
      const ph = panel?.offsetHeight ?? 300;
      const x = Math.max(0, Math.min(window.innerWidth - pw, e.clientX - dragOffset.current.x));
      const y = Math.max(0, Math.min(window.innerHeight - ph, e.clientY - dragOffset.current.y));
      setPos({ x, y });
    };
    const onMouseUp = () => { dragging.current = false; };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  const selectedElements = elements.filter((el) => selectedElementIds.includes(el.id) && !el.isDeleted);
  const hasSelection = selectedElements.length > 0;
  const primary = hasSelection ? selectedElements[0] : (defaultProps as CanvasElement);

  const updateAll = (updates: Partial<CanvasElement>) => {
    if (hasSelection) {
      selectedElementIds.forEach((id) => updateElement(id, updates));
      pushToHistory();
    } else {
      setDefaultProps(updates as any);
    }
  };

  const isText = hasSelection
    ? selectedElements.some((el) => el.type === 'text')
    : activeTool === 'text';

  const isShape = hasSelection
    ? selectedElements.some((el) => ['rectangle', 'ellipse', 'diamond'].includes(el.type))
    : ['rectangle', 'ellipse', 'diamond', 'select'].includes(activeTool);

  return (
    <div
      ref={panelRef}
      className="fixed z-50 w-60 rounded-2xl bg-[#2a2a3d]/95 backdrop-blur-md shadow-2xl border border-[#3f3f5a]/60 overflow-hidden select-none"
      style={{ left: pos.x, top: pos.y }}
    >
      {/* Cabeçalho com drag handle */}
      <div
        className="flex items-center justify-between px-3 pt-2.5 pb-2 border-b border-[#3f3f5a]/40 cursor-grab active:cursor-grabbing"
        onMouseDown={onDragStart}
      >
        <div className="flex items-center gap-2 min-w-0">
          <GripHorizontal size={13} className="text-gray-600 flex-shrink-0" />
          <div className="min-w-0">
            <h3 className="text-[11px] font-bold text-gray-300 uppercase tracking-widest leading-tight">
              {hasSelection ? 'Estilo' : 'Estilo Padrão'}
            </h3>
            <p className="text-[10px] text-gray-500 leading-tight">
              {hasSelection
                ? `${selectedElementIds.length} elemento${selectedElementIds.length > 1 ? 's' : ''}`
                : 'Próximo elemento'}
            </p>
          </div>
        </div>
        {/* Botão minimizar */}
        <button
          onMouseDown={(e) => e.stopPropagation()}
          onClick={() => setCollapsed((c) => !c)}
          className="p-1 rounded-lg text-gray-500 hover:text-gray-200 hover:bg-[#3f3f5a]/70 transition-all flex-shrink-0 ml-1"
          title={collapsed ? 'Expandir' : 'Minimizar'}
        >
          {collapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
        </button>
      </div>

      {/* Conteúdo (ocultável) */}
      {!collapsed && (
        <div className="px-4 py-3 max-h-[calc(100vh-120px)] overflow-y-auto custom-scroll">
          <ColorPickerSection
            label="Cor do Traço"
            colors={STROKE_COLORS}
            value={primary.strokeColor}
            onChange={(v) => updateAll({ strokeColor: v })}
          />

          <ColorPickerSection
            label="Cor de Fundo"
            colors={BG_COLORS}
            value={primary.backgroundColor}
            onChange={(v) => updateAll({ backgroundColor: v })}
          />

          <ButtonGroup
            label="Preenchimento"
            options={[
              { label: 'Sem', value: 'none' },
              { label: 'Hachura', value: 'hachure' },
              { label: 'Sólido', value: 'solid' },
              { label: 'Cruzado', value: 'cross-hatch' },
            ]}
            value={primary.fillStyle}
            onChange={(v) => updateAll({ fillStyle: v as CanvasElement['fillStyle'] })}
          />

          <ButtonGroup
            label="Espessura"
            options={[
              { label: 'Fina', value: '1' },
              { label: 'Normal', value: '2' },
              { label: 'Grossa', value: '4' },
            ]}
            value={String(primary.strokeWidth)}
            onChange={(v) => updateAll({ strokeWidth: Number(v) as 1 | 2 | 4 })}
          />

          <ButtonGroup
            label="Estilo do Traço"
            options={[
              { label: 'Sólido', value: 'solid' },
              { label: 'Tracejado', value: 'dashed' },
              { label: 'Pontilhado', value: 'dotted' },
            ]}
            value={primary.strokeStyle}
            onChange={(v) => updateAll({ strokeStyle: v as CanvasElement['strokeStyle'] })}
          />

          <SliderControl
            label="Rugosidade"
            value={primary.roughness}
            min={0} max={2} step={0.5}
            onChange={(v) => updateAll({ roughness: v })}
          />

          <SliderControl
            label="Opacidade"
            value={primary.opacity}
            min={0} max={100} step={5}
            onChange={(v) => updateAll({ opacity: v })}
            unit="%"
          />

          {isShape && (
            <ButtonGroup
              label="Bordas"
              options={[
                { label: 'Reto', value: '0' },
                { label: 'Arredondado', value: '10' },
              ]}
              value={String(primary.roundness || 0)}
              onChange={(v) => updateAll({ roundness: Number(v) })}
            />
          )}

          {isText && (
            <>
              <ButtonGroup
                label="Tamanho da Fonte"
                options={[
                  { label: 'P', value: '16' },
                  { label: 'M', value: '20' },
                  { label: 'G', value: '28' },
                  { label: 'GG', value: '36' },
                ]}
                value={String(primary.fontSize || 20)}
                onChange={(v) => updateAll({ fontSize: Number(v) })}
              />
              <ButtonGroup
                label="Alinhamento"
                options={[
                  { label: 'Esq.', value: 'left' },
                  { label: 'Centro', value: 'center' },
                  { label: 'Dir.', value: 'right' },
                ]}
                value={primary.textAlign || 'center'}
                onChange={(v) => updateAll({ textAlign: v as 'left' | 'center' | 'right' })}
              />
            </>
          )}
        </div>
      )}
    </div>
  );
}
