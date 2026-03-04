import React, { useRef, useEffect, useState } from 'react';
import { X, RotateCw, ZoomIn, ZoomOut, Grid3x3 } from 'lucide-react';

// vtk.js low-level modules
import '@kitware/vtk.js/Rendering/Profiles/Geometry';
import vtkRenderer from '@kitware/vtk.js/Rendering/Core/Renderer';
import vtkRenderWindow from '@kitware/vtk.js/Rendering/Core/RenderWindow';
import vtkOpenGLRenderWindow from '@kitware/vtk.js/Rendering/OpenGL/RenderWindow';
import vtkRenderWindowInteractor from '@kitware/vtk.js/Rendering/Core/RenderWindowInteractor';
import vtkInteractorStyleTrackballCamera from '@kitware/vtk.js/Interaction/Style/InteractorStyleTrackballCamera';
import vtkActor from '@kitware/vtk.js/Rendering/Core/Actor';
import vtkMapper from '@kitware/vtk.js/Rendering/Core/Mapper';
import vtkPolyData from '@kitware/vtk.js/Common/DataModel/PolyData';
import vtkDataArray from '@kitware/vtk.js/Common/Core/DataArray';
import vtkColorTransferFunction from '@kitware/vtk.js/Rendering/Core/ColorTransferFunction';

interface VTKViewerProps {
    objUrl: string;
    onClose: () => void;
}

/**
 * Parse OBJ → flat arrays + compute per-vertex Z scalars for color mapping
 */
function parseOBJToPolyData(text: string) {
    const verts: number[][] = [];
    const polys: number[] = [];

    for (const line of text.split('\n')) {
        const trimmed = line.trim();
        if (trimmed.length === 0 || trimmed[0] === '#') continue;
        const parts = trimmed.split(/\s+/);

        if (parts[0] === 'v' && parts.length >= 4) {
            verts.push([parseFloat(parts[1]), parseFloat(parts[2]), parseFloat(parts[3])]);
        } else if (parts[0] === 'f') {
            const indices = parts.slice(1).map(token => {
                const idx = parseInt(token.split('/')[0]);
                return idx > 0 ? idx - 1 : verts.length + idx;
            });
            for (let i = 1; i < indices.length - 1; i++) {
                polys.push(3, indices[0], indices[i], indices[i + 1]);
            }
        }
    }

    // Flatten positions
    const positions = new Float32Array(verts.length * 3);
    let zMin = Infinity, zMax = -Infinity;
    for (let i = 0; i < verts.length; i++) {
        positions[i * 3 + 0] = verts[i][0];
        positions[i * 3 + 1] = verts[i][1];
        positions[i * 3 + 2] = verts[i][2];
        if (verts[i][2] < zMin) zMin = verts[i][2];
        if (verts[i][2] > zMax) zMax = verts[i][2];
    }

    // Per-vertex scalar based on Z height (normalized 0..1)
    const scalars = new Float32Array(verts.length);
    const range = zMax - zMin || 1;
    for (let i = 0; i < verts.length; i++) {
        scalars[i] = (verts[i][2] - zMin) / range;
    }

    return {
        points: positions,
        polys: new Uint32Array(polys),
        scalars,
        scalarRange: [0, 1] as [number, number],
        numVerts: verts.length,
        numTris: polys.length / 4,
    };
}

