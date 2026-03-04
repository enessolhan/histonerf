import React, { useRef, useEffect, useState } from 'react';
import { X, RotateCw, ZoomIn, ZoomOut, Sun } from 'lucide-react';
import {
    Engine,
    Scene,
    ArcRotateCamera,
    HemisphericLight,
    DirectionalLight,
    Vector3,
    Color3,
    Color4,
    Mesh,
    VertexData,
    PBRMaterial,
    GlowLayer,
} from '@babylonjs/core';

interface BabylonViewerProps {
    objUrl: string;
    onClose: () => void;
}

/**
 * Parse OBJ into Babylon.js VertexData
 */
function parseOBJForBabylon(text: string) {
    const verts: number[][] = [];
    const faceIndices: number[] = [];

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
                faceIndices.push(indices[0], indices[i], indices[i + 1]);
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

    // Per-vertex colors based on Z height (cool blue → warm red)
    const colors = new Float32Array(verts.length * 4);
    const range = zMax - zMin || 1;
    for (let i = 0; i < verts.length; i++) {
        const t = (verts[i][2] - zMin) / range;
        // Coolwarm gradient
        const r = t < 0.5 ? 0.2 + t * 1.2 : 0.8 + (t - 0.5) * 0.4;
        const g = t < 0.5 ? 0.3 + t * 0.8 : 1.1 - t * 0.8;
        const b = t < 0.5 ? 0.9 - t * 0.6 : 0.6 - t * 0.4;
        colors[i * 4 + 0] = Math.min(1, r);
        colors[i * 4 + 1] = Math.min(1, Math.max(0, g));
        colors[i * 4 + 2] = Math.min(1, Math.max(0, b));
        colors[i * 4 + 3] = 1.0;
    }

    return {
        positions,
        indices: new Uint32Array(faceIndices),
        colors,
        numVerts: verts.length,
        numTris: faceIndices.length / 3,
    };
}

