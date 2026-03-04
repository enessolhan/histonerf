import express from 'express';
import { spawn } from 'child_process';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import 'dotenv/config';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json());

// Create uploads and output directories
const uploadsDir = path.join(__dirname, 'uploads');
const outputDir = path.join(__dirname, 'output');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

// Multer setup for file uploads — ensure all files in one request go to the same folder
const storage = multer.diskStorage({
    destination: (req: any, _file, cb) => {
        // Reuse the same jobId for all files in one request
        if (!req._jobId) {
            req._jobId = Date.now().toString();
        }
        const jobDir = path.join(uploadsDir, req._jobId);
        if (!fs.existsSync(jobDir)) fs.mkdirSync(jobDir, { recursive: true });
        cb(null, jobDir);
    },
    filename: (_req, file, cb) => {
        cb(null, file.originalname);
    },
});
const upload = multer({ storage });

// Store active jobs
const jobs: Record<string, { status: string; logs: string[]; outputFile?: string; error?: string; name?: string; sliceCount?: number }> = {};

// Upload slices and start reconstruction
app.post('/api/reconstruct', upload.array('slices'), (req: any, res) => {
    if (!req.files || (req.files as Express.Multer.File[]).length === 0) {
        return res.status(400).json({ error: 'No files uploaded' });
    }

    const files = req.files as Express.Multer.File[];
    const jobId = req._jobId || path.basename(path.dirname(files[0].path));
    const jobDir = path.join(uploadsDir, jobId);

    // Read parameters from request body (sent as form fields)
    const downsample = parseInt(req.body.downsample) || 4;
    const zScale = parseFloat(req.body.zScale) || 5.0;
    const projectName = req.body.projectName || 'Untitled Reconstruction';

    // Output mesh file
    const outputFile = path.join(outputDir, `${jobId}_mesh.obj`);

    // Initialize job
    jobs[jobId] = { status: 'starting', logs: [], name: projectName, sliceCount: files.length };

    // Check if visualization is requested
    const enableVisualization = req.body.visualize === 'true';

    // Spawn Python process
    const pythonArgs = [
        path.join(__dirname, 'main.py'),
        '--folder', jobDir,
        '--downsample', downsample.toString(),
        '--z-scale', zScale.toString(),
        '--output', outputFile,
        '--json',
    ];
    if (!enableVisualization) {
        pythonArgs.push('--no-visualize');
    }
    const pythonProcess = spawn('python', pythonArgs);

    pythonProcess.stdout.on('data', (data: Buffer) => {
        const lines = data.toString().trim().split('\n');
        for (const line of lines) {
            try {
                const parsed = JSON.parse(line);
                jobs[jobId].status = parsed.status || jobs[jobId].status;
                jobs[jobId].logs.push(line);
            } catch {
                jobs[jobId].logs.push(line);
            }
        }
    });

    pythonProcess.stderr.on('data', (data: Buffer) => {
        jobs[jobId].logs.push(`[stderr] ${data.toString().trim()}`);
    });

    pythonProcess.on('close', (code: number | null) => {
        if (code === 0) {
            jobs[jobId].status = 'complete';
            if (fs.existsSync(outputFile)) {
                jobs[jobId].outputFile = outputFile;
            }
        } else {
            jobs[jobId].status = 'failed';
            jobs[jobId].error = `Process exited with code ${code}`;
        }
    });

    res.json({ jobId, status: 'started' });
});

// List all jobs
app.get('/api/jobs', (_req, res) => {
    const jobList = Object.entries(jobs).map(([id, job]) => ({
        id,
        name: job.name || `Reconstruction ${id}`,
        date: new Date(parseInt(id)).toISOString(),
        status: job.status === 'complete' ? 'complete' : job.status === 'failed' ? 'failed' : 'processing',
        hasOutput: !!job.outputFile,
        sliceCount: job.sliceCount || null,
    }));
    res.json({ jobs: jobList });
});

// Check job status
app.get('/api/job/:jobId', (req, res) => {
    const job = jobs[req.params.jobId];
    if (!job) {
        return res.status(404).json({ error: 'Job not found' });
    }
    res.json({
        status: job.status,
        logs: job.logs,
        hasOutput: !!job.outputFile,
        error: job.error,
    });
});

// Download mesh file
app.get('/api/job/:jobId/download', (req, res) => {
    const job = jobs[req.params.jobId];
    if (job && job.outputFile) {
        return res.download(job.outputFile, `histonerf_mesh_${req.params.jobId}.obj`);
    }
    // Fallback: check output directory directly (handles server restarts)
    const fallbackFile = path.join(outputDir, `${req.params.jobId}_mesh.obj`);
    if (fs.existsSync(fallbackFile)) {
        return res.download(fallbackFile, `histonerf_mesh_${req.params.jobId}.obj`);
    }
    return res.status(404).json({ error: 'No output file available' });
});

