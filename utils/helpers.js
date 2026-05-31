const helpers = {
    formatNumber(num, decimals = 2) {
        return parseFloat(num.toFixed(decimals));
    },

    calculateAvg(arr, field) {
        if (arr.length === 0) return 0;
        return arr.reduce((sum, item) => sum + (field ? item[field] : item), 0) / arr.length;
    },

    clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
    },

    lerp(start, end, t) {
        return start + (end - start) * t;
    },

    normalizeDistribution(distribution) {
        const total = distribution.reduce((sum, bin) => sum + bin.count, 0);
        if (total === 0) return distribution.map(b => ({ ...b, ratio: 0 }));
        return distribution.map(b => ({
            ...b,
            ratio: parseFloat(((b.count / total) * 100).toFixed(1))
        }));
    },

    generateId() {
        return Date.now().toString(36) + Math.random().toString(36).substr(2);
    },

    getTimeAgo(timestamp) {
        const diff = Date.now() - new Date(timestamp).getTime();
        const seconds = Math.floor(diff / 1000);
        const minutes = Math.floor(seconds / 60);
        const hours = Math.floor(minutes / 60);
        
        if (hours > 0) return `${hours}小时前`;
        if (minutes > 0) return `${minutes}分钟前`;
        return `${seconds}秒前`;
    },

    validateSnapshot(data) {
        const required = ['soot_yield', 'avg_particle_size', 'collected_soot', 'flame_size'];
        const missing = required.filter(field => data[field] === undefined);
        if (missing.length > 0) {
            return { valid: false, message: `缺少必需字段: ${missing.join(', ')}` };
        }
        
        if (typeof data.soot_yield !== 'number' || data.soot_yield < 0) {
            return { valid: false, message: '烟炱产量必须为正数' };
        }
        
        if (typeof data.avg_particle_size !== 'number' || data.avg_particle_size < 0) {
            return { valid: false, message: '平均粒度必须为正数' };
        }
        
        return { valid: true };
    },

    asyncHandler(fn) {
        return (req, res, next) => {
            Promise.resolve(fn(req, res, next)).catch(next);
        };
    },

    createError(status, message) {
        const err = new Error(message);
        err.status = status;
        return err;
    }
};

module.exports = helpers;
