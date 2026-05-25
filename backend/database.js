const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.join(__dirname, 'vocal_simulation.db');
const db = new sqlite3.Database(dbPath);

db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS acoustic_params (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        vocal_cord_tension REAL NOT NULL,
        airflow_speed REAL NOT NULL,
        f1_frequency REAL DEFAULT 500,
        f2_frequency REAL DEFAULT 1500,
        f3_frequency REAL DEFAULT 2500,
        sample_rate INTEGER DEFAULT 44100,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS speech_samples (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        param_id INTEGER,
        audio_data BLOB,
        audio_format TEXT DEFAULT 'adpcm',
        duration REAL,
        sample_rate INTEGER DEFAULT 44100,
        original_length INTEGER,
        compressed_size INTEGER,
        compression_ratio REAL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (param_id) REFERENCES acoustic_params(id)
    )`, (err) => {
        if (err) {
            console.log('Migrating speech_samples table...');
            migrateSpeechSamples();
        }
    });

    db.run(`CREATE TABLE IF NOT EXISTS performance_metrics (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        metric_name TEXT NOT NULL,
        value REAL NOT NULL,
        unit TEXT,
        sample_id INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);
});

function migrateSpeechSamples() {
    db.run(`ALTER TABLE speech_samples ADD COLUMN audio_format TEXT DEFAULT 'raw'`, (err) => {
        if (!err) console.log('Added audio_format column');
    });
    db.run(`ALTER TABLE speech_samples ADD COLUMN sample_rate INTEGER DEFAULT 44100`, (err) => {
        if (!err) console.log('Added sample_rate column');
    });
    db.run(`ALTER TABLE speech_samples ADD COLUMN original_length INTEGER`, (err) => {
        if (!err) console.log('Added original_length column');
    });
    db.run(`ALTER TABLE speech_samples ADD COLUMN compressed_size INTEGER`, (err) => {
        if (!err) console.log('Added compressed_size column');
    });
    db.run(`ALTER TABLE speech_samples ADD COLUMN compression_ratio REAL`, (err) => {
        if (!err) console.log('Added compression_ratio column');
    });
}

module.exports = db;