export const VTKViewer: React.FC<VTKViewerProps> = ({ objUrl, onClose }) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const contextRef = useRef<any>(null);

    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState('');
    const [info, setInfo] = useState({ vertices: 0, faces: 0 });
    const [showEdges, setShowEdges] = useState(false);

    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;

        let mounted = true;

        // 1. Render window
        const renderWindow = vtkRenderWindow.newInstance();

        // 2. Renderer
        const renderer = vtkRenderer.newInstance({
            background: [0.07, 0.09, 0.15],
        });
        renderWindow.addRenderer(renderer);

        // 3. OpenGL backend
        const openGLRenderWindow = vtkOpenGLRenderWindow.newInstance();
        openGLRenderWindow.setContainer(container);
        const { width, height } = container.getBoundingClientRect();
        openGLRenderWindow.setSize(Math.floor(width), Math.floor(height));
        renderWindow.addView(openGLRenderWindow);

        // Force the vtk canvas to stay inside container
        const canvas = container.querySelector('canvas');
        if (canvas) {
            canvas.style.position = 'absolute';
            canvas.style.top = '0';
            canvas.style.left = '0';
            canvas.style.width = '100%';
            canvas.style.height = '100%';
        }

        // 4. Interactor
        const interactor = vtkRenderWindowInteractor.newInstance();
        interactor.setView(openGLRenderWindow);
        interactor.initialize();
        interactor.bindEvents(container);

        // 5. Trackball camera
        interactor.setInteractorStyle(vtkInteractorStyleTrackballCamera.newInstance());

        contextRef.current = { renderWindow, renderer, openGLRenderWindow, interactor, actor: null as any };

        // --- Load OBJ ---
        fetch(objUrl)
            .then((res) => {
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                return res.text();
            })
            .then((text) => {
                if (!mounted) return;
                if (!text || text.length < 10) throw new Error('Empty OBJ file');

                const { points, polys, scalars, scalarRange, numVerts, numTris } = parseOBJToPolyData(text);
                if (numVerts === 0) throw new Error('No vertices in OBJ');

                setInfo({ vertices: numVerts, faces: numTris });

                // Build vtkPolyData with scalars
                const polyData = vtkPolyData.newInstance();
                polyData.getPoints().setData(points, 3);
                polyData.getPolys().setData(polys);

                // Attach Z-height scalars
                const scalarArray = vtkDataArray.newInstance({
                    name: 'Height',
                    values: scalars,
                    numberOfComponents: 1,
                });
                polyData.getPointData().setScalars(scalarArray);

                // Color transfer function (PyVista-like "coolwarm" colormap)
                const ctf = vtkColorTransferFunction.newInstance();
                ctf.addRGBPoint(0.0, 0.23, 0.30, 0.75);  // deep blue
                ctf.addRGBPoint(0.25, 0.40, 0.55, 0.90);  // sky blue
                ctf.addRGBPoint(0.5, 0.87, 0.87, 0.87);   // light gray (midpoint)
                ctf.addRGBPoint(0.75, 0.90, 0.50, 0.38);  // warm orange
                ctf.addRGBPoint(1.0, 0.71, 0.02, 0.15);   // deep red

                // Mapper
                const mapper = vtkMapper.newInstance();
                mapper.setInputData(polyData);
                mapper.setLookupTable(ctf);
                mapper.setScalarRange(...scalarRange);
                mapper.setScalarModeToUsePointData();
                mapper.setColorModeToMapScalars();

                // Actor
                const actor = vtkActor.newInstance();
                actor.setMapper(mapper);

                const prop = actor.getProperty();
                prop.setAmbient(0.2);
                prop.setDiffuse(0.8);
                prop.setSpecular(0.3);
                prop.setSpecularPower(30.0);
                prop.setEdgeVisibility(false);
                prop.setEdgeColor(0.2, 0.2, 0.2);

                if (!mounted) return;

                renderer.addActor(actor);
                renderer.resetCamera();

                // Slight angle like PyVista default
                const cam = renderer.getActiveCamera();
                cam.elevation(20);
                cam.azimuth(30);
                renderer.resetCameraClippingRange();

                renderWindow.render();

                contextRef.current.actor = actor;
                setIsLoading(false);
            })
            .catch((err) => {
                if (!mounted) return;
                console.error('VTK Load error:', err);
                setError(err.message || 'Failed to load model');
                setIsLoading(false);
            });

        // Resize
        const resizeObserver = new ResizeObserver(() => {
            if (!mounted || !container) return;
            const { width: w, height: h } = container.getBoundingClientRect();
            openGLRenderWindow.setSize(Math.floor(w), Math.floor(h));
            renderWindow.render();
        });
        resizeObserver.observe(container);

        // Prevent page scroll when scrolling inside VTK canvas
        const preventScroll = (e: WheelEvent) => { e.preventDefault(); };
        container.addEventListener('wheel', preventScroll, { passive: false });

        return () => {
            mounted = false;
            resizeObserver.disconnect();
            container.removeEventListener('wheel', preventScroll);
            interactor.unbindEvents();
            openGLRenderWindow.delete();
            interactor.delete();
            renderer.delete();
            renderWindow.delete();
            contextRef.current = null;
        };
    }, [objUrl]);

    const resetView = () => {
        if (contextRef.current) {
            contextRef.current.renderer.resetCamera();
            contextRef.current.renderWindow.render();
        }
    };

    const zoom = (factor: number) => {
        if (contextRef.current) {
            const cam = contextRef.current.renderer.getActiveCamera();
            cam.zoom(factor);
            contextRef.current.renderWindow.render();
        }
    };

    const toggleEdges = () => {
        if (contextRef.current?.actor) {
            const newVal = !showEdges;
            setShowEdges(newVal);
            contextRef.current.actor.getProperty().setEdgeVisibility(newVal);
            contextRef.current.renderWindow.render();
        }
    };

    return (
        <div className="bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-xl overflow-hidden shadow-lg relative h-[500px] flex flex-col">
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-border-light dark:border-border-dark bg-slate-50 dark:bg-[#0c1219] z-20 relative">
                <div className="flex items-center gap-3">
                    <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">VTK Scientific Viewer</h3>
                    {!isLoading && !error && (
                        <span className="text-[11px] text-slate-400">
                            {info.vertices.toLocaleString()} verts · {info.faces.toLocaleString()} faces
                        </span>
                    )}
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
                        vtk.js
                    </span>
                </div>
                <div className="flex items-center gap-1">
                    <button onClick={toggleEdges} className={`p-1.5 rounded transition-colors cursor-pointer ${showEdges ? 'bg-primary/20 text-primary' : 'hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'}`} title="Toggle Edges">
                        <Grid3x3 className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={resetView} className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer" title="Reset View">
                        <RotateCw className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => zoom(1.2)} className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer" title="Zoom In">
                        <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => zoom(0.8)} className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer" title="Zoom Out">
                        <ZoomOut className="w-3.5 h-3.5" />
                    </button>
                    <div className="w-px h-4 bg-border-light dark:bg-border-dark mx-1" />
                    <button onClick={onClose} className="p-1.5 rounded hover:bg-red-100 dark:hover:bg-red-900/30 text-slate-400 hover:text-red-500 transition-colors cursor-pointer" title="Close">
                        <X className="w-3.5 h-3.5" />
                    </button>
                </div>
            </div>

            {/* VTK canvas */}
            <div className="flex-1 relative overflow-hidden" ref={containerRef} style={{ minHeight: 0, position: 'relative' }}>
                {isLoading && (
                    <div className="absolute inset-0 flex items-center justify-center bg-[#111827] z-10 pointer-events-none">
                        <div className="flex flex-col items-center gap-3">
                            <div className="w-8 h-8 border-[3px] border-amber-500/20 border-t-amber-500 rounded-full animate-spin" />
                            <p className="text-xs text-slate-400">Loading VTK engine...</p>
                        </div>
                    </div>
                )}
                {error && (
                    <div className="absolute inset-0 flex items-center justify-center bg-[#111827] z-10 pointer-events-none">
                        <div className="text-center">
                            <p className="text-sm text-red-400 mb-1">{error}</p>
                        </div>
                    </div>
                )}
            </div>

            {/* Color scale bar */}
            {!isLoading && !error && (
                <div className="absolute bottom-12 right-4 z-20 flex flex-col items-center gap-1">
                    <span className="text-[9px] text-slate-400">High</span>
                    <div className="w-4 h-24 rounded-sm" style={{
                        background: 'linear-gradient(to bottom, #b50527, #e68060, #dedede, #668de5, #3b4dbf)'
                    }} />
                    <span className="text-[9px] text-slate-400">Low</span>
                </div>
            )}

            <div className="px-4 py-1.5 border-t border-border-light dark:border-border-dark bg-slate-50 dark:bg-[#0c1219] z-20 relative">
                <p className="text-[10px] text-slate-400 text-center">vtk.js Engine · Coolwarm Colormap · Left: Rotate · Middle: Pan · Scroll: Zoom</p>
            </div>
        </div>
    );
};
