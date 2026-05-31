class CombustionEngine {
    constructor() {
        this.flameSize = 50;
        this.temperature = 800;
        this.combustionRate = 0;
        this.sootYield = 0;
        this.avgParticleSize = 0;
        this.sizeDistribution = this._initDistribution();
        this._inkTypes = [
            { name: '松烟墨', min: 0, max: 0.08, quality: '上品' },
            { name: '油烟墨', min: 0.08, max: 0.15, quality: '中品' },
            { name: '漆烟墨', min: 0.05, max: 0.12, quality: '精品' },
            { name: '全烟墨', min: 0.05, max: 0.10, quality: '极品' }
        ];
    }

    _initDistribution() {
        return [
            { label: '0-5μm', min: 0, max: 0.05, count: 0, mass: 0 },
            { label: '5-10μm', min: 0.05, max: 0.10, count: 0, mass: 0 },
            { label: '10-15μm', min: 0.10, max: 0.15, count: 0, mass: 0 },
            { label: '15-20μm', min: 0.15, max: 0.20, count: 0, mass: 0 },
            { label: '20-30μm', min: 0.20, max: 0.30, count: 0, mass: 0 },
            { label: '30μm+', min: 0.30, max: Infinity, count: 0, mass: 0 }
        ];
    }

    setFlameSize(size) { this.flameSize = size; }
    setTemperature(temp) { this.temperature = temp; }

    update() {
        const tempFactor = (this.temperature - 400) / 800;
        const flameFactor = this.flameSize / 100;
        this.combustionRate = (2 + tempFactor * 6 + flameFactor * 8) * (1 + Math.random() * 0.1 - 0.05);
        this.sootYield = this.combustionRate;
        const sizeBase = 0.05 + tempFactor * 0.15 + flameFactor * 0.08;
        this.avgParticleSize = sizeBase * (1 + Math.random() * 0.3 - 0.15);
        this._recalcDistribution();
    }

    sampleParticleSize() {
        const u1 = Math.random();
        const u2 = Math.random();
        const z = Math.sqrt(-2 * Math.log(Math.max(1e-10, u1))) * Math.cos(2 * Math.PI * u2);
        const sigma = this.avgParticleSize * 0.3;
        const size = this.avgParticleSize + z * sigma;
        return Math.max(0.01, size);
    }

    _recalcDistribution() {
        const dist = this._initDistribution();
        const n = Math.min(500, Math.floor(this.combustionRate * 20));
        for (let i = 0; i < n; i++) {
            const s = this.sampleParticleSize();
            for (const bin of dist) {
                if (s >= bin.min && s < bin.max) {
                    bin.count++;
                    bin.mass += s * 0.1;
                    break;
                }
            }
        }
        this.sizeDistribution = dist.map(b => ({
            label: b.label,
            count: b.count,
            mass: parseFloat(b.mass.toFixed(4)),
            ratio: n > 0 ? parseFloat((b.count / n * 100).toFixed(1)) : 0
        }));
    }

    classifyInkType() {
        const avg = this.avgParticleSize;
        let best = null;
        let bestScore = 0;
        this._inkTypes.forEach(type => {
            if (avg >= type.min && avg < type.max) {
                let score = 1;
                const inRange = this.sizeDistribution.filter(b => {
                    const binAvg = (parseFloat(b.label) || 0) / 100;
                    return binAvg >= type.min && binAvg < type.max;
                }).reduce((s, b) => s + b.ratio, 0);
                score = inRange / 100;
                if (score > bestScore) {
                    bestScore = score;
                    best = type;
                }
            }
        });
        return best || { name: '未知墨品', quality: '待鉴定' };
    }

    calculateQualityScore(efficiency, collected, escaped) {
        let score = 100;
        score -= Math.max(0, (85 - efficiency) * 0.5);
        if (escaped > 0 && collected > 0) {
            const escapeRatio = escaped / (collected + escaped);
            score -= escapeRatio * 50;
        }
        const smallRatio = this.sizeDistribution
            .filter(b => b.label.includes('0-5') || b.label.includes('5-10'))
            .reduce((s, b) => s + b.ratio, 0);
        score += Math.min(10, smallRatio * 0.1);
        return Math.max(0, Math.min(100, score));
    }

    getSnapshotData() {
        return {
            soot_yield: this.sootYield,
            avg_particle_size: this.avgParticleSize,
            combustion_rate: this.combustionRate,
            flame_size: this.flameSize,
            temperature: this.temperature,
            size_distribution: this.sizeDistribution
        };
    }

    reset() {
        this.combustionRate = 0;
        this.sootYield = 0;
        this.avgParticleSize = 0;
        this.sizeDistribution = this._initDistribution();
    }
}