export const BabylonViewer: React.FC<BabylonViewerProps> = ({ objUrl, onClose }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const engineRef = useRef<Engine | null>(null);
    const sceneRef = useRef<Scene | null>(null);

    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState('');
    const [info, setInfo] = useState({ vertices: 0, faces: 0 });

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        let mounted = true;

        // Create Babylon engine
        const engine = new Engine(canvas, true, {
            preserveDrawingBuffer: true,
            stencil: true,
            antialias: true,
        });
        engineRef.current = engine;

        // Create scene
        const scene = new Scene(engine);
        scene.clearColor = new Color4(0.06, 0.08, 0.13, 1);
        sceneRef.current = scene;

        // Camera
        const camera = new ArcRotateCamera('cam', -Math.PI / 4, Math.PI / 3, 5, Vector3.Zero(), scene);
        camera.attachControl(canvas, true);
        camera.wheelPrecision = 30;
        camera.minZ = 0.01;
        camera.panningSensibility = 100;

        // Lighting — cinematic
        const hemiLight = new HemisphericLight('hemi', new Vector3(0, 1, 0), scene);
        hemiLight.intensity = 0.5;
        hemiLight.groundColor = new Color3(0.1, 0.12, 0.2);

        const dirLight = new DirectionalLight('dir', new Vector3(-1, -2, 1), scene);
        dirLight.intensity = 1.2;
        dirLight.diffuse = new Color3(1, 0.95, 0.9);

        const dirLight2 = new DirectionalLight('dir2', new Vector3(1, 1, -1), scene);
        dirLight2.intensity = 0.5;
        dirLight2.diffuse = new Color3(0.6, 0.7, 1);

        // Glow layer for premium feel
        const glow = new GlowLayer('glow', scene);
        glow.intensity = 0.3;

        // Load OBJ
        fetch(objUrl)
            .then((res) => {
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                return res.text();
            })
            .then((text) => {
                if (!mounted) return;
                if (!text || text.length < 10) throw new Error('Empty OBJ file');

                const { positions, indices, colors, numVerts, numTris } = parseOBJForBabylon(text);
                if (numVerts === 0) throw new Error('No vertices in OBJ');

                setInfo({ vertices: numVerts, faces: numTris });

                // Build mesh
                const mesh = new Mesh('histoMesh', scene);
                const vertexData = new VertexData();
                vertexData.positions = positions as any;
                vertexData.indices = indices as any;
                vertexData.colors = colors as any;
                vertexData.applyToMesh(mesh);

                // Compute normals
                const normals: number[] = [];
                VertexData.ComputeNormals(positions as any, indices as any, normals);
                mesh.setVerticesData('normal', normals);

                // Center mesh
                mesh.computeWorldMatrix(true);
                const bounds = mesh.getBoundingInfo();
                const center = bounds.boundingBox.centerWorld;
                const extendSize = bounds.boundingBox.extendSizeWorld;
                const maxDim = Math.max(extendSize.x, extendSize.y, extendSize.z) * 2;
                const scale = 2.0 / (maxDim || 1);
                mesh.scaling = new Vector3(scale, scale, scale);
                mesh.position = new Vector3(-center.x * scale, -center.y * scale, -center.z * scale);

                // PBR Material
                const mat = new PBRMaterial('pbrMat', scene);
                mat.metallic = 0.15;
                mat.roughness = 0.55;
                mat.useVertexColors = true;
                mat.backFaceCulling = false;
                mat.emissiveColor = new Color3(0.02, 0.03, 0.06);
                mesh.material = mat;

                // Adjust camera
                camera.setTarget(Vector3.Zero());
                camera.radius = 4;

                if (!mounted) return;
                setIsLoading(false);
            })
            .catch((err) => {
                if (!mounted) return;
                console.error('Babylon Load error:', err);
                setError(err.message || 'Failed to load model');
                setIsLoading(false);
            });

        // Render loop
        engine.runRenderLoop(() => {
            scene.render();
        });

        // Resize
        const onResize = () => { engine.resize(); };
        window.addEventListener('resize', onResize);

        // Prevent page scroll
        const preventScroll = (e: WheelEvent) => { e.preventDefault(); };
        canvas.addEventListener('wheel', preventScroll, { passive: false });

        return () => {
            mounted = false;
            window.removeEventListener('resize', onResize);
            canvas.removeEventListener('wheel', preventScroll);
            engine.dispose();
            engineRef.current = null;
            sceneRef.current = null;
        };
    }, [objUrl]);

    const resetView = () => {
        if (sceneRef.current) {
            const cam = sceneRef.current.activeCamera as ArcRotateCamera;
            if (cam) {
                cam.alpha = -Math.PI / 4;
                cam.beta = Math.PI / 3;
                cam.radius = 4;
                cam.setTarget(Vector3.Zero());
            }
        }
    };

    const zoom = (factor: number) => {
        if (sceneRef.current) {
            const cam = sceneRef.current.activeCamera as ArcRotateCamera;
            if (cam) {
                cam.radius *= factor;
            }
        }
    };

    return (
        <div className="bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-xl overflow-hidden shadow-lg relative h-[500px] flex flex-col">
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-border-light dark:border-border-dark bg-slate-50 dark:bg-[#0c1219] z-20 relative">
                <div className="flex items-center gap-3">
                    <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">Babylon.js Cinematic Viewer</h3>
                    {!isLoading && !error && (
                        <span className="text-[11px] text-slate-400">
                            {info.vertices.toLocaleString()} verts · {info.faces.toLocaleString()} faces
                        </span>
                    )}
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400">
                        PBR
                    </span>
                </div>
                <div className="flex items-center gap-1">
                    <button onClick={resetView} className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer" title="Reset View">
                        <RotateCw className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => zoom(0.8)} className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer" title="Zoom In">
                        <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => zoom(1.2)} className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer" title="Zoom Out">
                        <ZoomOut className="w-3.5 h-3.5" />
                    </button>
                    <div className="w-px h-4 bg-border-light dark:bg-border-dark mx-1" />
                    <button onClick={onClose} className="p-1.5 rounded hover:bg-red-100 dark:hover:bg-red-900/30 text-slate-400 hover:text-red-500 transition-colors cursor-pointer" title="Close">
                        <X className="w-3.5 h-3.5" />
                    </button>
                </div>
            </div>

            {/* Canvas */}
            <div className="flex-1 relative overflow-hidden" style={{ minHeight: 0 }}>
                <canvas ref={canvasRef} className="w-full h-full block" style={{ touchAction: 'none' }} />
                {isLoading && (
                    <div className="absolute inset-0 flex items-center justify-center bg-[#0f1420] z-10 pointer-events-none">
                        <div className="flex flex-col items-center gap-3">
                            <div className="w-8 h-8 border-[3px] border-purple-500/20 border-t-purple-500 rounded-full animate-spin" />
                            <p className="text-xs text-slate-400">Loading Babylon.js engine...</p>
                        </div>
                    </div>
                )}
                {error && (
                    <div className="absolute inset-0 flex items-center justify-center bg-[#0f1420] z-10 pointer-events-none">
                        <div className="text-center">
                            <p className="text-sm text-red-400 mb-1">{error}</p>
                        </div>
                    </div>
                )}
            </div>

            <div className="px-4 py-1.5 border-t border-border-light dark:border-border-dark bg-slate-50 dark:bg-[#0c1219] z-20 relative">
                <p className="text-[10px] text-slate-400 text-center">Babylon.js PBR Engine · Left: Rotate · Right: Pan · Scroll: Zoom</p>
            </div>
        </div>
    );
};
