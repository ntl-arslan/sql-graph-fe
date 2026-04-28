'use client';

import React, { useState, useCallback, useEffect } from 'react';
import {
  ReactFlow,
  Panel,
  useNodesState,
  useEdgesState,
  addEdge,
  Connection,
  Edge,
  Node,
  MarkerType,
  Background,
  Controls,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { format } from 'sql-formatter';
import { toPng } from 'html-to-image';
import { 
  Database, Play, Copy, RefreshCw, AlertCircle, Table as TableIcon, 
  Download, AlignLeft, AlignCenter, Search, Wand2 
} from 'lucide-react';
import axios from 'axios';
import { getLayoutedElements } from '@/lib/layout';
import { ParseResponse } from '@/types';

const initialSql = `SELECT 
  u.name, 
  o.order_date, 
  p.product_name 
FROM users u
JOIN orders o ON u.id = o.user_id
LEFT JOIN products p ON o.product_id = p.id
INNER JOIN categories c ON p.category_id = c.id`;

const JOIN_COLORS: Record<string, string> = {
  'INNER JOIN': '#3b82f6', // blue
  'LEFT JOIN': '#10b981',  // green
  'RIGHT JOIN': '#f59e0b', // orange
  'JOIN': '#3b82f6',
  'LEFT OUTER JOIN': '#10b981',
  'RIGHT OUTER JOIN': '#f59e0b',
  'FULL JOIN': '#ef4444',  // red
};

export default function SQLVisualizer() {
  const [sql, setSql] = useState(initialSql);
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [direction, setDirection] = useState<'LR' | 'TB'>('LR');
  const [searchQuery, setSearchQuery] = useState('');

  const onConnect = useCallback(
    (params: Connection) => setEdges((eds) => addEdge(params, eds)),
    [setEdges]
  );

  const visualize = async (dir: 'LR' | 'TB' = direction) => {
    if (!sql.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const response = await axios.post<ParseResponse>('http://localhost:3001/parse', { sql });
      const { tables, joins } = response.data;

      // Create Nodes
      const newNodes: Node[] = tables.map((t) => ({
        id: t.alias,
        data: { label: (
          <div className="flex flex-col items-center">
            <div className="bg-slate-800 p-2 rounded-t-lg w-full border-b border-slate-700 flex items-center justify-center gap-2">
              <TableIcon size={14} className="text-blue-400" />
              <span className="font-bold text-slate-200">{t.alias}</span>
            </div>
            <div className="p-2 text-[10px] text-slate-400">
              Table: {t.name}
            </div>
          </div>
        )},
        position: { x: 0, y: 0 },
        className: 'border-2 border-slate-700 rounded-lg bg-slate-900 shadow-xl min-w-[150px]',
      }));

      // Create Edges
      const newEdges: Edge[] = [];
      joins.forEach((join, index) => {
        const condition = join.condition;
        const aliasesInCondition = tables.map(t => t.alias).filter(a => 
          condition.includes(a + '.') || 
          condition.includes(' ' + a + ' ') || 
          condition.startsWith(a + '.') ||
          condition.includes('=' + a + '.')
        );
        
        const target = join.source;
        const source = aliasesInCondition.find(a => a !== target) || tables[0].alias;

        newEdges.push({
          id: `e-${source}-${target}-${index}`,
          source,
          target,
          label: join.condition,
          type: 'smoothstep',
          animated: true,
          style: { stroke: JOIN_COLORS[join.type] || '#94a3b8' },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: JOIN_COLORS[join.type] || '#94a3b8',
          },
          labelStyle: { fill: '#cbd5e1', fontSize: 10, fontWeight: 500 },
          labelBgStyle: { fill: '#1e293b', fillOpacity: 0.8 },
          labelBgPadding: [4, 2],
          labelBgBorderRadius: 4,
        });
      });

      const layouted = getLayoutedElements(newNodes, newEdges, dir);
      setNodes(layouted.nodes);
      setEdges(layouted.edges);
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'An error occurred while parsing SQL');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    visualize();
  }, []);

  const formatSql = () => {
    try {
      setSql(format(sql, { language: 'postgresql' }));
    } catch (err) {
      setError('Failed to format SQL');
    }
  };

  const exportImage = () => {
    const element = document.querySelector('.react-flow__viewport') as HTMLElement;
    if (element) {
      toPng(element, { backgroundColor: '#0f172a' })
        .then((dataUrl) => {
          const link = document.createElement('a');
          link.download = 'sql-graph.png';
          link.href = dataUrl;
          link.click();
        });
    }
  };

  const toggleLayout = () => {
    const newDir = direction === 'LR' ? 'TB' : 'LR';
    setDirection(newDir);
    visualize(newDir);
  };

  const filteredNodes = nodes.map(node => ({
    ...node,
    style: {
      ...node.style,
      opacity: searchQuery === '' || node.id.toLowerCase().includes(searchQuery.toLowerCase()) ? 1 : 0.2,
    }
  }));

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-950 text-slate-200">
      {/* Left Pane - SQL Editor */}
      <div className="w-1/3 flex flex-col border-r border-slate-800 bg-slate-900/50">
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Database className="text-blue-500" size={20} />
            <h1 className="font-bold text-lg tracking-tight">SQL Graph <span className="text-blue-500">Pro</span></h1>
          </div>
          <div className="flex gap-1">
             <button onClick={formatSql} className="p-2 hover:bg-slate-800 rounded-md transition-colors text-slate-400" title="Beautify SQL">
              <Wand2 size={16} />
            </button>
             <button onClick={() => navigator.clipboard.writeText(sql)} className="p-2 hover:bg-slate-800 rounded-md transition-colors text-slate-400" title="Copy SQL">
              <Copy size={16} />
            </button>
            <button onClick={() => setSql('')} className="p-2 hover:bg-slate-800 rounded-md transition-colors text-slate-400" title="Clear">
              <RefreshCw size={16} />
            </button>
          </div>
        </div>

        <div className="flex-1 p-4 flex flex-col gap-4 overflow-y-auto">
          <div className="flex-1 relative min-h-[300px]">
            <textarea
              className="w-full h-full bg-slate-950 border border-slate-800 rounded-lg p-4 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50 transition-all resize-none text-blue-100/90"
              placeholder="Paste your query here..."
              value={sql}
              onChange={(e) => setSql(e.target.value)}
            />
          </div>

          {error && (
            <div className="p-3 bg-red-900/20 border border-red-900/50 rounded-lg flex items-start gap-3 text-red-400 text-sm">
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <p>{error}</p>
            </div>
          )}

          <button
            onClick={() => visualize()}
            disabled={loading}
            className="w-full py-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg font-semibold flex items-center justify-center gap-2 transition-all shadow-lg shadow-blue-900/20"
          >
            {loading ? <RefreshCw className="animate-spin" size={18} /> : <Play size={18} fill="currentColor" />}
            Visualize Query
          </button>
          
          <div className="grid grid-cols-2 gap-2">
            <button 
              onClick={() => {
                setSql(`SELECT * FROM orders o\nJOIN order_items oi ON o.id = oi.order_id\nJOIN products p ON oi.product_id = p.id\nJOIN categories c ON p.category_id = c.id`);
                visualize();
              }}
              className="py-2 text-[10px] bg-slate-800 hover:bg-slate-700 rounded border border-slate-700 transition-colors uppercase tracking-wider font-bold"
            >
              Ecommerce Chain
            </button>
            <button 
              onClick={() => {
                setSql(`SELECT * FROM employees e\nJOIN departments d ON e.dept_id = d.id\nLEFT JOIN locations l ON d.loc_id = l.id\nLEFT JOIN regions r ON l.region_id = r.id`);
                visualize();
              }}
              className="py-2 text-[10px] bg-slate-800 hover:bg-slate-700 rounded border border-slate-700 transition-colors uppercase tracking-wider font-bold"
            >
              HR Hierarchy
            </button>
          </div>
        </div>
      </div>

      {/* Right Pane - Graph */}
      <div className="flex-1 relative">
        <div className="absolute top-4 left-4 z-10 flex gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={14} />
            <input 
              type="text" 
              placeholder="Filter tables..." 
              className="bg-slate-900/80 border border-slate-800 rounded-full pl-9 pr-4 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/50 w-48 backdrop-blur-sm"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <button onClick={toggleLayout} className="p-2 bg-slate-900/80 hover:bg-slate-800 border border-slate-800 rounded-full text-slate-400 transition-all backdrop-blur-sm" title="Toggle Layout">
            {direction === 'LR' ? <AlignLeft size={16} /> : <AlignCenter size={16} />}
          </button>
          <button onClick={exportImage} className="p-2 bg-slate-900/80 hover:bg-slate-800 border border-slate-800 rounded-full text-slate-400 transition-all backdrop-blur-sm" title="Export PNG">
            <Download size={16} />
          </button>
        </div>

        <ReactFlow
          nodes={filteredNodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          fitView
          colorMode="dark"
        >
          <Background color="#1e293b" gap={20} />
          <Controls className="bg-slate-900 border-slate-800 fill-slate-400" />
          <Panel position="bottom-right" className="bg-slate-900/80 p-3 rounded-lg border border-slate-800 flex flex-col gap-2 backdrop-blur-md">
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Legend</div>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <div className="w-4 h-1 bg-blue-500 rounded-full"></div>
                <span className="text-[10px] text-slate-300">Inner Join</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-4 h-1 bg-emerald-500 rounded-full"></div>
                <span className="text-[10px] text-slate-300">Left Join</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-4 h-1 bg-amber-500 rounded-full"></div>
                <span className="text-[10px] text-slate-300">Right Join</span>
              </div>
            </div>
          </Panel>
        </ReactFlow>
      </div>
    </div>
  );
}