class SootGenerator {
    constructor(lamp) {
        this.lamp = lamp;
        this.particles = [];
        this.accumulator = 0;
    }

    generate(combustionEngine, deltaTime) {
        const dtSec = deltaTime / 1000;
        this.accumulator += combustionEngine.combustionRate * dtSec * 30;
        const count = Math.floor(this.accumulator);
        this.accumulator -= count;
        for (let i = 0; i < count; i++) {
            const size = combustionEngine.sampleParticleSize();
            this.particles.push({
                x: this.lamp.x + (Math.random() - 0.5) * 30,
                y: this.lamp.y - 40 - Math.random() * 20,
                vx: (Math.random() - 0.5) * 0.5,
                vy: -0.5 - Math.random() * 1.5,
                size: size,
                alpha: 0.8 + Math.random() * 0.2
            });
        }
    }

    removeAt(index) {
        this.particles.splice(index, 1);
    }

    trim(maxCount) {
        if (this.particles.length > maxCount) {
            this.particles.splice(0, this.particles.length - maxCount);
        }
    }

    reset() {
        this.particles = [];
        this.accumulator = 0;
    }

    computeDistribution(collectedParticles) {
        const bins = [
            { label: '0-5μm', min: 0, max: 0.05, count: 0, mass: 0 },
            { label: '5-10μm', min: 0.05, max: 0.10, count: 0, mass: 0 },
            { label: '10-15μm', min: 0.10, max: 0.15, count: 0, mass: 0 },
            { label: '15-20μm', min: 0.15, max: 0.20, count: 0, mass: 0 },
            { label: '20-30μm', min: 0.20, max: 0.30, count: 0, mass: 0 },
            { label: '30μm+', min: 0.30, max: Infinity, count: 0, mass: 0 }
        ];
        const all = [...this.particles.map(p => p.size), ...collectedParticles.map(p => p.size)];
        all.forEach(s => {
            for (const bin of bins) {
                if (s >= bin.min && s < bin.max) {
                    bin.count++;
                    bin.mass += s * 0.1;
                    break;
                }
            }
        });
        return bins.map(b => ({
            label: b.label,
            count: b.count,
            mass: parseFloat(b.mass.toFixed(4)),
            ratio: all.length > 0 ? parseFloat((b.count / all.length * 100).toFixed(1)) : 0
        }));
    }
}

class CaptureHood {
    constructor(hood, canvas) {
        this.hood = hood;
        this.canvas = canvas;
        this.hoodHeight = 150;
        this.efficiency = 0;
        this.collectedSoot = 0;
        this.escapedSoot = 0;
        this.collectedParticles = [];
        this.escapedParticles = [];
    }

    setHoodHeight(h) { this.hoodHeight = h; }

    calcEfficiency(temperature) {
        const idealTemp = 700;
        const tempPenalty = Math.abs(temperature - idealTemp) / 500;
        const optimalHeight = 150;
        const deviation = this.hoodHeight - optimalHeight;
        let base = 85;
        base -= tempPenalty * 25;
        if (deviation > 0) {
            base -= deviation * 0.35;
        } else {
            base -= Math.abs(deviation) * 0.15;
        }
        this.efficiency = Math.max(10, Math.min(95, base));
        return this.efficiency;
    }

