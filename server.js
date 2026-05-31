const express = require('express');
const cors = require('cors');
const path = require('path');

const Database = require('./db/database');
const inkTypesRouter = require('./routes/inkTypes');
const craftRouter = require('./routes/craft');
const snapshotsRouter = require('./routes/snapshots');
const analysisRouter = require('./routes/analysis');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());
app.use(express.static('public', { etag: false, maxAge: 0 }));

const db = new Database(path.join(__dirname, 'ink_simulation_data.json'));
app.set('db', db);

app.use('/api/ink-types', inkTypesRouter);
app.use('/api/craft', craftRouter);
app.use('/api/snapshots', snapshotsRouter);
app.use('/api/analysis', analysisRouter);

app.get('/api/health', (req, res) => {
    res.json({
        status: 'running',
        timestamp: new Date().toISOString(),
        stats: db.getStats()
    });
});

app.use((err, req, res, next) => {
    console.error('服务器错误:', err);
    res.status(err.status || 500).json({
        error: err.message || '服务器内部错误',
        ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
    });
});

app.use((req, res) => {
    res.status(404).json({ error: 'API路由不存在' });
});

app.listen(PORT, () => {
    console.log(`========================================`);
    console.log(`  文房制墨烟炱模拟系统`);
    console.log(`========================================`);
    console.log(`  服务器运行在: http://localhost:${PORT}`);
    console.log(`  API文档:`);
    console.log(`    - GET  /api/health                 - 健康检查`);
    console.log(`    - GET  /api/ink-types              - 墨品列表`);
    console.log(`    - GET  /api/craft/params/latest    - 最新工艺参数`);
    console.log(`    - POST /api/craft/params           - 保存工艺参数`);
    console.log(`    - GET  /api/snapshots              - 快照列表`);
    console.log(`    - POST /api/snapshots              - 创建快照`);
    console.log(`    - GET  /api/analysis/yield-curve   - 产量曲线`);
    console.log(`    - GET  /api/analysis/trend         - 质量趋势`);
    console.log(`    - GET  /api/analysis/compare/*     - 参数对比`);
    console.log(`========================================`);
});
