import React, { useRef, useState, useCallback, useEffect } from 'react';
import {
  FolderOpen, Play, StopCircle, Eye, Download,
  FileText, BookmarkPlus, Loader2, CheckCircle2, RotateCw,
  AlertCircle, Cuboid
} from 'lucide-react';
import { Viewer3D } from './Viewer3D';

export const Wizard = () => {
  // Dataset paths
  const [datasetPath, setDatasetPath] = useState('');
  const [projectName, setProjectName] = useState('');

  // File input refs for browse buttons
  const datasetInputRef = useRef<HTMLInputElement>(null);

  // Reconstruction state
  const [isReconstructing, setIsReconstructing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [isComplete, setIsComplete] = useState(false);
  const [isFailed, setIsFailed] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [jobId, setJobId] = useState<string | null>(null);

  // 3D Viewer state
  const [show3DViewer, setShow3DViewer] = useState(false);

  // Selected files for upload
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);

  // --- Browse handlers ---
  const handleBrowseDataset = () => {
    datasetInputRef.current?.click();
  };

  const handleDatasetSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const files: File[] = Array.from(e.target.files);
      // Use the first file's name as the dataset path indicator
      const firstFile = files[0];
      setDatasetPath(firstFile.name.includes('/') ? firstFile.name.split('/').slice(0, -1).join('/') : firstFile.name);
      setSelectedFiles(files.filter((f: File) => {
        const ext = '.' + f.name.split('.').pop()?.toLowerCase();
        return ['.tiff', '.tif', '.png'].includes(ext);
      }));
      e.target.value = '';
    }
  };



  // --- Reconstruction API ---
  const pollJob = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/job/${id}`);
      const data = await res.json();

      if (data.status === 'complete') {
        setProgress(100);
        setIsReconstructing(false);
        setIsComplete(true);
        setStatusMessage('Reconstruction complete!');
      } else if (data.status === 'failed') {
        setIsReconstructing(false);
        setIsFailed(true);
        setStatusMessage(data.error || 'Reconstruction failed');
      } else {
        const statusProgress: Record<string, number> = {
          starting: 5, loading: 20, loaded: 40,
          processing: 60, processed: 75,
          exporting: 85, exported: 95,
        };
        setProgress(statusProgress[data.status] || progress);
        setStatusMessage(data.logs?.length > 0 ? (() => {
          try {
            const last = JSON.parse(data.logs[data.logs.length - 1]);
            return last.message || data.status;
          } catch { return data.status; }
        })() : data.status);
        setTimeout(() => pollJob(id), 1000);
      }
    } catch {
      setTimeout(() => pollJob(id), 2000);
    }
  }, [progress]);

  const handleStartReconstruction = async () => {
    if (isReconstructing || selectedFiles.length === 0) return;
    setProgress(0);
    setIsComplete(false);
    setIsFailed(false);
    setStatusMessage('Uploading files...');
    setIsReconstructing(true);

    try {
      const formData = new FormData();
      selectedFiles.forEach(file => formData.append('slices', file));
      formData.append('downsample', '4');
      formData.append('zScale', '5.0');
      formData.append('projectName', projectName || 'Untitled Reconstruction');

      const res = await fetch('/api/reconstruct', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();

      if (data.jobId) {
        setJobId(data.jobId);
        setProgress(10);
        setStatusMessage('Processing...');
        pollJob(data.jobId);
      } else {
        setIsReconstructing(false);
        setIsFailed(true);
        setStatusMessage(data.error || 'Failed to start');
      }
    } catch {
      setIsReconstructing(false);
      setIsFailed(true);
      setStatusMessage('Cannot connect to server. Is the API server running?');
    }
  };

  const handleStopProcess = () => {
    setIsReconstructing(false);
    setProgress(0);
    setStatusMessage('Process stopped');
    setTimeout(() => setStatusMessage(''), 2000);
  };

  const handleReset = () => {
    setIsComplete(false);
    setIsFailed(false);
    setProgress(0);
    setStatusMessage('');
    setJobId(null);
  };

  // --- Visualization ---
  const handleOpen3DViewer = () => {
    if (!jobId) {
      setStatusMessage('Run reconstruction first to view 3D mesh');
      setTimeout(() => setStatusMessage(''), 3000);
      return;
    }
    setShow3DViewer(true);
  };

  const handleExportResults = () => {
    if (jobId) {
      window.open(`/api/job/${jobId}/download`, '_blank');
    } else {
      setStatusMessage('No results to export. Run reconstruction first.');
      setTimeout(() => setStatusMessage(''), 3000);
    }
  };

  // --- Reporting ---
  const handleGenerateReport = () => {
    const report = {
      project: 'HistoNeRF Reconstruction',
      date: new Date().toISOString(),
      datasetPath,
      status: isComplete ? 'Completed' : isFailed ? 'Failed' : 'Pending',
      sliceCount: selectedFiles.length,
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `histonerf_report_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveAnnotations = () => {
    const annotations = {
      project: 'HistoNeRF',
      savedAt: new Date().toISOString(),
      datasetPath,
      notes: '',
      slices: selectedFiles.map((f, i) => ({ index: i + 1, filename: f.name, size: f.size })),
    };
    const blob = new Blob([JSON.stringify(annotations, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `histonerf_annotations_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Section style helper
  const sectionClass = "bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-xl p-5 shadow-sm";
  const stepBadge = (n: number) => (
    <span className="flex items-center justify-center size-6 rounded-full bg-primary/20 text-primary text-xs font-bold shrink-0">{n}</span>
  );
  const btnSecondary = "px-4 py-2.5 bg-slate-100 dark:bg-[#151e28] border border-border-light dark:border-border-dark hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-semibold rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-2";

  return (
    <section className="w-full lg:w-[450px] shrink-0 flex flex-col gap-5">
      <div>
        <h1 className="text-3xl font-bold tracking-tight mb-1">Reconstruction Wizard</h1>
        <p className="text-slate-500 dark:text-slate-400 text-sm">Configure and run NeRF 3D reconstruction from 2D histology slices.</p>
      </div>

      {/* Step 1: Dataset Upload */}
      <div className={sectionClass}>
        <div className="flex items-center gap-2 mb-4">
          {stepBadge(1)}
          <h3 className="text-lg font-bold">Dataset Upload</h3>
        </div>

        <input
          ref={datasetInputRef}
          type="file"
          accept=".tiff,.tif,.png,image/tiff,image/png"
          multiple
          className="hidden"
          onChange={handleDatasetSelect}
        />

        <div className="flex flex-col gap-4">
          {/* Project Name */}
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Project Name:</label>
            <input
              className="w-full rounded-lg bg-slate-50 dark:bg-[#151e28] border border-border-light dark:border-border-dark text-slate-900 dark:text-slate-100 focus:border-primary focus:ring-1 focus:ring-primary px-3 py-2.5 text-sm outline-none transition-all"
              type="text"
              placeholder="e.g. Kidney Glomerulus #402"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
            />
          </div>

          {/* Dataset Path */}
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Dataset Path:</label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <FolderOpen className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
                <input
                  className="w-full rounded-lg bg-slate-50 dark:bg-[#151e28] border border-border-light dark:border-border-dark text-slate-900 dark:text-slate-100 focus:border-primary focus:ring-1 focus:ring-primary pl-9 py-2.5 text-sm outline-none transition-all"
                  type="text"
                  placeholder="/path/to/dataset"
                  value={datasetPath}
                  onChange={(e) => setDatasetPath(e.target.value)}
                />
              </div>
              <button
                type="button"
                onClick={handleBrowseDataset}
                className={btnSecondary}
              >
                Browse Dataset
              </button>
            </div>
            {selectedFiles.length > 0 && (
              <div className="mt-1 flex flex-col gap-1.5">
                <p className="text-xs text-green-600 dark:text-green-400 flex items-center gap-1 font-semibold">
                  <CheckCircle2 className="w-3 h-3" />
                  {selectedFiles.length} slice{selectedFiles.length > 1 ? 's' : ''} loaded
                </p>
                <div className="flex flex-col gap-1 max-h-32 overflow-y-auto">
                  {selectedFiles.map((file, index) => (
                    <div
                      key={`${file.name}-${index}`}
                      className="flex items-center gap-2 px-2.5 py-1.5 bg-slate-50 dark:bg-[#151e28] border border-border-light dark:border-border-dark rounded-lg text-xs"
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-primary shrink-0" />
                      <span className="truncate flex-1 text-slate-700 dark:text-slate-300">{file.name}</span>
                      <span className="text-slate-400 shrink-0">
                        {file.size < 1024 * 1024
                          ? (file.size / 1024).toFixed(0) + ' KB'
                          : (file.size / (1024 * 1024)).toFixed(1) + ' MB'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Step 2: NeRF Reconstruction */}
      <div className={sectionClass}>
        <div className="flex items-center gap-2 mb-4">
          {stepBadge(2)}
          <h3 className="text-lg font-bold">NeRF Reconstruction</h3>
        </div>

        {/* Progress bar */}
        <div className="mb-4">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {statusMessage || (isComplete ? 'Complete' : isReconstructing ? 'Processing...' : 'Ready')}
            </span>
            <span className="text-xs font-bold text-primary">{Math.min(Math.round(progress), 100)}%</span>
          </div>
          <div className="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-3 overflow-hidden">
            <div
              className={`h-3 rounded-full transition-all duration-500 ${isComplete ? 'bg-green-500' : isFailed ? 'bg-red-500' : 'bg-primary'
                }`}
              style={{ width: `${Math.min(progress, 100)}%` }}
            />
          </div>
        </div>

        {/* Error State */}
        {isFailed && (
          <div className="mb-3 px-3 py-2 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-red-500 mt-0.5 shrink-0" />
            <p className="text-xs text-red-600 dark:text-red-400">{statusMessage}</p>
          </div>
        )}

        {/* Buttons */}
        <div className="flex gap-3">
          <button
            onClick={isComplete ? handleReset : handleStartReconstruction}
            disabled={isReconstructing || (!isComplete && selectedFiles.length === 0)}
            className={`flex-1 py-2.5 font-semibold rounded-lg text-sm transition-all flex items-center justify-center gap-2 cursor-pointer ${isComplete
              ? 'bg-green-500 hover:bg-green-600 text-white'
              : isReconstructing
                ? 'bg-primary/60 text-white/80 cursor-not-allowed'
                : selectedFiles.length === 0
                  ? 'bg-slate-200 dark:bg-slate-700 text-slate-400 cursor-not-allowed'
                  : 'bg-primary hover:bg-blue-600 text-white shadow-sm shadow-primary/30'
              }`}
          >
            {isComplete ? (
              <><RotateCw className="w-4 h-4" /> Start Reconstruction</>
            ) : isReconstructing ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Reconstructing...</>
            ) : (
              <><Play className="w-4 h-4" /> Start Reconstruction</>
            )}
          </button>
          <button
            onClick={handleStopProcess}
            disabled={!isReconstructing}
            className={`px-5 py-2.5 font-semibold rounded-lg text-sm transition-all flex items-center justify-center gap-2 cursor-pointer ${isReconstructing
              ? 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 hover:bg-red-200 dark:hover:bg-red-900/50 border border-red-200 dark:border-red-800'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed border border-border-light dark:border-border-dark'
              }`}
          >
            <StopCircle className="w-4 h-4" />
            Stop Process
          </button>
        </div>
      </div>

      {/* Step 3: Visualization */}
      <div className={sectionClass}>
        <div className="flex items-center gap-2 mb-4">
          {stepBadge(3)}
          <h3 className="text-lg font-bold">Visualization</h3>
        </div>
        <div className="flex flex-col gap-3">
          <button
            onClick={handleOpen3DViewer}
            disabled={!isComplete}
            className={`w-full py-3 font-semibold rounded-lg text-sm transition-all flex items-center justify-center gap-2 cursor-pointer ${!isComplete
              ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed border border-border-light dark:border-border-dark'
              : 'bg-indigo-50 dark:bg-indigo-900/20 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/30'
              }`}
          >
            <Cuboid className="w-5 h-5" />
            {show3DViewer ? 'Hide 3D Viewer' : 'Open 3D Viewer'}
          </button>

          {/* Inline 3D Viewer */}
          {show3DViewer && jobId && (
            <Viewer3D
              objUrl={`/api/job/${jobId}/view`}
              onClose={() => setShow3DViewer(false)}
            />
          )}

          {/* Open PyVista Desktop Viewer */}
          <button
            onClick={async () => {
              if (jobId) {
                setStatusMessage('PyVista 3D viewer açılıyor...');
                try {
                  await fetch(`/api/job/${jobId}/visualize`, { method: 'POST' });
                  setTimeout(() => setStatusMessage(''), 3000);
                } catch {
                  setStatusMessage('Sunucuya bağlanılamadı');
                  setTimeout(() => setStatusMessage(''), 3000);
                }
              }
            }}
            disabled={!isComplete}
            className={`w-full py-3 font-semibold rounded-lg text-sm transition-all flex items-center justify-center gap-2 cursor-pointer ${!isComplete
              ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed border border-border-light dark:border-border-dark'
              : 'bg-sky-50 dark:bg-sky-900/20 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 hover:bg-sky-100 dark:hover:bg-sky-900/30'
              }`}
          >
            <Eye className="w-5 h-5" />
            Open PyVista Viewer
          </button>

          <button
            onClick={handleExportResults}
            disabled={!isComplete}
            className={`w-full py-3 font-semibold rounded-lg text-sm transition-all flex items-center justify-center gap-2 cursor-pointer ${!isComplete
              ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed border border-border-light dark:border-border-dark'
              : 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/30'
              }`}
          >
            <Download className="w-5 h-5" />
            Export Results
          </button>
        </div>
      </div>

      {/* Step 4: Analysis & Reporting */}
      <div className={sectionClass}>
        <div className="flex items-center gap-2 mb-4">
          {stepBadge(4)}
          <h3 className="text-lg font-bold">Analysis & Reporting</h3>
        </div>
        <div className="flex flex-col gap-3">
          <button
            onClick={handleGenerateReport}
            className="w-full py-3 bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/30 font-semibold rounded-lg text-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <FileText className="w-5 h-5" />
            Generate Report
          </button>
          <button
            onClick={handleSaveAnnotations}
            disabled={selectedFiles.length === 0}
            className={`w-full py-3 font-semibold rounded-lg text-sm transition-all flex items-center justify-center gap-2 cursor-pointer ${selectedFiles.length === 0
              ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed border border-border-light dark:border-border-dark'
              : 'bg-violet-50 dark:bg-violet-900/20 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800 hover:bg-violet-100 dark:hover:bg-violet-900/30'
              }`}
          >
            <BookmarkPlus className="w-5 h-5" />
            Save Annotations
          </button>
        </div>
      </div>
    </section>
  );
};
