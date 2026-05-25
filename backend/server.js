const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const db = require('./database');
const { ADPCMCompressor, AudioStorage } = require('./lib/audio-compressor');

const app = express();
const PORT = 3001;
const audioStorage = new AudioStorage();

app.use(cors());
app.use(bodyParser.json({ limit: '50mb' }));
app.use(bodyParser.urlencoded({ extended: true }));

app.use((req, res, next) => {
    req.startTime = Date.now();
    next();
});

app.get('/api/params', (req, res) => {
    db.all('SELECT * FROM acoustic_params ORDER BY created_at DESC', [], (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json({
            success: true,
            data: rows,
            count: rows.length
        });
    });
});

app.post('/api/params', (req, res) => {
    const { name, vocal_cord_tension, airflow_speed, f1_frequency, f2_frequency, f3_frequency, sample_rate = 44100 } = req.body;
    const sql = `INSERT INTO acoustic_params (name, vocal_cord_tension, airflow_speed, f1_frequency, f2_frequency, f3_frequency, sample_rate)
                 VALUES (?, ?, ?, ?, ?, ?, ?)`;
    db.run(sql, [name, vocal_cord_tension, airflow_speed, f1_frequency, f2_frequency, f3_frequency, sample_rate], function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json({
            success: true,
            id: this.lastID,
            message: 'Parameter saved successfully'
        });
    });
});

app.get('/api/params/:id', (req, res) => {
    db.get('SELECT * FROM acoustic_params WHERE id = ?', [req.params.id], (err, row) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json({
            success: true,
            data: row
        });
    });
});

app.delete('/api/params/:id', (req, res) => {
    db.run('DELETE FROM acoustic_params WHERE id = ?', [req.params.id], function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json({
            success: true,
            message: 'Parameter deleted successfully'
        });
    });
});

app.get('/api/samples', (req, res) => {
    db.all(`SELECT s.id, s.name, s.duration, s.audio_format, s.compression_ratio,
                   s.sample_rate, s.original_length, s.compressed_size, s.created_at,
                   p.name as param_name
            FROM speech_samples s 
            LEFT JOIN acoustic_params p ON s.param_id = p.id 
            ORDER BY s.created_at DESC`, [], (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json({
            success: true,
            data: rows,
            count: rows.length
        });
    });
});

app.post('/api/samples', (req, res) => {
    const startTime = Date.now();
    const { name, param_id, audio_data, duration, sample_rate = 44100, compress = true } = req.body;
    
    try {
        const binaryString = Buffer.from(audio_data, 'base64').toString('binary');
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
            bytes[i] = binaryString.charCodeAt(i);
        }
        const float32Data = new Float32Array(bytes.buffer);
        
        let audioResult;
        if (compress) {
            audioResult = audioStorage.encodeAudio(float32Data);
        } else {
            audioResult = {
                data: audio_data,
                format: 'raw',
                originalLength: float32Data.length,
                compressedSize: bytes.length,
                ratio: '0.0'
            };
        }
        
        const sql = `INSERT INTO speech_samples 
            (name, param_id, audio_data, audio_format, duration, sample_rate, original_length, compressed_size, compression_ratio)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`;
        
        db.run(sql, [
            name, param_id, audioResult.data, audioResult.format, duration,
            sample_rate, audioResult.originalLength, audioResult.compressedSize, audioResult.ratio
        ], function(err) {
            if (err) {
                res.status(500).json({ error: err.message });
                return;
            }
            
            const processingTime = Date.now() - startTime;
            db.run(`INSERT INTO performance_metrics (metric_name, value, unit, sample_id)
                    VALUES (?, ?, ?, ?)`, ['audio_compression_time', processingTime, 'ms', this.lastID]);
            
            res.json({
                success: true,
                id: this.lastID,
                message: 'Sample saved successfully',
                compression: {
                    format: audioResult.format,
                    ratio: audioResult.ratio,
                    originalSize: audioResult.originalLength * 4,
                    compressedSize: audioResult.compressedSize,
                    processingTime: processingTime
                }
            });
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/samples/:id', (req, res) => {
    db.get('SELECT * FROM speech_samples WHERE id = ?', [req.params.id], (err, row) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        
        if (row && row.audio_format === 'adpcm' && row.audio_data) {
            try {
                const decompressed = audioStorage.decodeAudio(row.audio_data, row.original_length);
                row.audio_data = Buffer.from(decompressed.buffer).toString('base64');
                row.decompressed = true;
            } catch (e) {
                console.error('Decompression failed:', e.message);
            }
        }
        
        res.json({
            success: true,
            data: row
        });
    });
});

app.get('/api/samples/:id/download', (req, res) => {
    db.get('SELECT * FROM speech_samples WHERE id = ?', [req.params.id], async (err, row) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        
        if (!row) {
            res.status(404).json({ error: 'Sample not found' });
            return;
        }
        
        try {
            let float32Data;
            if (row.audio_format === 'adpcm') {
                float32Data = audioStorage.decodeAudio(row.audio_data, row.original_length);
            } else {
                const binaryString = Buffer.from(row.audio_data, 'base64').toString('binary');
                const bytes = new Uint8Array(binaryString.length);
                for (let i = 0; i < binaryString.length; i++) {
                    bytes[i] = binaryString.charCodeAt(i);
                }
                float32Data = new Float32Array(bytes.buffer);
            }
            
            const wavBase64 = audioStorage.encodeAudioToWAV(float32Data, row.sample_rate);
            const wavBuffer = Buffer.from(wavBase64, 'base64');
            
            res.setHeader('Content-Type', 'audio/wav');
            res.setHeader('Content-Disposition', `attachment; filename="${row.name.replace(/[^a-z0-9]/gi, '_')}.wav"`);
            res.send(wavBuffer);
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    });
});

app.delete('/api/samples/:id', (req, res) => {
    db.run('DELETE FROM speech_samples WHERE id = ?', [req.params.id], function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json({
            success: true,
            message: 'Sample deleted successfully'
        });
    });
});

