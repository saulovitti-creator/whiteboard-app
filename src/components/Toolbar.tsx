import React, { useState } from 'react';
import { useStore } from '../store/useStore';
import {
  MousePointer2, Square, Circle, Diamond, ArrowUpRight, Minus,
  Type, Pencil, Eraser, Grid3x3, Download, Upload, Image,
  Sun, Moon, Trash2, AlertTriangle
} from 'lucide-react';
import { exportToPNG, exportToJSON } from '../utils/renderer';

// Modal de confirmação customizado (substitui window.confirm)
function ConfirmModal({ onConfirm, onCancel }: { onConfirm: () => void; onCancel: () => void }) {
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onCancel}
      />
      {/* Card */}
      <div className="relative z-10 w-80 rounded-2xl bg-[#2a2a3d] border border-[#3f3f5a]/80 shadow-2xl p-6 flex flex-col items-center gap-4 animate-[fadeIn_0.15s_ease]">
        <div className="w-12 h-12 rounded-full bg-red-500/20 flex items-center justify-center">
          <AlertTriangle size={24} className="text-red-400" />
        </div>
        <div className="text-center">
          <h2 className="text-white font-bold text-base mb-1">Limpar a tela?</h2>
          <p className="text-gray-400 text-sm">Todos os elementos serão removidos. Esta ação não pode ser desfeita.</p>
        </div>
        <div className="flex gap-3 w-full">
          <button
            onClick={onCancel}
            className="flex-1 py-2 rounded-xl bg-[#1e1e2e] border border-[#3f3f5a]/60 text-gray-300 hover:bg-[#3f3f5a] transition-all text-sm font-medium"
          >
            Cancelar
          </button>
          <button
            onClick={onConfirm}
            className="flex-1 py-2 rounded-xl bg-red-600 hover:bg-red-500 active:bg-red-700 text-white transition-all text-sm font-semibold"
          >
            Limpar Tudo
          </button>
        </div>
      </div>
    </div>
  );
}

export default function Toolbar() {
  const activeTool = useStore((s) => s.activeTool);
  const setActiveTool = useStore((s) => s.setActiveTool);
  const showGrid = useStore((s) => s.showGrid);
  const setShowGrid = useStore((s) => s.setShowGrid);
  const theme = useStore((s) => s.theme);
  const setTheme = useStore((s) => s.setTheme);
  const elements = useStore((s) => s.elements);
  const setElements = useStore((s) => s.setElements);
  const clearAll = useStore((s) => s.clearAll);

  const [showConfirm, setShowConfirm] = useState(false);

  const handleClearConfirm = () => {
    clearAll();
    setShowConfirm(false);
  };

  const tools = [
    { id: 'select', icon: <MousePointer2 size={18} />, label: 'Selecionar (V)' },
    { id: 'rectangle', icon: <Square size={18} />, label: 'Retângulo (R)' },
    { id: 'ellipse', icon: <Circle size={18} />, label: 'Elipse (E)' },
    { id: 'diamond', icon: <Diamond size={18} />, label: 'Losango (D)' },
    { id: 'arrow', icon: <ArrowUpRight size={18} />, label: 'Seta (A)' },
    { id: 'line', icon: <Minus size={18} />, label: 'Linha (L)' },
    { id: 'text', icon: <Type size={18} />, label: 'Texto (T)' },
    { id: 'freedraw', icon: <Pencil size={18} />, label: 'Lápis (P)' },
    { id: 'eraser', icon: <Eraser size={18} />, label: 'Borracha (X)' },
  ];

  const handleImportJSON = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const data = JSON.parse(ev.target?.result as string);
          if (data.elements) {
            setElements(data.elements);
            useStore.getState().pushToHistory();
          }
        } catch {
          alert('Arquivo JSON inválido');
        }
      };
      reader.readAsText(file);
    };
    input.click();
  };

  return (
    <>
      {/* Modal de confirmação */}
      {showConfirm && (
        <ConfirmModal
          onConfirm={handleClearConfirm}
          onCancel={() => setShowConfirm(false)}
        />
      )}

      {/* Barra de ferramentas principal */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-1 px-3 py-2 rounded-2xl bg-[#2a2a3d]/95 backdrop-blur-md shadow-2xl border border-[#3f3f5a]/60">
        {tools.map((tool) => (
          <button
            key={tool.id}
            onClick={() => setActiveTool(tool.id)}
            title={tool.label}
            className={`relative p-2.5 rounded-xl transition-all duration-150 flex items-center justify-center group ${
              activeTool === tool.id
                ? 'bg-[#6c63ff] text-white shadow-lg shadow-[#6c63ff]/25'
                : 'text-gray-400 hover:bg-[#3f3f5a]/70 hover:text-gray-200'
            }`}
          >
            {tool.icon}
            {/* Tooltip */}
            <span className="absolute -bottom-9 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded text-[10px] bg-black/80 text-gray-300 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
              {tool.label}
            </span>
          </button>
        ))}

        {/* Separador */}
        <div className="w-px h-6 bg-[#3f3f5a] mx-1" />

        {/* Grade */}
        <button
          onClick={() => setShowGrid(!showGrid)}
          title="Mostrar/Ocultar Grade (Ctrl+')"
          className={`p-2.5 rounded-xl transition-all duration-150 flex items-center justify-center ${
            showGrid
              ? 'bg-[#6c63ff]/30 text-[#6c63ff]'
              : 'text-gray-400 hover:bg-[#3f3f5a]/70 hover:text-gray-200'
          }`}
        >
          <Grid3x3 size={18} />
        </button>

        {/* Alternar tema */}
        <button
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          title={`Mudar para modo ${theme === 'dark' ? 'Claro' : 'Escuro'}`}
          className="p-2.5 rounded-xl transition-all duration-150 flex items-center justify-center text-gray-400 hover:bg-[#3f3f5a]/70 hover:text-gray-200"
        >
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </div>

      {/* Botões canto superior direito */}
      <div className="absolute top-4 right-4 z-50 flex items-center gap-2">
        <button
          onClick={() => exportToPNG(elements)}
          title="Exportar como PNG"
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#2a2a3d]/95 backdrop-blur-md border border-[#3f3f5a]/60 text-gray-300 hover:text-white hover:bg-[#3f3f5a] transition-all text-xs font-medium"
        >
          <Image size={14} />
          Exportar PNG
        </button>
        <button
          onClick={() => exportToJSON(elements)}
          title="Exportar como JSON"
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#2a2a3d]/95 backdrop-blur-md border border-[#3f3f5a]/60 text-gray-300 hover:text-white hover:bg-[#3f3f5a] transition-all text-xs font-medium"
        >
          <Download size={14} />
          Exportar JSON
        </button>
        <button
          onClick={handleImportJSON}
          title="Importar arquivo JSON"
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#2a2a3d]/95 backdrop-blur-md border border-[#3f3f5a]/60 text-gray-300 hover:text-white hover:bg-[#3f3f5a] transition-all text-xs font-medium"
        >
          <Upload size={14} />
          Importar
        </button>

        {/* Separador */}
        <div className="w-px h-6 bg-[#3f3f5a]/80" />

        {/* Limpar Tela */}
        <button
          onClick={() => setShowConfirm(true)}
          title="Limpar toda a tela"
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-600 hover:bg-red-500 active:bg-red-700 border border-red-500/60 text-white transition-all text-xs font-semibold shadow-lg shadow-red-900/30"
        >
          <Trash2 size={14} />
          Limpar Tela
        </button>
      </div>
    </>
  );
}
