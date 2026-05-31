const fs = require('fs');
const path = require('path');

class Database {
    constructor(dbFile = path.join(__dirname, 'ink_simulation.db.json')) {
        this.dbFile = dbFile;
        this.data = this._load();
    }

    _load() {
        try {
            if (fs.existsSync(this.dbFile)) {
                return JSON.parse(fs.readFileSync(this.dbFile, 'utf8'));
            }
        } catch (e) {
            console.log('创建新数据库');
        }
        return this._initSchema();
    }

    _initSchema() {
        return {
            ink_types: [
                { id: 1, name: '松烟墨', description: '松脂燃烧取烟，质细色淡', min_size: 0.02, max_size: 0.08, quality: '上品' },
                { id: 2, name: '油烟墨', description: '桐油燃烧取烟，质重色浓', min_size: 0.08, max_size: 0.15, quality: '中品' },
                { id: 3, name: '漆烟墨', description: '漆油合烧，质密光亮', min_size: 0.05, max_size: 0.12, quality: '精品' },
                { id: 4, name: '全烟墨', description: '合烟为上，颗粒均匀', min_size: 0.05, max_size: 0.10, quality: '极品' }
            ],
            craft_records: [],
            snapshots: [],
            analysis_results: []
        };
    }

    _save() {
        fs.writeFileSync(this.dbFile, JSON.stringify(this.data, null, 2), 'utf8');
    }

    getInkTypes() {
        return this.data.ink_types;
    }

    getInkTypeById(id) {
        return this.data.ink_types.find(t => t.id === id);
    }

    insert(table, record) {
        if (!this.data[table]) {
            throw new Error(`表 ${table} 不存在`);
        }
        const newRecord = {
            ...record,
            id: Date.now(),
            created_at: new Date().toISOString()
        };
        this.data[table].push(newRecord);
        this._save();
        return newRecord;
    }

    findAll(table, options = {}) {
        if (!this.data[table]) {
            throw new Error(`表 ${table} 不存在`);
        }
        let result = [...this.data[table]];
        
        if (options.sortBy) {
            result.sort((a, b) => new Date(b[options.sortBy]) - new Date(a[options.sortBy]));
        }
        
        if (options.limit) {
            result = result.slice(0, options.limit);
        }
        
        if (options.filter) {
            result = result.filter(options.filter);
        }
        
        return result;
    }

    findOne(table, filter) {
        if (!this.data[table]) {
            throw new Error(`表 ${table} 不存在`);
        }
        return this.data[table].find(filter);
    }

    delete(table, id) {
        if (!this.data[table]) {
            throw new Error(`表 ${table} 不存在`);
        }
        const initialLength = this.data[table].length;
        this.data[table] = this.data[table].filter(r => r.id !== id);
        if (this.data[table].length < initialLength) {
            this._save();
            return true;
        }
        return false;
    }

    aggregate(table, pipeline) {
        let data = [...this.data[table]];
        for (const stage of pipeline) {
            if (stage.$match) {
                data = data.filter(stage.$match);
            } else if (stage.$group) {
                const groups = {};
                data.forEach(item => {
                    const key = typeof stage.$group._id === 'function' 
                        ? stage.$group._id(item) 
                        : item[stage.$group._id];
                    if (!groups[key]) groups[key] = [];
                    groups[key].push(item);
                });
                data = Object.entries(groups).map(([key, items]) => {
                    const result = { _id: key };
                    for (const [field, expr] of Object.entries(stage.$group)) {
                        if (field === '_id') continue;
                        if (expr.$avg) {
                            result[field] = items.reduce((s, i) => s + i[expr.$avg], 0) / items.length;
                        } else if (expr.$sum) {
                            result[field] = items.reduce((s, i) => s + i[expr.$sum], 0);
                        } else if (expr.$count) {
                            result[field] = items.length;
                        } else if (expr.$first) {
                            result[field] = items[0]?.[expr.$first];
                        }
                    }
                    return result;
                });
            } else if (stage.$sort) {
                const [[key, order]] = Object.entries(stage.$sort);
                data.sort((a, b) => (a[key] - b[key]) * order);
            } else if (stage.$limit) {
                data = data.slice(0, stage.$limit);
            }
        }
        return data;
    }

    getStats() {
        return {
            ink_types: this.data.ink_types.length,
            craft_records: this.data.craft_records.length,
            snapshots: this.data.snapshots.length,
            analysis_results: this.data.analysis_results.length,
            total_collected_soot: this.data.snapshots.reduce((s, r) => s + (r.collected_soot || 0), 0),
            total_escaped_soot: this.data.snapshots.reduce((s, r) => s + (r.escaped_soot || 0), 0),
            avg_efficiency: this.data.snapshots.length > 0 
                ? this.data.snapshots.reduce((s, r) => s + (r.efficiency || 0), 0) / this.data.snapshots.length 
                : 0
        };
    }
}

module.exports = Database;