app.get('/api/stats/storage', (req, res) => {
    db.get(`SELECT 
        COUNT(*) as total_samples,
        SUM(CASE WHEN audio_format = 'adpcm' THEN 1 ELSE 0 END) as compressed_samples,
        SUM(original_length * 4) as total_uncompressed_bytes,
        SUM(compressed_size) as total_compressed_bytes
        FROM speech_samples`, [], (err, row) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        
        const totalUncompressed = row.total_uncompressed_bytes || 0;
        const totalCompressed = row.total_compressed_bytes || 0;
        const overallRatio = totalUncompressed > 0 
            ? ((1 - totalCompressed / totalUncompressed) * 100).toFixed(1)
            : 0;
        
        res.json({
            success: true,
            stats: {
                total_samples: row.total_samples,
                compressed_samples: row.compressed_samples,
                total_uncompressed_bytes: totalUncompressed,
                total_uncompressed_mb: (totalUncompressed / 1024 / 1024).toFixed(2),
                total_compressed_bytes: totalCompressed,
                total_compressed_mb: (totalCompressed / 1024 / 1024).toFixed(2),
                overall_compression_ratio: overallRatio,
                space_saved_mb: ((totalUncompressed - totalCompressed) / 1024 / 1024).toFixed(2)
            }
        });
    });
});

app.get('/api/stats/performance', (req, res) => {
    const limit = parseInt(req.query.limit) || 100;
    db.all(`SELECT metric_name, value, unit, created_at
            FROM performance_metrics
            ORDER BY created_at DESC
            LIMIT ?`, [limit], (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        
        const summary = {};
        rows.forEach(r => {
            if (!summary[r.metric_name]) {
                summary[r.metric_name] = {
                    values: [],
                    unit: r.unit
                };
            }
            summary[r.metric_name].values.push(r.value);
        });
        
        Object.keys(summary).forEach(key => {
            const values = summary[key].values;
            summary[key] = {
                ...summary[key],
                avg: (values.reduce((a, b) => a + b, 0) / values.length).toFixed(2),
                min: Math.min(...values).toFixed(2),
                max: Math.max(...values).toFixed(2),
                count: values.length
            };
        });
        
        res.json({
            success: true,
            summary,
            recent: rows.slice(0, 10)
        });
    });
});

app.listen(PORT, () => {
    console.log(`Vocal Simulation Backend running on http://localhost:${PORT}`);
    console.log(`ADPCM Compression: Enabled (87.5% compression ratio)`);
});
