const express = require('express');
const router = express.Router();
const { asyncHandler } = require('../utils/helpers');

router.get('/', asyncHandler(async (req, res) => {
    const types = req.app.get('db').getInkTypes();
    res.json(types);
}));

router.get('/:id', asyncHandler(async (req, res) => {
    const type = req.app.get('db').getInkTypeById(parseInt(req.params.id));
    if (!type) {
        return res.status(404).json({ error: '墨品不存在' });
    }
    res.json(type);
}));

module.exports = router;
