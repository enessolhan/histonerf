import React, { useRef, useEffect, useState } from 'react';
import * as THREE from 'three';
import { X, RotateCw, ZoomIn, ZoomOut } from 'lucide-react';

interface Viewer3DProps {
    objUrl: string;
    onClose: () => void;
}

/**
 * Parse OBJ text supporting formats:
 *   f v v v
 *   f v/vt v/vt v/vt
 *   f v/vt/vn v/vt/vn v/vt/vn
 *   f v//vn v//vn v//vn
 */
function parseOBJ(text: string) {
    const positions: number[][] = [];
    const faces: number[][] = [];

    for (const line of text.split('\n')) {
        const trimmed = line.trim();
        if (trimmed.startsWith('#') || trimmed.length === 0) continue;

        const parts = trimmed.split(/\s+/);
        if (parts[0] === 'v' && parts.length >= 4) {
            positions.push([parseFloat(parts[1]), parseFloat(parts[2]), parseFloat(parts[3])]);
        } else if (parts[0] === 'f') {
            // Parse face - extract vertex index from each token (handles v, v/vt, v/vt/vn, v//vn)
            const vertexIndices = parts.slice(1).map(token => {
                const idx = parseInt(token.split('/')[0]);
                return idx > 0 ? idx - 1 : positions.length + idx; // OBJ is 1-indexed, supports negative
            });
            // Triangulate polygon (fan triangulation)
            for (let i = 1; i < vertexIndices.length - 1; i++) {
                faces.push([vertexIndices[0], vertexIndices[i], vertexIndices[i + 1]]);
            }
        }
    }

    return { positions, faces };
}