    processParticles(sootGenerator) {
        const hoodTop = this.canvas.height - this.hoodHeight - this.hood.height;
        const hoodBottom = this.canvas.height - this.hoodHeight;
        const hoodLeft = this.hood.x - this.hood.width / 2;
        const hoodRight = this.hood.x + this.hood.width / 2;
        const optimalHeight = 150;
        const heightExcess = Math.max(0, this.hoodHeight - optimalHeight);
        const driftStrength = 1 + heightExcess * 0.012;
        const escapeProb = Math.min(0.8, heightExcess * 0.004);

        for (let i = sootGenerator.particles.length - 1; i >= 0; i--) {
            const p = sootGenerator.particles[i];
            if (!p) continue;
            p.x += p.vx * driftStrength + (Math.random() - 0.5) * 0.4 * driftStrength;
            p.y += p.vy;
            p.vy -= 0.01;

            if (p.y < hoodBottom && p.y > hoodTop && p.x > hoodLeft && p.x < hoodRight) {
                if (heightExcess > 0 && Math.random() < escapeProb) {
                    this.escapedSoot += p.size * 0.1;
                    this.escapedParticles.push({
                        x: p.x, y: p.y, size: p.size, alpha: p.alpha,
                        vx: (p.x < this.hood.x ? -1 : 1) * (1 + Math.random() * 2),
                        vy: -0.5 - Math.random(), life: 60
                    });
                    sootGenerator.removeAt(i);
                    continue;
                }
                if (Math.random() < this.efficiency / 100) {
                    this.collectedSoot += p.size * 0.1;
                    this.collectedParticles.push({ x: p.x, size: p.size, alpha: p.alpha });
                    sootGenerator.removeAt(i);
                    continue;
                }
            }

            if (p.y < 50 || p.x < 0 || p.x > this.canvas.width) {
                this.escapedSoot += p.size * 0.1;
                sootGenerator.removeAt(i);
            }
        }

        sootGenerator.trim(800);
    }

    updateEscaped() {
        for (let i = this.escapedParticles.length - 1; i >= 0; i--) {
            const p = this.escapedParticles[i];
            p.x += p.vx;
            p.y += p.vy;
            p.vy -= 0.005;
            p.life--;
            p.alpha = Math.max(0, p.life / 60);
            if (p.life <= 0 || p.x < 0 || p.x > this.canvas.width || p.y < 0) {
                this.escapedParticles.splice(i, 1);
            }
        }
    }

    getSnapshotData() {
        return {
            hood_height: this.hoodHeight,
            efficiency: this.efficiency,
            collected_soot: this.collectedSoot,
            escaped_soot: this.escapedSoot,
            collected_particle_count: this.collectedParticles.length
        };
    }

    reset() {
        this.efficiency = 0;
        this.collectedSoot = 0;
        this.escapedSoot = 0;
        this.collectedParticles = [];
        this.escapedParticles = [];
    }
}

class ChartManager {
    constructor() {
        this.yieldChart = null;
        this.trendChart = null;
        this.yieldData = { labels: [], yields: [], collected: [], flameSizes: [] };
        this.trendData = { labels: [], efficiency: [], quality: [] };
        this.maxPoints = 30;
    }

