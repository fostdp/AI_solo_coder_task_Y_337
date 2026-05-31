class InkAnalysis {
    static classifyInkType(avgParticleSize, sizeDistribution) {
        const types = [
            { id: 1, name: '松烟墨', min: 0, max: 0.08, quality: '上品' },
            { id: 2, name: '油烟墨', min: 0.08, max: 0.15, quality: '中品' },
            { id: 3, name: '漆烟墨', min: 0.05, max: 0.12, quality: '精品' },
            { id: 4, name: '全烟墨', min: 0.05, max: 0.10, quality: '极品' }
        ];

        let bestMatch = null;
        let bestScore = 0;

        types.forEach(type => {
            if (avgParticleSize >= type.min && avgParticleSize < type.max) {
                let score = 1;
                if (sizeDistribution) {
                    const inRange = sizeDistribution.filter(b => {
                        const binAvg = (parseFloat(b.label) || 0) / 100;
                        return binAvg >= type.min && binAvg < type.max;
                    }).reduce((s, b) => s + b.ratio, 0);
                    score = inRange / 100;
                }
                if (score > bestScore) {
                    bestScore = score;
                    bestMatch = type;
                }
            }
        });

        return bestMatch || { id: 0, name: '未知墨品', quality: '待鉴定' };
    }

    static calculateQualityScore(snapshot) {
        let score = 100;
        
        if (snapshot.efficiency) {
            score -= Math.max(0, (85 - snapshot.efficiency) * 0.5);
        }
        
        if (snapshot.escaped_soot && snapshot.collected_soot) {
            const escapeRatio = snapshot.escaped_soot / (snapshot.collected_soot + snapshot.escaped_soot);
            score -= escapeRatio * 50;
        }
        
        if (snapshot.size_distribution) {
            const smallRatio = snapshot.size_distribution
                .filter(b => b.label.includes('0-5') || b.label.includes('5-10'))
                .reduce((s, b) => s + b.ratio, 0);
            score += Math.min(10, smallRatio * 0.1);
        }

        return Math.max(0, Math.min(100, score));
    }

    static generateYieldCurve(snapshots, timeWindow = 60) {
        const now = Date.now();
        const windowMs = timeWindow * 1000;
        
        const dataPoints = snapshots
            .filter(s => now - new Date(s.timestamp).getTime() < windowMs)
            .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp))
            .map(s => ({
                time: new Date(s.timestamp).toLocaleTimeString(),
                yield: s.soot_yield,
                collected: s.collected_soot,
                flameSize: s.flame_size,
                efficiency: s.efficiency
            }));

        return {
            labels: dataPoints.map(d => d.time),
            yields: dataPoints.map(d => d.yield),
            collected: dataPoints.map(d => d.collected),
            flameSizes: dataPoints.map(d => d.flameSize),
            efficiencies: dataPoints.map(d => d.efficiency),
            avgYield: dataPoints.length > 0 
                ? dataPoints.reduce((s, d) => s + d.yield, 0) / dataPoints.length 
                : 0,
            totalCollected: dataPoints.length > 0 
                ? Math.max(...dataPoints.map(d => d.collected))
                : 0
        };
    }

    static compareParameters(snapshots, paramName, valueRanges) {
        return valueRanges.map(range => {
            const filtered = snapshots.filter(s => {
                const val = s[paramName];
                return val >= range.min && val < range.max;
            });
            
            return {
                range: `${range.min}-${range.max}`,
                count: filtered.length,
                avgYield: filtered.length > 0 
                    ? filtered.reduce((s, f) => s + f.soot_yield, 0) / filtered.length 
                    : 0,
                avgEfficiency: filtered.length > 0
                    ? filtered.reduce((s, f) => s + f.efficiency, 0) / filtered.length
                    : 0,
                avgSize: filtered.length > 0
                    ? filtered.reduce((s, f) => s + f.avg_particle_size, 0) / filtered.length
                    : 0,
                avgCollected: filtered.length > 0
                    ? filtered.reduce((s, f) => s + f.collected_soot, 0) / filtered.length
                    : 0
            };
        });
    }
}

module.exports = InkAnalysis;