// Serve OBJ file as text for in-browser 3D viewer
app.get('/api/job/:jobId/view', (req, res) => {
    const job = jobs[req.params.jobId];
    let filePath = job?.outputFile;
    if (!filePath) {
        filePath = path.join(outputDir, `${req.params.jobId}_mesh.obj`);
    }
    if (filePath && fs.existsSync(filePath)) {
        res.setHeader('Content-Type', 'text/plain');
        return res.sendFile(path.resolve(filePath));
    }
    return res.status(404).json({ error: 'No output file available' });
});

// Launch PyVista 3D viewer (opens Python desktop window)
app.post('/api/job/:jobId/visualize', (req, res) => {
    const jobId = req.params.jobId;
    const jobDir = path.join(uploadsDir, jobId);

    if (!fs.existsSync(jobDir)) {
        return res.status(404).json({ error: 'Job folder not found' });
    }

    // Spawn Python with visualization enabled (no --no-visualize)
    const outputFile = path.join(outputDir, `${jobId}_viz.obj`);
    const pythonProcess = spawn('python', [
        path.join(__dirname, 'main.py'),
        '--folder', jobDir,
        '--downsample', '4',
        '--z-scale', '5.0',
        '--output', outputFile,
        '--json',
    ], { detached: true, stdio: 'ignore' });

    pythonProcess.unref(); // Don't wait for the process to finish

    res.json({ status: 'launched', message: 'PyVista 3D viewer opening...' });
});

// Serve uploaded images for preview
app.use('/uploads', express.static(uploadsDir));
// Serve output files
app.use('/output', express.static(outputDir));

// AI Explanation endpoint using Gemini
app.post('/api/job/:jobId/ai-explain', async (req, res) => {
    const jobId = req.params.jobId;
    const job = jobs[jobId];

    // Find OBJ file
    let objPath = job?.outputFile;
    if (!objPath || !fs.existsSync(objPath)) {
        // Try fallback
        const fallback = path.join(outputDir, `${jobId}_mesh.obj`);
        if (fs.existsSync(fallback)) objPath = fallback;
        else return res.status(404).json({ error: 'No mesh file found' });
    }

    // Read OBJ and extract stats
    const objText = fs.readFileSync(objPath, 'utf-8');
    const lines = objText.split('\n');
    let vertexCount = 0, faceCount = 0;
    let zMin = Infinity, zMax = -Infinity;
    for (const line of lines) {
        if (line.startsWith('v ')) {
            vertexCount++;
            const z = parseFloat(line.split(/\s+/)[3]);
            if (z < zMin) zMin = z;
            if (z > zMax) zMax = z;
        }
        if (line.startsWith('f ')) faceCount++;
    }

    const projectName = job?.name || 'Unknown';
    const sliceCount = job?.sliceCount || 'unknown';

    const prompt = `You are a histopathology and 3D reconstruction expert. Analyze this 3D mesh reconstruction result and provide a scientific explanation in Turkish.

Project: "${projectName}"
Input: ${sliceCount} histology slices
Output mesh statistics:
- Vertices: ${vertexCount}
- Faces: ${faceCount}
- Z-range (depth): ${zMin.toFixed(2)} to ${zMax.toFixed(2)}
- Total depth span: ${(zMax - zMin).toFixed(2)} units

Please provide:
1. Brief description of what this 3D reconstruction represents
2. Quality assessment of the mesh (based on vertex/face count)
3. Structural analysis (depth, surface complexity)
4. Potential tissue type and observations
5. Suggestions for improvement

Keep it concise (max 200 words). Use scientific terminology but make it understandable.`;

    try {
        // Using Pollinations AI - completely free, no API key required
        const pollinationsRes = await fetch('https://text.pollinations.ai/', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                messages: [
                    { role: 'system', content: 'You are a histopathology and 3D reconstruction AI assistant.' },
                    { role: 'user', content: prompt }
                ],
                model: 'openai', // Route to OpenAI via pollination's free tier
                jsonMode: false
            })
        });

        if (!pollinationsRes.ok) {
            const errText = await pollinationsRes.text();
            console.error('Pollinations API error:', errText);
            return res.status(500).json({ error: 'Free AI API error' });
        }

        const text = await pollinationsRes.text();

        res.json({
            explanation: text || 'No response from AI',
            stats: { vertexCount, faceCount, zMin, zMax, depth: zMax - zMin },
        });
    } catch (err: any) {
        console.error('AI explain error:', err);
        res.status(500).json({ error: err.message || 'Failed to get AI explanation' });
    }
});

// In production, serve the built frontend
const distDir = path.join(__dirname, 'dist');
if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    // Fallback to index.html for client-side routing
    app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
    });
}

const PORT = parseInt(process.env.PORT || '3001');
app.listen(PORT, '0.0.0.0', () => {
    console.log(`HistoNeRF API server running on http://localhost:${PORT}`);
});