    initCharts() {
        const yieldCtx = document.getElementById('yieldChart').getContext('2d');
        const trendCtx = document.getElementById('trendChart').getContext('2d');

        this.yieldChart = new Chart(yieldCtx, {
            type: 'line',
            data: {
                labels: this.yieldData.labels,
                datasets: [
                    {
                        label: '烟炱产量 (mg/s)',
                        data: this.yieldData.yields,
                        borderColor: '#fbbf24',
                        backgroundColor: 'rgba(251, 191, 36, 0.1)',
                        fill: true,
                        tension: 0.4,
                        yAxisID: 'y'
                    },
                    {
                        label: '累计收集 (mg)',
                        data: this.yieldData.collected,
                        borderColor: '#10b981',
                        backgroundColor: 'rgba(16, 185, 129, 0.1)',
                        fill: true,
                        tension: 0.4,
                        yAxisID: 'y1'
                    },
                    {
                        label: '灯焰大小 (%)',
                        data: this.yieldData.flameSizes,
                        borderColor: '#ef4444',
                        backgroundColor: 'transparent',
                        borderDash: [5, 5],
                        tension: 0.1,
                        yAxisID: 'y2'
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: 'index', intersect: false },
                plugins: { legend: { labels: { color: '#d4a574', font: { size: 10 } } } },
                scales: {
                    x: { ticks: { color: '#9ca3af', maxRotation: 45, minRotation: 45 } },
                    y: { type: 'linear', position: 'left', title: { display: true, text: '产量 mg/s', color: '#fbbf24' }, ticks: { color: '#fbbf24' } },
                    y1: { type: 'linear', position: 'right', title: { display: true, text: '收集 mg', color: '#10b981' }, ticks: { color: '#10b981' }, grid: { drawOnChartArea: false } },
                    y2: { type: 'linear', position: 'right', title: { display: true, text: '灯焰 %', color: '#ef4444' }, ticks: { color: '#ef4444', stepSize: 20 }, min: 0, max: 100, grid: { drawOnChartArea: false } }
                }
            }
        });

        this.trendChart = new Chart(trendCtx, {
            type: 'line',
            data: {
                labels: this.trendData.labels,
                datasets: [
                    {
                        label: '捕集效率 (%)',
                        data: this.trendData.efficiency,
                        borderColor: '#3b82f6',
                        backgroundColor: 'rgba(59, 130, 246, 0.1)',
                        fill: true,
                        tension: 0.4
                    },
                    {
                        label: '品质评分',
                        data: this.trendData.quality,
                        borderColor: '#a855f7',
                        backgroundColor: 'rgba(168, 85, 247, 0.1)',
                        fill: true,
                        tension: 0.4
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: 'index', intersect: false },
                plugins: { legend: { labels: { color: '#d4a574', font: { size: 10 } } } },
                scales: {
                    x: { ticks: { color: '#9ca3af', maxRotation: 45, minRotation: 45 } },
                    y: { min: 0, max: 100, title: { display: true, text: '百分比 / 分数', color: '#d4a574' }, ticks: { color: '#9ca3af' } }
                }
            }
        });
    }

    addYieldPoint(yield_, collected, flameSize) {
        const now = new Date();
        const label = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`;
        this.yieldData.labels.push(label);
        this.yieldData.yields.push(parseFloat(yield_.toFixed(2)));
        this.yieldData.collected.push(parseFloat(collected.toFixed(2)));
        this.yieldData.flameSizes.push(flameSize);

        if (this.yieldData.labels.length > this.maxPoints) {
            this.yieldData.labels.shift();
            this.yieldData.yields.shift();
            this.yieldData.collected.shift();
            this.yieldData.flameSizes.shift();
        }

        if (this.yieldChart) this.yieldChart.update('none');
    }

    addTrendPoint(efficiency, quality) {
        const now = new Date();
        const label = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`;
        this.trendData.labels.push(label);
        this.trendData.efficiency.push(parseFloat(efficiency.toFixed(1)));
        this.trendData.quality.push(parseFloat(quality.toFixed(1)));

        if (this.trendData.labels.length > this.maxPoints) {
            this.trendData.labels.shift();
            this.trendData.efficiency.shift();
            this.trendData.quality.shift();
        }

        if (this.trendChart) this.trendChart.update('none');
    }

    reset() {
        this.yieldData = { labels: [], yields: [], collected: [], flameSizes: [] };
        this.trendData = { labels: [], efficiency: [], quality: [] };
        if (this.yieldChart) this.yieldChart.update();
        if (this.trendChart) this.trendChart.update();
    }
}

class TungOilInkSimulation {
    constructor() {
        this.canvas = document.getElementById('simulationCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.isRunning = false;
        this.animationId = null;
        this.lastTime = 0;
        this.processParamId = null;
        this.lastChartUpdate = 0;

        this.lamp = { x: this.canvas.width / 2, y: this.canvas.height - 100, width: 80, height: 60 };
        this.hood = { x: this.canvas.width / 2, width: 180, height: 80 };

        this.engine = new CombustionEngine();
        this.generator = new SootGenerator(this.lamp);
        this.capture = new CaptureHood(this.hood, this.canvas);
        this.charts = new ChartManager();

        this.flameParticles = [];
        this.collectedSootLayer = [];

        this.init();
    }

    init() {
        this.setupEventListeners();
        this.charts.initCharts();
        this.loadSnapshots();
        this.drawStaticScene();
    }

    setupEventListeners() {
        document.getElementById('flameSize').addEventListener('input', (e) => {
            this.engine.setFlameSize(parseInt(e.target.value));
            document.getElementById('flameValue').textContent = this.engine.flameSize;
        });
        document.getElementById('temperature').addEventListener('input', (e) => {
            this.engine.setTemperature(parseInt(e.target.value));
            document.getElementById('tempValue').textContent = this.engine.temperature;
        });
        document.getElementById('hoodHeight').addEventListener('input', (e) => {
            this.capture.setHoodHeight(parseInt(e.target.value));
            document.getElementById('hoodValue').textContent = this.capture.hoodHeight;
        });
        document.getElementById('startBtn').addEventListener('click', () => this.start());
        document.getElementById('pauseBtn').addEventListener('click', () => this.pause());
        document.getElementById('resetBtn').addEventListener('click', () => this.reset());
        document.getElementById('saveBtn').addEventListener('click', () => this.saveSnapshot());
    }

    generateFlameParticles() {
        const flameCount = Math.floor(this.engine.flameSize / 5);
        if (this.flameParticles.length < flameCount) {
            for (let i = 0; i < 3; i++) {
                this.flameParticles.push({
                    x: this.lamp.x + (Math.random() - 0.5) * 20,
                    y: this.lamp.y - 30,
                    vx: (Math.random() - 0.5) * 0.3,
                    vy: -1 - Math.random() * 2,
                    size: 3 + Math.random() * 5,
                    alpha: 0.8,
                    life: 30 + Math.random() * 20,
                    hue: 30 + Math.random() * 20
                });
            }
        }
    }

    updateFlameParticles() {
        for (let i = this.flameParticles.length - 1; i >= 0; i--) {
            const p = this.flameParticles[i];
            p.x += p.vx;
            p.y += p.vy;
            p.vy -= 0.02;
            p.life--;
            p.alpha = Math.max(0, p.life / 50);
            if (p.life <= 0 || p.y < this.lamp.y - 60 - this.engine.flameSize / 2) {
                this.flameParticles.splice(i, 1);
            }
        }
    }

    drawLamp() {
        const ctx = this.ctx;
        const { x, y, width, height } = this.lamp;
        ctx.fillStyle = '#4a3728';
        ctx.beginPath();
        ctx.moveTo(x - width / 2, y);
        ctx.quadraticCurveTo(x - width / 2 - 10, y + height / 2, x - width / 3, y + height);
        ctx.lineTo(x + width / 3, y + height);
        ctx.quadraticCurveTo(x + width / 2 + 10, y + height / 2, x + width / 2, y);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#2d1f14';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#2d1f14';
        ctx.beginPath();
        ctx.ellipse(x, y, width / 2, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        const oilGradient = ctx.createLinearGradient(x - width / 3, y, x + width / 3, y);
        oilGradient.addColorStop(0, '#c9a227');
        oilGradient.addColorStop(0.5, '#e8c85e');
        oilGradient.addColorStop(1, '#c9a227');
        ctx.fillStyle = oilGradient;
        ctx.beginPath();
        ctx.ellipse(x, y, width / 3, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#1a1a1a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x, y - 5);
        ctx.lineTo(x, y - 25);
        ctx.stroke();
        ctx.fillStyle = '#6b7280';
        ctx.beginPath();
        ctx.arc(x, y - 27, 4, 0, Math.PI * 2);
        ctx.fill();
    }

    drawFlame() {
        const ctx = this.ctx;
        const { x, y } = this.lamp;
        const flameHeight = 30 + this.engine.flameSize * 0.5;

        this.flameParticles.forEach(p => {
            const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size);
            g.addColorStop(0, `hsla(${p.hue}, 100%, 70%, ${p.alpha})`);
            g.addColorStop(0.5, `hsla(${p.hue - 10}, 100%, 50%, ${p.alpha * 0.5})`);
            g.addColorStop(1, 'hsla(0, 100%, 50%, 0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
        });

        const mg = ctx.createRadialGradient(x, y - flameHeight / 2, 0, x, y - flameHeight / 2, flameHeight / 2);
        mg.addColorStop(0, 'rgba(255, 255, 200, 0.9)');
        mg.addColorStop(0.3, 'rgba(255, 200, 50, 0.7)');
        mg.addColorStop(0.6, 'rgba(255, 100, 30, 0.4)');
        mg.addColorStop(1, 'rgba(255, 50, 0, 0)');
        ctx.fillStyle = mg;
        ctx.beginPath();
        const flicker = Math.sin(Date.now() / 100) * 3;
        ctx.moveTo(x - 15, y - 20);
        ctx.quadraticCurveTo(x - 20 - this.engine.flameSize / 10 + flicker, y - flameHeight / 2, x, y - flameHeight + flicker * 0.5);
        ctx.quadraticCurveTo(x + 20 + this.engine.flameSize / 10 - flicker, y - flameHeight / 2, x + 15, y - 20);
        ctx.closePath();
        ctx.fill();

        const ig = this.engine.flameSize / 100;
        const gg = ctx.createRadialGradient(x, y - 30, 0, x, y - 30, 150);
        gg.addColorStop(0, `rgba(255, 150, 50, ${0.3 * ig})`);
        gg.addColorStop(1, 'rgba(255, 100, 0, 0)');
        ctx.fillStyle = gg;
        ctx.beginPath();
        ctx.arc(x, y - 30, 150, 0, Math.PI * 2);
        ctx.fill();
    }

    drawHood() {
        const ctx = this.ctx;
        const { x, width, height } = this.hood;
        const y = this.canvas.height - this.capture.hoodHeight;

        const woodGradient = ctx.createLinearGradient(x - width / 2, y - height, x + width / 2, y);
        woodGradient.addColorStop(0, '#5c4033');
        woodGradient.addColorStop(0.5, '#6b4423');
        woodGradient.addColorStop(1, '#4a3728');
        ctx.fillStyle = woodGradient;
        ctx.beginPath();
        ctx.moveTo(x - width / 2 - 20, y);
        ctx.lineTo(x - width / 2, y - height);
        ctx.lineTo(x + width / 2, y - height);
        ctx.lineTo(x + width / 2 + 20, y);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#2d1f14';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#3d2817';
        ctx.beginPath();
        ctx.moveTo(x - width / 2, y - height);
        ctx.lineTo(x - width / 2 + 10, y - height - 10);
        ctx.lineTo(x + width / 2 - 10, y - height - 10);
        ctx.lineTo(x + width / 2, y - height);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#8b7355';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - width / 2 - 15, y + 5);
        ctx.lineTo(x - width / 2 - 15, y - height - 15);
        ctx.moveTo(x + width / 2 + 15, y + 5);
        ctx.lineTo(x + width / 2 + 15, y - height - 15);
        ctx.stroke();

        const sootLayerHeight = Math.min(30, this.capture.collectedParticles.length * 0.05);
        if (sootLayerHeight > 0) {
            const sootGradient = ctx.createLinearGradient(x, y - height - sootLayerHeight, x, y - height + 5);
            sootGradient.addColorStop(0, 'rgba(10, 10, 10, 0.95)');
            sootGradient.addColorStop(1, 'rgba(30, 30, 30, 0.8)');
            ctx.fillStyle = sootGradient;
            ctx.beginPath();
            ctx.moveTo(x - width / 2 + 5, y - height);
            ctx.quadraticCurveTo(x, y - height - sootLayerHeight, x + width / 2 - 5, y - height);
            ctx.lineTo(x + width / 2 - 10, y - height + 3);
            ctx.lineTo(x - width / 2 + 10, y - height + 3);
            ctx.closePath();
            ctx.fill();

            if (this.capture.collectedParticles.length > 20) {
                ctx.fillStyle = 'rgba(50, 50, 50, 0.6)';
                for (let i = 0; i < Math.min(this.capture.collectedParticles.length, 50); i++) {
                    const p = this.capture.collectedParticles[i];
                    const layerY = y - height - (sootLayerHeight * (i / 50));
                    ctx.beginPath();
                    ctx.arc(p.x, layerY + (Math.random() - 0.5) * 5, Math.max(0.5, p.size * 1.5), 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        }

        ctx.fillStyle = '#d4a574';
        ctx.font = 'bold 12px "Microsoft YaHei"';
        ctx.textAlign = 'center';
        ctx.fillText(`烟收集罩 (${this.capture.hoodHeight}px)`, x, y - height - 25);
        ctx.fillStyle = '#9ca3af';
        ctx.font = '10px "Microsoft YaHei"';
        ctx.fillText(`效率: ${this.capture.efficiency.toFixed(1)}%`, x, y - height - 10);
    }

    drawSootParticles() {
        const ctx = this.ctx;
        this.generator.particles.forEach(p => {
            const s = p.size * 12;
            const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, s);
            g.addColorStop(0, `rgba(40, 40, 40, ${p.alpha})`);
            g.addColorStop(0.5, `rgba(25, 25, 25, ${p.alpha * 0.7})`);
            g.addColorStop(1, 'rgba(10, 10, 10, 0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(p.x, p.y, s, 0, Math.PI * 2);
            ctx.fill();
        });
        this.capture.escapedParticles.forEach(p => {
            const s = p.size * 12;
            const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, s);
            g.addColorStop(0, `rgba(180, 80, 80, ${p.alpha * 0.7})`);
            g.addColorStop(0.5, `rgba(150, 60, 60, ${p.alpha * 0.5})`);
            g.addColorStop(1, 'rgba(80, 30, 30, 0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(p.x, p.y, s, 0, Math.PI * 2);
            ctx.fill();
        });
    }

    drawDistributionChart() {
        const ctx = this.ctx;
        const dist = this.engine.sizeDistribution;
        const chartX = 20;
        const chartY = 20;
        const chartW = 180;
        const chartH = 70;
        const barW = chartW / dist.length - 4;

        ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
        ctx.beginPath();
        ctx.roundRect(chartX - 5, chartY - 5, chartW + 10, chartH + 30, 8);
        ctx.fill();
        ctx.strokeStyle = '#5c4033';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = '#d4a574';
        ctx.font = 'bold 11px "Microsoft YaHei"';
        ctx.textAlign = 'left';
        ctx.fillText('粒度分布', chartX, chartY + 8);

        const maxCount = Math.max(1, ...dist.map(b => b.count));
        dist.forEach((bin, i) => {
            const bx = chartX + i * (barW + 4) + 2;
            const by = chartY + 15;
            const bh = (bin.count / maxCount) * (chartH - 20);

            const g = ctx.createLinearGradient(bx, by + chartH - 20 - bh, bx, by + chartH - 20);
            g.addColorStop(0, bin.count / maxCount > 0.6 ? '#ef4444' : bin.count / maxCount > 0.3 ? '#fbbf24' : '#10b981');
            g.addColorStop(1, '#92400e');
            ctx.fillStyle = g;
            ctx.fillRect(bx, by + chartH - 20 - bh, barW, bh);

            ctx.fillStyle = '#9ca3af';
            ctx.font = '9px "Microsoft YaHei"';
            ctx.textAlign = 'center';
            ctx.fillText(`${bin.ratio || 0}%`, bx + barW / 2, by + chartH - 25 - bh);
        });

        ctx.fillStyle = '#9ca3af';
        ctx.font = '8px "Microsoft YaHei"';
        ctx.textAlign = 'center';
        dist.forEach((bin, i) => {
            const bx = chartX + i * (barW + 4) + barW / 2 + 2;
            ctx.fillText(bin.label.replace('μm', ''), bx, chartY + chartH + 12);
        });
    }

    drawStaticScene() {
        const ctx = this.ctx;
        ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        const bg = ctx.createLinearGradient(0, 0, 0, this.canvas.height);
        bg.addColorStop(0, '#0a0a0f');
        bg.addColorStop(0.5, '#12121a');
        bg.addColorStop(1, '#1a1a2e');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        ctx.fillStyle = '#2d2d3a';
        ctx.fillRect(0, this.canvas.height - 40, this.canvas.width, 40);
        ctx.strokeStyle = '#3d3d4a';
        ctx.lineWidth = 1;
        for (let i = 0; i < this.canvas.width; i += 50) {
            ctx.beginPath();
            ctx.moveTo(i, this.canvas.height - 40);
            ctx.lineTo(i, this.canvas.height);
            ctx.stroke();
        }
        this.drawLamp();
        this.drawHood();
    }

    updateDisplay() {
        document.getElementById('sootYield').textContent = this.engine.sootYield.toFixed(2);
        document.getElementById('particleSize').textContent = (this.engine.avgParticleSize * 100).toFixed(2);
        document.getElementById('particleCount').textContent = this.generator.particles.length;
        document.getElementById('efficiency').textContent = this.capture.efficiency.toFixed(1);
        document.getElementById('collectedSoot').textContent = this.capture.collectedSoot.toFixed(2);
        document.getElementById('escapedSoot').textContent = this.capture.escapedSoot.toFixed(2);

        const inkType = this.engine.classifyInkType();
        const qualityScore = this.engine.calculateQualityScore(
            this.capture.efficiency, this.capture.collectedSoot, this.capture.escapedSoot
        );

        document.getElementById('inkType').textContent = `${inkType.name} (${inkType.quality})`;
        document.getElementById('qualityScore').textContent = qualityScore.toFixed(1);

        const qualityEl = document.getElementById('qualityScore');
        if (qualityScore >= 80) qualityEl.style.color = '#10b981';
        else if (qualityScore >= 60) qualityEl.style.color = '#fbbf24';
        else qualityEl.style.color = '#ef4444';
    }

    animate(currentTime) {
        if (!this.isRunning) return;
        const deltaTime = currentTime - this.lastTime;
        this.lastTime = currentTime;

        this.engine.update();
        this.capture.calcEfficiency(this.engine.temperature);
        this.generator.generate(this.engine, deltaTime);
        this.generateFlameParticles();
        this.capture.processParticles(this.generator);
        this.capture.updateEscaped();
        this.updateFlameParticles();

        this.drawStaticScene();
        this.drawFlame();
        this.drawSootParticles();
        this.drawDistributionChart();
        this.updateDisplay();

        if (currentTime - this.lastChartUpdate > 2000) {
            this.lastChartUpdate = currentTime;
            this.charts.addYieldPoint(this.engine.sootYield, this.capture.collectedSoot, this.engine.flameSize);
            const quality = this.engine.calculateQualityScore(
                this.capture.efficiency, this.capture.collectedSoot, this.capture.escapedSoot
            );
            this.charts.addTrendPoint(this.capture.efficiency, quality);
        }

        this.animationId = requestAnimationFrame((t) => this.animate(t));
    }

    start() {
        if (this.isRunning) return;
        this.isRunning = true;
        this.lastTime = performance.now();
        this.lastChartUpdate = 0;
        this.animate(this.lastTime);

        fetch('/api/craft/params', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                flame_size: this.engine.flameSize,
                hood_height: this.capture.hoodHeight,
                temperature: this.engine.temperature
            })
        })
        .then(res => res.json())
        .then(d => { this.processParamId = d.id; })
        .catch(e => console.error('保存工艺参数失败:', e));
    }

    pause() {
        this.isRunning = false;
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
            this.animationId = null;
        }
    }

    reset() {
        this.pause();
        this.engine.reset();
        this.generator.reset();
        this.capture.reset();
        this.charts.reset();
        this.flameParticles = [];
        this.drawStaticScene();
        this.updateDisplay();
        document.getElementById('inkType').textContent = '-';
        document.getElementById('qualityScore').textContent = '-';
    }

    async saveSnapshot() {
        const engineData = this.engine.getSnapshotData();
        const captureData = this.capture.getSnapshotData();
        const liveDist = this.generator.computeDistribution(this.capture.collectedParticles);
        const inkType = this.engine.classifyInkType();
        const qualityScore = this.engine.calculateQualityScore(
            this.capture.efficiency, this.capture.collectedSoot, this.capture.escapedSoot
        );

        const snapshot = {
            process_param_id: this.processParamId,
            soot_yield: engineData.soot_yield,
            avg_particle_size: engineData.avg_particle_size,
            combustion_rate: engineData.combustion_rate,
            flame_size: engineData.flame_size,
            temperature: engineData.temperature,
            particle_count: this.generator.particles.length + captureData.collected_particle_count,
            collected_soot: captureData.collected_soot,
            escaped_soot: captureData.escaped_soot,
            efficiency: captureData.efficiency,
            hood_height: captureData.hood_height,
            size_distribution: liveDist,
            active_particle_count: this.generator.particles.length,
            collected_particle_count: captureData.collected_particle_count,
            ink_type: inkType.name,
            ink_quality: inkType.quality,
            quality_score: qualityScore
        };

        try {
            await fetch('/api/snapshots', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(snapshot)
            });
            this.loadSnapshots();
        } catch (error) {
            console.error('保存快照失败:', error);
        }
    }

    async loadSnapshots() {
        try {
            const res = await fetch('/api/snapshots/all');
            const snapshots = await res.json();
            const listEl = document.getElementById('snapshotList');
            if (snapshots.length === 0) {
                listEl.innerHTML = '<p class="empty">暂无快照记录</p>';
                return;
            }
            listEl.innerHTML = snapshots.slice(0, 10).map(s => {
                const distHtml = s.size_distribution && s.size_distribution.length > 0
                    ? '<div class="dist-bars">' + s.size_distribution.map(b =>
                        `<span class="dist-bar" title="${b.label}: ${b.count}颗, ${b.mass}mg, ${b.ratio || 0}%"><span class="dist-fill" style="height:${Math.min(100, b.count * 5)}%"></span></span>`
                      ).join('') + '</div>'
                    : '';
                const qualityColor = (s.quality_score || 0) >= 80 ? '#10b981' : (s.quality_score || 0) >= 60 ? '#fbbf24' : '#ef4444';
                return `
                <div class="snapshot-item">
                    <div class="snapshot-header">
                        <span class="time">${new Date(s.timestamp).toLocaleString()}</span>
                        <span class="ink-badge" style="background:${qualityColor}">${s.ink_type || '未知'}</span>
                    </div>
                    <div class="stats">
                        <span class="stat">灯焰: <span>${s.flame_size || '-'}</span></span>
                        <span class="stat">产量: <span>${s.soot_yield.toFixed(2)}</span></span>
                        <span class="stat">收集: <span>${s.collected_soot.toFixed(2)}</span></span>
                        <span class="stat">品质: <span style="color:${qualityColor}">${(s.quality_score || 0).toFixed(1)}</span></span>
                    </div>
                    ${distHtml}
                </div>
            `}).join('');
        } catch (error) {
            console.error('加载快照失败:', error);
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new TungOilInkSimulation();
});
