const express = require('express');
const router = express.Router();
const { asyncHandler, validateSnapshot, formatNumber } = require('../utils/helpers');
const InkAnalysis = require('../models/InkAnalysis');

router.get('/', asyncHandler(async (req, res) => {
    const limit = parseInt(req.query.limit) || 50;
    const snapshots = req.app.get('db').findAll('snapshots', {
        sortBy: 'timestamp',
        limit
    });
    res.json(snapshots);
}));

router.get('/all', asyncHandler(async (req, res) => {
    const limit = parseInt(req.query.limit) || 100;
    const db = req.app.get('db');
    const snapshots = db.findAll('snapshots', {
        sortBy: 'timestamp',
        limit
    }).map(s => {
        const rec = db.findOne('craft_records', r => r.id === s.process_param_id);
        return {
            ...s,
            flame_size: s.flame_size || rec?.flame_size,
            hood_height: s.hood_height || rec?.hood_height,
            temperature: s.temperature || rec?.temperature
        };
    });
    res.json(snapshots);
}));

router.get('/by-flame', asyncHandler(async (req, res) => {
    const flameSize = parseInt(req.query.flame_size);
    if (isNaN(flameSize)) {
        return res.status(400).json({ error: '需要提供 flame_size 参数' });
    }
    const range = parseInt(req.query.range) || 10;
    const snapshots = req.app.get('db').findAll('snapshots', {
        filter: s => s.flame_size >= flameSize - range && s.flame_size <= flameSize + range,
        sortBy: 'timestamp',
        limit: 20
    });
    res.json(snapshots);
}));

router.post('/', asyncHandler(async (req, res) => {
    const validation = validateSnapshot(req.body);
    if (!validation.valid) {
        return res.status(400).json({ error: validation.message });
    }

    const {
        process_param_id, soot_yield, avg_particle_size,
        combustion_rate, flame_size, temperature,
        particle_count, collected_soot, escaped_soot,
        efficiency, hood_height,
        size_distribution, active_particle_count, collected_particle_count
    } = req.body;

    const inkType = InkAnalysis.classifyInkType(avg_particle_size, size_distribution);
    const qualityScore = InkAnalysis.calculateQualityScore(req.body);

    const snapshot = req.app.get('db').insert('snapshots', {
        process_param_id,
        soot_yield: formatNumber(soot_yield),
        avg_particle_size: formatNumber(avg_particle_size, 4),
        combustion_rate: formatNumber(combustion_rate || 0),
        flame_size: flame_size || 0,
        temperature: temperature || 0,
        particle_count: particle_count || 0,
        collected_soot: formatNumber(collected_soot),
        escaped_soot: formatNumber(escaped_soot || 0),
        efficiency: formatNumber(efficiency || 0, 1),
        hood_height: hood_height || 0,
        size_distribution: size_distribution || [],
        active_particle_count: active_particle_count || 0,
        collected_particle_count: collected_particle_count || 0,
        ink_type: inkType.name,
        ink_quality: inkType.quality,
        quality_score: formatNumber(qualityScore, 1)
    });

    res.json({
        id: snapshot.id,
        timestamp: snapshot.timestamp,
        size_distribution: snapshot.size_distribution,
        flame_size: snapshot.flame_size,
        ink_type: snapshot.ink_type,
        ink_quality: snapshot.ink_quality,
        quality_score: snapshot.quality_score
    });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
    const success = req.app.get('db').delete('snapshots', parseInt(req.params.id));
    if (!success) {
        return res.status(404).json({ error: '快照不存在' });
    }
    res.json({ success: true });
}));

module.exports = router;
