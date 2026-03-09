/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Camera, 
  Upload, 
  FileText, 
  CheckCircle2, 
  ChevronDown, 
  ChevronUp, 
  Filter, 
  ArrowUpDown, 
  History as HistoryIcon, 
  Plus, 
  Trash2, 
  Play, 
  Save,
  X,
  Loader2,
  AlertCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { extractOSData, OSItem, OSData } from './services/geminiService';
import { saveOS, getAllOS, deleteOS, saveProductPhoto, getProductPhoto } from './services/dbService';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

type View = 'home' | 'review' | 'separation' | 'history';

export default function App() {
  const [view, setView] = useState<View>('home');
  const [currentOS, setCurrentOS] = useState<OSData | null>(null);
  const [history, setHistory] = useState<OSData[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filterOnlyPending, setFilterOnlyPending] = useState(false);
  const [sortBy, setSortBy] = useState<'rua' | 'predio' | 'apartamento'>('rua');
  const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set());
  const [viewingFullImage, setViewingFullImage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const productPhotoInputRef = useRef<HTMLInputElement>(null);
  const [activePhotoItemId, setActivePhotoItemId] = useState<string | null>(null);

  useEffect(() => {
    loadHistory();
  }, []);

  const loadHistory = async () => {
    const data = await getAllOS();
    setHistory(data.sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime()));
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setError(null);

    try {
      const reader = new FileReader();
      reader.onload = async (event) => {
        const base64 = event.target?.result as string;
        const itens = await extractOSData(base64, file.type);
        
        if (itens.length === 0) {
          setError("Não foi possível identificar itens na OS. Tente uma foto mais nítida.");
          setLoading(false);
          return;
        }

        // Check for existing photos in catalog
        const itensWithPhotos = await Promise.all(itens.map(async (item) => {
          const foto = await getProductPhoto(item.codigo);
          return { ...item, fotoProduto: foto };
        }));

        if (view === 'separation' && currentOS) {
          // Append to current OS
          const updatedItens = [...currentOS.itens, ...itensWithPhotos];
          const updatedOS = { ...currentOS, itens: updatedItens };
          setCurrentOS(updatedOS);
          await saveOS(updatedOS);
        } else {
          // Create new OS or replace in review
          const newOS: OSData = {
            id: currentOS?.id || crypto.randomUUID(),
            data: currentOS?.data || new Date().toISOString(),
            itens: view === 'review' && currentOS ? [...currentOS.itens, ...itensWithPhotos] : itensWithPhotos,
            status: view === 'separation' ? 'em_progresso' : 'pendente'
          };
          setCurrentOS(newOS);
          if (view !== 'review') setView('review');
        }
        
        setLoading(false);
        // Clear input so same file can be selected again if needed
        e.target.value = '';
      };
      reader.readAsDataURL(file);
    } catch (err) {
      setError("Erro ao processar arquivo. Tente novamente.");
      setLoading(false);
    }
  };

  const handleProductPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activePhotoItemId || !currentOS) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const base64 = event.target?.result as string;
      
      const itemToUpdate = currentOS.itens.find(i => i.id === activePhotoItemId);
      if (itemToUpdate) {
        // Save to catalog
        await saveProductPhoto(itemToUpdate.codigo, base64);
        
        // Update current OS state
        const newItens = currentOS.itens.map(item => {
          if (item.codigo === itemToUpdate.codigo) {
            return { ...item, fotoProduto: base64 };
          }
          return item;
        });
        
        const updatedOS = { ...currentOS, itens: newItens };
        setCurrentOS(updatedOS);
        saveOS(updatedOS);
      }
      setActivePhotoItemId(null);
    };
    reader.readAsDataURL(file);
  };

  const startSeparation = async () => {
    if (!currentOS) return;
    const osWithStatus = { ...currentOS, status: 'em_progresso' as const };
    setCurrentOS(osWithStatus);
    await saveOS(osWithStatus);
    setView('separation');
    loadHistory();
  };

  const toggleItemSeparated = (itemId: string) => {
    if (!currentOS) return;
    const newItens = currentOS.itens.map(item => {
      if (item.id === itemId) {
        const isSeparated = !item.separado;
        return { 
          ...item, 
          separado: isSeparated,
          caixasSeparadas: item.caixasSeparadas.map(() => isSeparated)
        };
      }
      return item;
    });
    const updatedOS = { ...currentOS, itens: newItens };
    setCurrentOS(updatedOS);
    saveOS(updatedOS);
  };

  const toggleBoxSeparated = (itemId: string, boxIndex: number) => {
    if (!currentOS) return;
    const newItens = currentOS.itens.map(item => {
      if (item.id === itemId) {
        const newBoxes = [...item.caixasSeparadas];
        newBoxes[boxIndex] = !newBoxes[boxIndex];
        const allChecked = newBoxes.every(b => b);
        return { ...item, caixasSeparadas: newBoxes, separado: allChecked };
      }
      return item;
    });
    const updatedOS = { ...currentOS, itens: newItens };
    setCurrentOS(updatedOS);
    saveOS(updatedOS);
  };

  const toggleExpand = (itemId: string) => {
    const newSet = new Set(expandedItems);
    if (newSet.has(itemId)) newSet.delete(itemId);
    else newSet.add(itemId);
    setExpandedItems(newSet);
  };

  const markAllInStreet = (rua: string) => {
    if (!currentOS) return;
    const newItens = currentOS.itens.map(item => {
      if (item.rua === rua) {
        return { 
          ...item, 
          separado: true,
          caixasSeparadas: item.caixasSeparadas.map(() => true)
        };
      }
      return item;
    });
    const updatedOS = { ...currentOS, itens: newItens };
    setCurrentOS(updatedOS);
    saveOS(updatedOS);
  };

  const unmarkAll = () => {
    if (!currentOS) return;
    const newItens = currentOS.itens.map(item => ({
      ...item,
      separado: false,
      caixasSeparadas: item.caixasSeparadas.map(() => false)
    }));
    const updatedOS = { ...currentOS, itens: newItens };
    setCurrentOS(updatedOS);
    saveOS(updatedOS);
  };

  const finalizeOS = async () => {
    if (!currentOS) return;
    const updatedOS = { ...currentOS, status: 'concluido' as const };
    await saveOS(updatedOS);
    setView('home');
    setCurrentOS(null);
    loadHistory();
  };

  const sortedItens = currentOS?.itens.sort((a, b) => {
    if (sortBy === 'rua') return a.rua.localeCompare(b.rua);
    if (sortBy === 'predio') return a.predio.localeCompare(b.predio);
    return a.apartamento.localeCompare(b.apartamento);
  }).filter(item => filterOnlyPending ? !item.separado : true) || [];

  const totalItems = currentOS?.itens.length || 0;
  const separatedItems = currentOS?.itens.filter(i => i.separado).length || 0;
  const totalBoxes = currentOS?.itens.reduce((acc, i) => acc + i.qtCaixa, 0) || 0;
  const separatedBoxes = currentOS?.itens.reduce((acc, i) => acc + i.caixasSeparadas.filter(b => b).length, 0) || 0;

  return (
    <div className="min-h-screen flex flex-col max-w-md mx-auto relative overflow-hidden">
      <div className="scanline" />
      
      {/* Header */}
      <header className="p-4 system-panel border-b-0 rounded-b-2xl z-10">
        <div className="flex justify-between items-center mb-2">
          <h1 className="font-display text-xl font-bold text-system-blue neon-text">
            SISTEMA DE SEPARAÇÃO
          </h1>
          {view !== 'home' && (
            <button 
              onClick={() => {
                if (view === 'separation') finalizeOS();
                else setView('home');
              }}
              className="p-2 rounded-full bg-system-blue/10 text-system-blue border border-system-blue/30"
            >
              <X size={20} />
            </button>
          )}
        </div>
        
        {view === 'separation' && currentOS && (
          <div className="space-y-2">
            <div className="flex justify-between text-xs font-display text-system-blue/70 uppercase tracking-widest">
              <span>Progresso da Missão</span>
              <span>{separatedItems} / {totalItems} Itens</span>
            </div>
            <div className="h-2 w-full bg-system-border rounded-full overflow-hidden">
              <motion.div 
                initial={{ width: 0 }}
                animate={{ width: `${(separatedItems / totalItems) * 100}%` }}
                className="h-full bg-system-blue shadow-[0_0_10px_rgba(0,210,255,0.8)]"
              />
            </div>
            <div className="text-[10px] text-center text-system-purple/80 font-mono">
              CAIXAS: {separatedBoxes} / {totalBoxes}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1 overflow-y-auto p-4 space-y-4">
        <AnimatePresence mode="wait">
          {loading && (
            <motion.div 
              key="loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center justify-center h-64 space-y-4"
            >
              <Loader2 className="w-12 h-12 text-system-blue animate-spin" />
              <p className="font-display text-system-blue neon-text animate-pulse">ANALISANDO OS...</p>
            </motion.div>
          )}

          {error && (
            <motion.div 
              key="error"
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="p-4 bg-red-900/20 border border-red-500/50 rounded-xl flex items-start space-x-3"
            >
              <AlertCircle className="text-red-500 shrink-0" />
              <div>
                <p className="text-red-500 font-bold">ERRO DE SISTEMA</p>
                <p className="text-sm text-red-200/70">{error}</p>
                <button 
                  onClick={() => setError(null)}
                  className="mt-2 text-xs text-red-400 underline"
                >
                  Tentar novamente
                </button>
              </div>
            </motion.div>
          )}

          {view === 'home' && !loading && (
            <motion.div 
              key="home"
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              className="space-y-6"
            >
              <div className="grid grid-cols-2 gap-4">
                <button 
                  onClick={() => fileInputRef.current?.click()}
                  className="system-panel p-6 rounded-2xl flex flex-col items-center justify-center space-y-3 active:scale-95 transition-transform"
                >
                  <Camera size={32} className="text-system-blue" />
                  <span className="text-xs font-display text-center">CAPTURAR OS</span>
                </button>
                <button 
                  onClick={() => fileInputRef.current?.click()}
                  className="system-panel p-6 rounded-2xl flex flex-col items-center justify-center space-y-3 active:scale-95 transition-transform"
                >
                  <Upload size={32} className="text-system-purple" />
                  <span className="text-xs font-display text-center">IMPORTAR ARQUIVO</span>
                </button>
              </div>

              <input 
                type="file" 
                ref={fileInputRef} 
                className="hidden" 
                accept="image/*,application/pdf,.doc,.docx" 
                onChange={handleFileUpload}
              />

              <div className="space-y-3">
                <div className="flex items-center space-x-2 text-system-blue/60">
                  <HistoryIcon size={16} />
                  <h2 className="text-xs font-display uppercase tracking-widest">Histórico de Missões</h2>
                </div>
                {history.length === 0 ? (
                  <div className="p-8 text-center text-system-border font-display text-sm">
                    NENHUMA OS REGISTRADA
                  </div>
                ) : (
                  history.map(os => (
                    <div 
                      key={os.id}
                      className="system-panel p-4 rounded-xl flex justify-between items-center group"
                    >
                      <div 
                        className="flex-1 cursor-pointer"
                        onClick={() => {
                          setCurrentOS(os);
                          setView('separation');
                        }}
                      >
                        <div className="text-sm font-bold text-white">OS #{os.id.slice(0, 8)}</div>
                        <div className="text-[10px] text-system-blue/50">{new Date(os.data).toLocaleString('pt-BR')}</div>
                        <div className="text-[10px] text-system-purple/70 uppercase">{os.status.replace('_', ' ')}</div>
                      </div>
                      <button 
                        onClick={() => {
                          deleteOS(os.id);
                          loadHistory();
                        }}
                        className="p-2 text-red-500/50 hover:text-red-500"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          )}

          {view === 'review' && currentOS && (
            <motion.div 
              key="review"
              initial={{ x: 50, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              className="space-y-4"
            >
              <div className="system-panel p-4 rounded-xl border-system-purple/30">
                <h2 className="text-sm font-display text-system-purple neon-text mb-2">REVISÃO DE DADOS</h2>
                <p className="text-xs text-white/60 mb-4">Verifique se o sistema identificou os itens corretamente antes de iniciar.</p>
                
                <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-2">
                  {currentOS.itens.map((item, idx) => (
                    <div key={item.id} className="p-3 bg-black/40 border border-system-border rounded-lg space-y-2">
                      <div className="flex justify-between items-start">
                        <span className="text-[10px] font-mono text-system-blue">ITEM {idx + 1}</span>
                        <div className="flex items-center space-x-2">
                          <input 
                            className="bg-transparent border-b border-system-border text-xs text-white w-24 text-right focus:border-system-blue outline-none"
                            value={item.codigo}
                            onChange={(e) => {
                              const newItens = [...currentOS.itens];
                              newItens[idx].codigo = e.target.value;
                              setCurrentOS({ ...currentOS, itens: newItens });
                            }}
                          />
                          <button 
                            onClick={() => {
                              const newItens = currentOS.itens.filter(i => i.id !== item.id);
                              setCurrentOS({ ...currentOS, itens: newItens });
                            }}
                            className="text-red-500/50 hover:text-red-500"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                      <textarea 
                        className="bg-transparent border-b border-system-border text-xs text-white w-full focus:border-system-blue outline-none resize-none"
                        value={item.descricao}
                        rows={2}
                        onChange={(e) => {
                          const newItens = [...currentOS.itens];
                          newItens[idx].descricao = e.target.value;
                          setCurrentOS({ ...currentOS, itens: newItens });
                        }}
                      />
                      <div className="grid grid-cols-4 gap-2">
                        <div className="flex flex-col">
                          <label className="text-[8px] text-system-blue/50 uppercase">Rua</label>
                          <input 
                            className="bg-transparent border-b border-system-border text-xs text-white focus:border-system-blue outline-none"
                            value={item.rua}
                            onChange={(e) => {
                              const newItens = [...currentOS.itens];
                              newItens[idx].rua = e.target.value;
                              setCurrentOS({ ...currentOS, itens: newItens });
                            }}
                          />
                        </div>
                        <div className="flex flex-col">
                          <label className="text-[8px] text-system-blue/50 uppercase">Pred</label>
                          <input 
                            className="bg-transparent border-b border-system-border text-xs text-white focus:border-system-blue outline-none"
                            value={item.predio}
                            onChange={(e) => {
                              const newItens = [...currentOS.itens];
                              newItens[idx].predio = e.target.value;
                              setCurrentOS({ ...currentOS, itens: newItens });
                            }}
                          />
                        </div>
                        <div className="flex flex-col">
                          <label className="text-[8px] text-system-blue/50 uppercase">Apt</label>
                          <input 
                            className="bg-transparent border-b border-system-border text-xs text-white focus:border-system-blue outline-none"
                            value={item.apartamento}
                            onChange={(e) => {
                              const newItens = [...currentOS.itens];
                              newItens[idx].apartamento = e.target.value;
                              setCurrentOS({ ...currentOS, itens: newItens });
                            }}
                          />
                        </div>
                        <div className="flex flex-col">
                          <label className="text-[8px] text-system-blue/50 uppercase">Cx</label>
                          <input 
                            type="number"
                            className="bg-transparent border-b border-system-border text-xs text-white focus:border-system-blue outline-none"
                            value={item.qtCaixa}
                            onChange={(e) => {
                              const val = parseInt(e.target.value) || 0;
                              const newItens = [...currentOS.itens];
                              newItens[idx].qtCaixa = val;
                              newItens[idx].caixasSeparadas = new Array(val).fill(false);
                              setCurrentOS({ ...currentOS, itens: newItens });
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <button 
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-3 mt-4 border border-dashed border-system-blue/30 rounded-xl text-system-blue text-xs font-display flex items-center justify-center space-x-2 hover:bg-system-blue/5 transition-colors"
                >
                  <Plus size={16} />
                  <span>ADICIONAR MAIS PÁGINAS / ITENS</span>
                </button>
              </div>

              <button 
                onClick={startSeparation}
                className="w-full py-4 bg-system-blue text-black font-display font-bold rounded-xl shadow-[0_0_20px_rgba(0,210,255,0.4)] active:scale-95 transition-transform flex items-center justify-center space-x-2"
              >
                <Play size={20} fill="black" />
                <span>INICIAR SEPARAÇÃO</span>
              </button>
            </motion.div>
          )}

          {view === 'separation' && currentOS && (
            <motion.div 
              key="separation"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="space-y-4 pb-24"
            >
              {/* Toolbar */}
              <div className="flex space-x-2 overflow-x-auto pb-2 scrollbar-hide">
                <button 
                  onClick={() => setFilterOnlyPending(!filterOnlyPending)}
                  className={cn(
                    "px-3 py-2 rounded-lg border text-[10px] font-display flex items-center space-x-1 shrink-0",
                    filterOnlyPending ? "bg-system-blue text-black border-system-blue" : "bg-system-dark text-system-blue border-system-blue/30"
                  )}
                >
                  <Filter size={12} />
                  <span>{filterOnlyPending ? "APENAS PENDENTES" : "TODOS"}</span>
                </button>
                <button 
                  onClick={() => setSortBy(sortBy === 'rua' ? 'predio' : sortBy === 'predio' ? 'apartamento' : 'rua')}
                  className="px-3 py-2 rounded-lg border border-system-blue/30 bg-system-dark text-system-blue text-[10px] font-display flex items-center space-x-1 shrink-0"
                >
                  <ArrowUpDown size={12} />
                  <span>ORDEM: {sortBy.toUpperCase()}</span>
                </button>
                <button 
                  onClick={unmarkAll}
                  className="px-3 py-2 rounded-lg border border-red-500/30 bg-system-dark text-red-500 text-[10px] font-display flex items-center space-x-1 shrink-0"
                >
                  <X size={12} />
                  <span>DESMARCAR TODOS</span>
                </button>
                <button 
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-2 rounded-lg border border-system-purple/30 bg-system-dark text-system-purple text-[10px] font-display flex items-center space-x-1 shrink-0"
                >
                  <Plus size={12} />
                  <span>ADICIONAR PÁGINA</span>
                </button>
              </div>

              {/* Product List */}
              <div className="space-y-3">
                {sortedItens.map((item) => (
                  <motion.div 
                    layout
                    key={item.id}
                    className={cn(
                      "mission-card system-panel p-4 rounded-xl relative",
                      item.separado && "completed"
                    )}
                  >
                    <div className="flex justify-between items-start mb-2">
                      <div className="flex-1 flex space-x-3">
                        {/* Product Photo Thumbnail */}
                        <div 
                          className="w-16 h-16 rounded-lg border border-system-border bg-black/40 flex items-center justify-center overflow-hidden shrink-0 cursor-pointer relative group"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (item.fotoProduto) {
                              setViewingFullImage(item.fotoProduto);
                            } else {
                              setActivePhotoItemId(item.id);
                              productPhotoInputRef.current?.click();
                            }
                          }}
                        >
                          {item.fotoProduto ? (
                            <img src={item.fotoProduto} alt="Produto" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                          ) : (
                            <Camera size={20} className="text-system-blue/30 group-hover:text-system-blue transition-colors" />
                          )}
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                            {item.fotoProduto ? <Plus size={16} className="text-white" onClick={(e) => {
                              e.stopPropagation();
                              setActivePhotoItemId(item.id);
                              productPhotoInputRef.current?.click();
                            }} /> : <Plus size={16} className="text-white" />}
                          </div>
                        </div>

                        <div className="flex-1">
                          <div className="text-[10px] font-mono text-system-blue/70">CÓDIGO: {item.codigo}</div>
                          <h3 className="text-sm font-bold text-white leading-tight">{item.descricao}</h3>
                        </div>
                      </div>
                      <button 
                        onClick={() => toggleItemSeparated(item.id)}
                        className={cn(
                          "w-8 h-8 rounded-lg border-2 flex items-center justify-center transition-colors shrink-0",
                          item.separado ? "bg-system-blue border-system-blue text-black" : "border-system-border text-transparent"
                        )}
                      >
                        <CheckCircle2 size={20} />
                      </button>
                    </div>

                    <input 
                      type="file" 
                      ref={productPhotoInputRef} 
                      className="hidden" 
                      accept="image/*" 
                      capture="environment"
                      onChange={handleProductPhotoUpload}
                    />

                    <div className="grid grid-cols-3 gap-2 mb-3">
                      <div className="bg-black/30 p-2 rounded border border-system-border/50">
                        <div className="text-[8px] text-system-blue/50 uppercase">Rua</div>
                        <div className="text-xs font-bold">{item.rua}</div>
                      </div>
                      <div className="bg-black/30 p-2 rounded border border-system-border/50">
                        <div className="text-[8px] text-system-blue/50 uppercase">Prédio</div>
                        <div className="text-xs font-bold">{item.predio}</div>
                      </div>
                      <div className="bg-black/30 p-2 rounded border border-system-border/50">
                        <div className="text-[8px] text-system-blue/50 uppercase">Apt</div>
                        <div className="text-xs font-bold">{item.apartamento}</div>
                      </div>
                    </div>

                    <div className="flex justify-between items-center text-[10px] font-mono">
                      <div className="flex space-x-4">
                        <span className="text-system-purple">EMB: {item.emb}</span>
                        <span className="text-system-blue">CAIXAS: {item.qtCaixa}</span>
                        <span className="text-white/50">AVULSO: {item.qtAvul}</span>
                      </div>
                      {item.qtCaixa > 1 && (
                        <button 
                          onClick={() => toggleExpand(item.id)}
                          className="flex items-center space-x-1 text-system-blue"
                        >
                          <span>CONTAR CAIXAS</span>
                          {expandedItems.has(item.id) ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                        </button>
                      )}
                    </div>

                    <AnimatePresence>
                      {expandedItems.has(item.id) && (
                        <motion.div 
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          className="overflow-hidden mt-3 pt-3 border-t border-system-border/30"
                        >
                          <div className="grid grid-cols-2 gap-2">
                            {item.caixasSeparadas.map((checked, bIdx) => (
                              <button 
                                key={bIdx}
                                onClick={() => toggleBoxSeparated(item.id, bIdx)}
                                className={cn(
                                  "p-2 rounded border text-[10px] font-display flex items-center justify-between",
                                  checked ? "bg-system-blue/20 border-system-blue text-system-blue" : "bg-black/20 border-system-border text-white/40"
                                )}
                              >
                                <span>CAIXA {bIdx + 1}</span>
                                {checked && <CheckCircle2 size={12} />}
                              </button>
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {!item.separado && (
                      <button 
                        onClick={() => markAllInStreet(item.rua)}
                        className="mt-3 w-full py-1 text-[8px] font-display text-system-blue/40 hover:text-system-blue border border-system-blue/10 rounded"
                      >
                        MARCAR TODOS DA RUA {item.rua}
                      </button>
                    )}
                  </motion.div>
                ))}
              </div>

              {/* Bottom Actions */}
              <div className="fixed bottom-0 left-0 right-0 p-4 bg-system-dark/90 backdrop-blur-md border-t border-system-border z-20 max-w-md mx-auto">
                <button 
                  onClick={finalizeOS}
                  className="w-full py-4 bg-system-purple text-white font-display font-bold rounded-xl shadow-[0_0_20px_rgba(157,80,187,0.4)] active:scale-95 transition-transform"
                >
                  FINALIZAR SEPARAÇÃO
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Background Effects */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute top-1/4 -left-20 w-64 h-64 bg-system-blue/5 rounded-full blur-[100px]" />
        <div className="absolute bottom-1/4 -right-20 w-64 h-64 bg-system-purple/5 rounded-full blur-[100px]" />
      </div>

      {/* Full Image Viewer Modal */}
      <AnimatePresence>
        {viewingFullImage && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/95 backdrop-blur-sm"
            onClick={() => setViewingFullImage(null)}
          >
            <motion.div 
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.8, opacity: 0 }}
              className="relative max-w-full max-h-full system-panel p-2 rounded-2xl border-system-blue/50"
              onClick={(e) => e.stopPropagation()}
            >
              <img 
                src={viewingFullImage} 
                alt="Produto Expandido" 
                className="max-w-full max-h-[80vh] rounded-xl object-contain"
                referrerPolicy="no-referrer"
              />
              <button 
                onClick={() => setViewingFullImage(null)}
                className="absolute -top-4 -right-4 p-2 bg-system-blue text-black rounded-full shadow-lg"
              >
                <X size={24} />
              </button>
              <div className="mt-4 text-center">
                <p className="text-system-blue font-display text-xs neon-text uppercase tracking-widest">Visualização de Item</p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
