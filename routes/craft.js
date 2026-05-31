const express = require('express');
const router = express.Router();
const { asyncHandler, validateSnapshot } = require('../utils/helpers');

router.get('/params/latest', asyncHandler(async (req, res) => {
    const param = req.app.get('db').findAll('craft_records', {
        sortBy: 'created_at',
        limit: 1
    })[0];
    res.json(param || { flame_size: 50, hood_height: 150, temperature: 800 });
}));

router.post('/params', asyncHandler(async (req, res) => {
    const { flame_size, hood_height, temperature } = req.body;
    const param = req.app.get('db').insert('craft_records', {
        flame_size,
        hood_height,
        temperature
    });
    res.json(param);
}));

router.get('/params', asyncHandler(async (req, res) => {
    const limit = parseInt(req.query.limit) || 20;
    const params = req.app.get('db').findAll('craft_records', {
        sortBy: 'created_at',
        limit
    });
    res.json(params);
}));

module.exports = router;
