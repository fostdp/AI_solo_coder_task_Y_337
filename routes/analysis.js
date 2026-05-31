const express = require('express');
const router = express.Router();
const { asyncHandler, formatNumber } = require('../utils/helpers');
const InkAnalysis = require('../models/InkAnalysis');

router.get('/distribution/stats', asyncHandler(async (req, res) => {
    const db = req.app.get('db');
    const snapshots = db.findAll('snapshots', { sortBy: 'timestamp' });
    
    const byFlame = {};
    snapshots.forEach(s => {
        if (!s.flame_size || !s.size_distribution || s.size_distribution.length === 0) return;
        const key = Math.round(s.flame_size / 20) * 20;
        if (!byFlame[key]) byFlame[key] = [];
        byFlame[key].push(s);
    });

    const result = {};
    for (const [flame, snaps] of Object.entries(byFlame)) {
        const avgDist = snaps[0].size_distribution.map(b => ({ ...b, count: 0, mass: 0 }));
        snaps.forEach(s => {
            s.size_distribution.forEach((b, i) => {
                if (avgDist[i]) {
                    avgDist[i].count += b.count;
                    avgDist[i].mass += b.mass;
                }
            });
        });
        const totalCount = avgDist.reduce((s, b) => s + b.count, 0);
        avgDist.forEach(b => {
            b.count = Math.round(b.count / snaps.length);
            b.mass = formatNumber(b.mass / snaps.length, 4);
            b.ratio = totalCount > 0 ? formatNumber((b.count / totalCount) * 100, 1) : 0;
        });
        result[flame] = {
            sample_count: snaps.length,
            avg_soot_yield: formatNumber(snaps.reduce((s, x) => s + x.soot_yield, 0) / snaps.length, 2),
            avg_avg_particle_size: formatNumber(snaps.reduce((s, x) => s + x.avg_particle_size, 0) / snaps.length, 4),
            avg_collected_soot: formatNumber(snaps.reduce((s, x) => s + x.collected_soot, 0) / snaps.length, 2),
            avg_efficiency: formatNumber(snaps.reduce((s, x) => s + x.efficiency, 0) / snaps.length, 1),
            avg_quality_score: formatNumber(snaps.reduce((s, x) => s + (x.quality_score || 0), 0) / snaps.length, 1),
            dominant_ink_type: findDominantType(snaps),
            size_distribution: avgDist
        };
    }
    res.json(result);
}));

router.get('/yield-curve', asyncHandler(async (req, res) => {
    const timeWindow = parseInt(req.query.window) || 120;
    const db = req.app.get('db');
    const snapshots = db.findAll('snapshots', { sortBy: 'timestamp' });
    const curveData = InkAnalysis.generateYieldCurve(snapshots, timeWindow);
    
    res.json({
        time_window: timeWindow,
        data_points: curveData.labels.length,
        ...curveData
    });
}));

router.get('/compare/flame-size', asyncHandler(async (req, res) => {
    const db = req.app.get('db');
    const snapshots = db.findAll('snapshots', { sortBy: 'timestamp' });
    
    const ranges = [
        { min: 10, max: 30 },
        { min: 30, max: 50 },
        { min: 50, max: 70 },
        { min: 70, max: 90 },
        { min: 90, max: 110 }
    ];
    
    const comparison = InkAnalysis.compareParameters(snapshots, 'flame_size', ranges);
    res.json(comparison.map(c => ({
        ...c,
        avgYield: formatNumber(c.avgYield, 2),
        avgEfficiency: formatNumber(c.avgEfficiency, 1),
        avgSize: formatNumber(c.avgSize * 100, 2),
        avgCollected: formatNumber(c.avgCollected, 2)
    })));
}));

router.get('/compare/hood-height', asyncHandler(async (req, res) => {
    const db = req.app.get('db');
    const snapshots = db.findAll('snapshots', { sortBy: 'timestamp' });
    
    const ranges = [
        { min: 80, max: 120 },
        { min: 120, max: 160 },
        { min: 160, max: 200 },
        { min: 200, max: 250 },
        { min: 250, max: 300 }
    ];
    
    const comparison = InkAnalysis.compareParameters(snapshots, 'hood_height', ranges);
    res.json(comparison.map(c => ({
        ...c,
        avgYield: formatNumber(c.avgYield, 2),
        avgEfficiency: formatNumber(c.avgEfficiency, 1),
        avgSize: formatNumber(c.avgSize * 100, 2),
        avgCollected: formatNumber(c.avgCollected, 2)
    })));
}));

router.get('/quality/:id', asyncHandler(async (req, res) => {
    const db = req.app.get('db');
    const snapshot = db.findOne('snapshots', s => s.id === parseInt(req.params.id));
    if (!snapshot) {
        return res.status(404).json({ error: '快照不存在' });
    }
    
    const inkType = InkAnalysis.classifyInkType(snapshot.avg_particle_size, snapshot.size_distribution);
    const qualityScore = InkAnalysis.calculateQualityScore(snapshot);
    
    res.json({
        snapshot_id: snapshot.id,
        ink_type: inkType.name,
        ink_quality: inkType.quality,
        quality_score: formatNumber(qualityScore, 1),
        avg_particle_size: formatNumber(snapshot.avg_particle_size * 100, 2),
        soot_yield: formatNumber(snapshot.soot_yield, 2),
        efficiency: formatNumber(snapshot.efficiency, 1),
        collected_soot: formatNumber(snapshot.collected_soot, 2),
        escaped_soot: formatNumber(snapshot.escaped_soot || 0, 2),
        size_distribution: snapshot.size_distribution
    });
}));

router.get('/trend', asyncHandler(async (req, res) => {
    const db = req.app.get('db');
    const limit = parseInt(req.query.limit) || 30;
    const snapshots = db.findAll('snapshots', { sortBy: 'timestamp', limit });
    
    const trend = snapshots.map(s => ({
        timestamp: s.timestamp,
        flame_size: s.flame_size,
        soot_yield: formatNumber(s.soot_yield, 2),
        efficiency: formatNumber(s.efficiency, 1),
        quality_score: formatNumber(s.quality_score || 0, 1),
        ink_type: s.ink_type
    }));
    
    res.json({
        data_points: trend.length,
        avg_yield: formatNumber(trend.reduce((s, t) => s + t.soot_yield, 0) / trend.length, 2),
        avg_efficiency: formatNumber(trend.reduce((s, t) => s + t.efficiency, 0) / trend.length, 1),
        avg_quality: formatNumber(trend.reduce((s, t) => s + t.quality_score, 0) / trend.length, 1),
        trend
    });
}));

function findDominantType(snapshots) {
    const counts = {};
    snapshots.forEach(s => {
        const type = s.ink_type || '未知';
        counts[type] = (counts[type] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || '未知';
}

module.exports = router;
