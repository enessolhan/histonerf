import React, { useState, useEffect } from 'react';
import { Download, Loader2, Hourglass, Cuboid, Clock, Layers, Eye, Monitor, Layers3, Sparkles, BrainCircuit } from 'lucide-react';
import { Viewer3D } from './Viewer3D';
import { VTKViewer } from './VTKViewer';
import { BabylonViewer } from './BabylonViewer';

interface ReconstructionJob {
  id: string;
  name: string;
  date: string;
  status: 'complete' | 'processing' | 'failed';
  progress?: number;
  sliceCount?: number;
  hasOutput?: boolean;
}

export const Gallery = () => {
  const [jobs, setJobs] = useState<ReconstructionJob[]>([]);
  const [viewerJobId, setViewerJobId] = useState<string | null>(null);
  const [vtkJobId, setVtkJobId] = useState<string | null>(null);
  const [babylonJobId, setBabylonJobId] = useState<string | null>(null);
  const [aiJobId, setAiJobId] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<Record<string, { text: string; stats: any }>>({});

  const closeAllViewers = () => {
    setViewerJobId(null);
    setVtkJobId(null);
    setBabylonJobId(null);
  };

  const handleAiExplain = async (jobId: string) => {
    if (aiJobId === jobId) { setAiJobId(null); return; }
    setAiJobId(jobId);
    if (aiResult[jobId]) return; // already fetched
    setAiLoading(true);
    try {
      const res = await fetch(`/api/job/${jobId}/ai-explain`, { method: 'POST' });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setAiResult(prev => ({ ...prev, [jobId]: { text: data.explanation, stats: data.stats } }));
    } catch (err: any) {
      setAiResult(prev => ({ ...prev, [jobId]: { text: `Hata: ${err.message}`, stats: null } }));
    } finally {
      setAiLoading(false);
    }
  };

  useEffect(() => {
    const checkJobs = async () => {
      try {
        const res = await fetch('/api/jobs');
        if (res.ok) {
          const data = await res.json();
          setJobs(data.jobs || []);
        }
      } catch {
        // API not available
      }
    };
    checkJobs();
    const interval = setInterval(checkJobs, 5000);
    return () => clearInterval(interval);
  }, []);

  const formatDate = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch {
      return dateStr;
    }
  };

  const handleDownload = (jobId: string) => {
    window.open(`/api/job/${jobId}/download`, '_blank');
  };

  const handlePyVista = async (jobId: string) => {
    try {
      await fetch(`/api/job/${jobId}/visualize`, { method: 'POST' });
    } catch {
      // silently fail
    }
  };

  return (
    <section className="flex-1 flex flex-col gap-6">
      <div className="flex items-center justify-between mt-2 lg:mt-0">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Recent Reconstructions</h2>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
            {jobs.length > 0
              ? `${jobs.length} reconstruction${jobs.length > 1 ? 's' : ''} found.`
              : 'Your completed 3D models will appear here.'}
          </p>
        </div>
      </div>

      {jobs.length === 0 ? (
        <div className="flex-1 flex items-center justify-center min-h-[300px]">
          <div className="text-center">
            <div className="w-20 h-20 mx-auto mb-4 rounded-2xl bg-slate-100 dark:bg-slate-800/60 flex items-center justify-center">
              <Cuboid className="w-10 h-10 text-slate-300 dark:text-slate-600" />
            </div>
            <h3 className="text-lg font-bold text-slate-400 dark:text-slate-500 mb-1">No reconstructions yet</h3>
            <p className="text-sm text-slate-400 dark:text-slate-600 max-w-xs mx-auto">
              Upload a dataset and start your first reconstruction to see results here.
            </p>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {jobs.map((job) => (
            <div key={job.id} className="bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-xl shadow-sm overflow-hidden hover:border-primary/40 transition-all hover:shadow-md">
              {/* Main row */}
              <div className="p-4 flex items-center gap-4">
                {/* Icon */}
                <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${job.status === 'complete'
                  ? 'bg-emerald-50 dark:bg-emerald-900/20'
                  : job.status === 'processing'
                    ? 'bg-amber-50 dark:bg-amber-900/20'
                    : 'bg-red-50 dark:bg-red-900/20'
                  }`}>
                  {job.status === 'complete' ? (
                    <Cuboid className="w-5 h-5 text-emerald-500 dark:text-emerald-400" />
                  ) : job.status === 'processing' ? (
                    <Loader2 className="w-5 h-5 text-amber-500 dark:text-amber-400 animate-spin" />
                  ) : (
                    <Cuboid className="w-5 h-5 text-red-400" />
                  )}
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <h4 className="font-bold text-sm truncate">{job.name}</h4>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${job.status === 'complete'
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
                      : job.status === 'processing'
                        ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
                        : 'bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400'
                      }`}>
                      {job.status === 'complete' ? 'Ready' : job.status === 'processing' ? `${job.progress || 0}%` : 'Failed'}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] text-slate-400 dark:text-slate-500">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {formatDate(job.date)}
                    </span>
                    {job.sliceCount && (
                      <span className="flex items-center gap-1">
                        <Layers className="w-3 h-3" /> {job.sliceCount} slices
                      </span>
                    )}
                  </div>

                  {job.status === 'processing' && (
                    <div className="mt-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full h-1.5">
                      <div className="bg-amber-400 h-1.5 rounded-full transition-all duration-700" style={{ width: `${job.progress || 0}%` }} />
                    </div>
                  )}
                </div>
              </div>

              {/* Action buttons row */}
              {job.status === 'complete' && (
                <div className="px-4 pb-3 flex flex-wrap gap-2">
                  <button
                    onClick={() => {
                      closeAllViewers();
                      setViewerJobId(viewerJobId === job.id ? null : job.id);
                    }}
                    className="px-3 py-1.5 bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/30 font-semibold rounded-lg text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Cuboid className="w-3.5 h-3.5" />
                    {viewerJobId === job.id ? 'Hide 3D' : '3D Viewer'}
                  </button>
                  <button
                    onClick={() => {
                      closeAllViewers();
                      setVtkJobId(vtkJobId === job.id ? null : job.id);
                    }}
                    className="px-3 py-1.5 bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/30 font-semibold rounded-lg text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Layers3 className="w-3.5 h-3.5" />
                    {vtkJobId === job.id ? 'Hide VTK' : 'VTK Viewer'}
                  </button>
                  <button
                    onClick={() => handlePyVista(job.id)}
                    className="px-3 py-1.5 bg-sky-50 dark:bg-sky-900/20 text-sky-600 dark:text-sky-400 border border-sky-200 dark:border-sky-800 hover:bg-sky-100 dark:hover:bg-sky-900/30 font-semibold rounded-lg text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Monitor className="w-3.5 h-3.5" />
                    PyVista
                  </button>
                  <button
                    onClick={() => {
                      closeAllViewers();
                      setBabylonJobId(babylonJobId === job.id ? null : job.id);
                    }}
                    className="px-3 py-1.5 bg-purple-50 dark:bg-purple-900/20 text-purple-600 dark:text-purple-400 border border-purple-200 dark:border-purple-800 hover:bg-purple-100 dark:hover:bg-purple-900/30 font-semibold rounded-lg text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {babylonJobId === job.id ? 'Hide Babylon' : 'Babylon PBR'}
                  </button>
                  <button
                    onClick={() => handleDownload(job.id)}
                    className="px-3 py-1.5 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/30 font-semibold rounded-lg text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download
                  </button>
                  <button
                    onClick={() => handleDownload(job.id)}
                    className="px-3 py-1.5 bg-violet-50 dark:bg-violet-900/20 text-violet-600 dark:text-violet-400 border border-violet-200 dark:border-violet-800 hover:bg-violet-100 dark:hover:bg-violet-900/30 font-semibold rounded-lg text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Export
                  </button>
                  <button
                    onClick={() => handleAiExplain(job.id)}
                    className="px-3 py-1.5 bg-gradient-to-r from-teal-50 to-cyan-50 dark:from-teal-900/20 dark:to-cyan-900/20 text-teal-600 dark:text-teal-400 border border-teal-200 dark:border-teal-800 hover:from-teal-100 hover:to-cyan-100 dark:hover:from-teal-900/30 dark:hover:to-cyan-900/30 font-semibold rounded-lg text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <BrainCircuit className="w-3.5 h-3.5" />
                    {aiJobId === job.id ? 'Hide AI' : 'AI Analysis'}
                  </button>
                </div>
              )}

              {job.status === 'processing' && (
                <div className="px-4 pb-3">
                  <span className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 text-slate-400 font-medium rounded-lg text-xs inline-flex items-center gap-1.5">
                    <Hourglass className="w-3.5 h-3.5" />
                    Processing...
                  </span>
                </div>
              )}

              {/* Inline Three.js viewer */}
              {viewerJobId === job.id && (
                <div className="px-4 pb-4">
                  <Viewer3D
                    objUrl={`/api/job/${job.id}/view`}
                    onClose={() => setViewerJobId(null)}
                  />
                </div>
              )}

              {/* Inline VTK.js viewer */}
              {vtkJobId === job.id && (
                <div className="px-4 pb-4">
                  <VTKViewer
                    objUrl={`/api/job/${job.id}/view`}
                    onClose={() => setVtkJobId(null)}
                  />
                </div>
              )}

              {/* Inline Babylon.js viewer */}
              {babylonJobId === job.id && (
                <div className="px-4 pb-4">
                  <BabylonViewer
                    objUrl={`/api/job/${job.id}/view`}
                    onClose={() => setBabylonJobId(null)}
                  />
                </div>
              )}

              {/* AI Explanation panel */}
              {aiJobId === job.id && (
                <div className="px-4 pb-4">
                  <div className="bg-gradient-to-br from-teal-50/50 to-cyan-50/50 dark:from-teal-900/10 dark:to-cyan-900/10 border border-teal-200 dark:border-teal-800/50 rounded-xl p-5">
                    <div className="flex items-center gap-2 mb-3">
                      <BrainCircuit className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                      <h4 className="text-sm font-bold text-teal-700 dark:text-teal-300">AI Analysis</h4>
                    </div>
                    {aiLoading && !aiResult[job.id] ? (
                      <div className="flex items-center gap-3 py-4">
                        <Loader2 className="w-5 h-5 text-teal-500 animate-spin" />
                        <span className="text-sm text-teal-600 dark:text-teal-400">AI analiz yapıyor...</span>
                      </div>
                    ) : aiResult[job.id] ? (
                      <div>
                        {aiResult[job.id].stats && (
                          <div className="flex flex-wrap gap-3 mb-3">
                            <span className="px-2 py-1 rounded bg-teal-100 dark:bg-teal-900/30 text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                              {aiResult[job.id].stats.vertexCount.toLocaleString()} vertices
                            </span>
                            <span className="px-2 py-1 rounded bg-cyan-100 dark:bg-cyan-900/30 text-[11px] font-semibold text-cyan-700 dark:text-cyan-300">
                              {aiResult[job.id].stats.faceCount.toLocaleString()} faces
                            </span>
                            <span className="px-2 py-1 rounded bg-sky-100 dark:bg-sky-900/30 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                              Depth: {aiResult[job.id].stats.depth.toFixed(2)}
                            </span>
                          </div>
                        )}
                        <div className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                          {aiResult[job.id].text}
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