export const Viewer3D: React.FC<Viewer3DProps> = ({ objUrl, onClose }) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const cleanupRef = useRef<(() => void) | null>(null);
    const rotationRef = useRef({ x: -0.5, y: 0.8 });
    const zoomRef = useRef(3.0);
    const mouseRef = useRef({ isDown: false, prevX: 0, prevY: 0 });

    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState('');
    const [info, setInfo] = useState({ vertices: 0, faces: 0 });

    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;

        // Scene
        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0x111827);

        // Camera
        const camera = new THREE.PerspectiveCamera(50, container.clientWidth / container.clientHeight, 0.01, 100);
        camera.position.set(0, 0, zoomRef.current);

        // Renderer
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
        renderer.setSize(container.clientWidth, container.clientHeight);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        container.appendChild(renderer.domElement);

        // Lights
        scene.add(new THREE.AmbientLight(0x6680aa, 2));

        const light1 = new THREE.DirectionalLight(0xffffff, 3);
        light1.position.set(3, 5, 4);
        scene.add(light1);

        const light2 = new THREE.DirectionalLight(0x8899cc, 1.5);
        light2.position.set(-3, -2, -4);
        scene.add(light2);

        const light3 = new THREE.DirectionalLight(0xccaa88, 1);
        light3.position.set(0, -5, 2);
        scene.add(light3);

        // Grid
        const grid = new THREE.GridHelper(6, 30, 0x1e293b, 0x1e293b);
        grid.position.y = -1.2;
        scene.add(grid);

        // Pivot group for rotation
        const pivot = new THREE.Group();
        scene.add(pivot);

        let animId = 0;

        // Load OBJ
        (async () => {
            try {
                setIsLoading(true);
                setError('');
                const res = await fetch(objUrl);
                if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
                const text = await res.text();
                if (!text || text.length < 10) throw new Error('Empty or invalid OBJ file');

                const { positions, faces } = parseOBJ(text);
                setInfo({ vertices: positions.length, faces: faces.length });

                if (positions.length === 0) throw new Error('No vertices found in OBJ file');
                if (faces.length === 0) throw new Error('No faces found in OBJ file');

                // Build geometry
                const geometry = new THREE.BufferGeometry();
                const posArray = new Float32Array(faces.length * 3 * 3);

                for (let fi = 0; fi < faces.length; fi++) {
                    for (let vi = 0; vi < 3; vi++) {
                        const vertIdx = faces[fi][vi];
                        const vert = positions[vertIdx];
                        if (vert) {
                            posArray[(fi * 3 + vi) * 3 + 0] = vert[0];
                            posArray[(fi * 3 + vi) * 3 + 1] = vert[1];
                            posArray[(fi * 3 + vi) * 3 + 2] = vert[2];
                        }
                    }
                }

                geometry.setAttribute('position', new THREE.BufferAttribute(posArray, 3));
                geometry.computeVertexNormals();

                // Center and normalize to fit screen
                geometry.computeBoundingBox();
                const bbox = geometry.boundingBox!;
                const center = new THREE.Vector3();
                bbox.getCenter(center);
                const size = new THREE.Vector3();
                bbox.getSize(size);
                const maxDim = Math.max(size.x, size.y, size.z);
                const scale = 2.0 / (maxDim || 1);

                geometry.translate(-center.x, -center.y, -center.z);
                geometry.scale(scale, scale, scale);

                // Mesh material
                const material = new THREE.MeshStandardMaterial({
                    color: 0x5b8def,
                    metalness: 0.1,
                    roughness: 0.6,
                    side: THREE.DoubleSide,
                });
                const mesh = new THREE.Mesh(geometry, material);
                pivot.add(mesh);

                // Subtle wireframe
                const wireMat = new THREE.MeshBasicMaterial({
                    color: 0x7aa3f5,
                    wireframe: true,
                    transparent: true,
                    opacity: 0.04,
                });
                const wireMesh = new THREE.Mesh(geometry, wireMat);
                pivot.add(wireMesh);

                setIsLoading(false);
            } catch (err: any) {
                console.error('OBJ load error:', err);
                setError(err.message || 'Failed to load mesh');
                setIsLoading(false);
            }
        })();

        // Animate
        const animate = () => {
            animId = requestAnimationFrame(animate);
            pivot.rotation.x = rotationRef.current.x;
            pivot.rotation.y = rotationRef.current.y;
            camera.position.z = zoomRef.current;
            renderer.render(scene, camera);
        };
        animate();

        // Resize
        const onResize = () => {
            if (!container) return;
            camera.aspect = container.clientWidth / container.clientHeight;
            camera.updateProjectionMatrix();
            renderer.setSize(container.clientWidth, container.clientHeight);
        };
        window.addEventListener('resize', onResize);

        cleanupRef.current = () => {
            cancelAnimationFrame(animId);
            window.removeEventListener('resize', onResize);
            renderer.dispose();
            if (renderer.domElement.parentNode === container) {
                container.removeChild(renderer.domElement);
            }
        };

        return () => {
            cleanupRef.current?.();
        };
    }, [objUrl]);

    // Mouse interaction
    const onMouseDown = (e: React.MouseEvent) => {
        mouseRef.current = { isDown: true, prevX: e.clientX, prevY: e.clientY };
    };
    const onMouseMove = (e: React.MouseEvent) => {
        if (!mouseRef.current.isDown) return;
        rotationRef.current.y += (e.clientX - mouseRef.current.prevX) * 0.008;
        rotationRef.current.x += (e.clientY - mouseRef.current.prevY) * 0.008;
        mouseRef.current.prevX = e.clientX;
        mouseRef.current.prevY = e.clientY;
    };
    const onMouseUp = () => { mouseRef.current.isDown = false; };
    const onWheel = (e: React.WheelEvent) => {
        zoomRef.current = Math.max(0.5, Math.min(10, zoomRef.current + e.deltaY * 0.004));
    };
    const resetView = () => {
        rotationRef.current = { x: -0.5, y: 0.8 };
        zoomRef.current = 3.0;
    };

    return (
        <div className="bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-xl overflow-hidden shadow-lg">
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-border-light dark:border-border-dark bg-slate-50 dark:bg-[#0c1219]">
                <div className="flex items-center gap-3">
                    <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">3D Mesh Viewer</h3>
                    {!isLoading && !error && (
                        <span className="text-[11px] text-slate-400">
                            {info.vertices.toLocaleString()} verts · {info.faces.toLocaleString()} faces
                        </span>
                    )}
                </div>
                <div className="flex items-center gap-1">
                    <button onClick={resetView} className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer" title="Reset View">
                        <RotateCw className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => { zoomRef.current = Math.max(0.5, zoomRef.current - 0.5); }} className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer" title="Zoom In">
                        <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => { zoomRef.current = Math.min(10, zoomRef.current + 0.5); }} className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer" title="Zoom Out">
                        <ZoomOut className="w-3.5 h-3.5" />
                    </button>
                    <div className="w-px h-4 bg-border-light dark:bg-border-dark mx-1" />
                    <button onClick={onClose} className="p-1.5 rounded hover:bg-red-100 dark:hover:bg-red-900/30 text-slate-400 hover:text-red-500 transition-colors cursor-pointer" title="Close">
                        <X className="w-3.5 h-3.5" />
                    </button>
                </div>
            </div>

            {/* Canvas */}
            <div
                ref={containerRef}
                className="w-full h-[450px] cursor-grab active:cursor-grabbing relative select-none"
                onMouseDown={onMouseDown}
                onMouseMove={onMouseMove}
                onMouseUp={onMouseUp}
                onMouseLeave={onMouseUp}
                onWheel={onWheel}
            >
                {isLoading && (
                    <div className="absolute inset-0 flex items-center justify-center bg-[#111827] z-10">
                        <div className="flex flex-col items-center gap-3">
                            <div className="w-8 h-8 border-[3px] border-primary/20 border-t-primary rounded-full animate-spin" />
                            <p className="text-xs text-slate-400">Loading 3D mesh...</p>
                        </div>
                    </div>
                )}
                {error && (
                    <div className="absolute inset-0 flex items-center justify-center bg-[#111827] z-10">
                        <div className="text-center">
                            <p className="text-sm text-red-400 mb-1">{error}</p>
                            <p className="text-xs text-slate-500">Check console for details</p>
                        </div>
                    </div>
                )}
            </div>

            <div className="px-4 py-1.5 border-t border-border-light dark:border-border-dark bg-slate-50 dark:bg-[#0c1219]">
                <p className="text-[10px] text-slate-400 text-center">Drag to rotate · Scroll to zoom</p>
            </div>
        </div>
    );
};
