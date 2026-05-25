const API_BASE = 'http://localhost:3001/api';

class VocalCordSimulation {
    constructor() {
        this.isPlaying = false;
        this.isRecording = false;
        this.recordedData = [];
        this.sampleRate = 44100;
        
        this.audioContext = null;
        this.vocalFold = null;
        this.vocalTract = null;
        this.pipeline = null;
        
        this.initCanvas();
        this.initControls();
        this.initEventListeners();
        this.initAudioModules();
        this.loadSavedData();
        this.animate();
    }
    
    initAudioModules() {
        this.vocalFold = new VocalFold({
            sampleRate: this.sampleRate,
            tension: 0.5,
            airflow: 0.5,
            f0: 120
        });
        
        this.vocalTract = new VocalTract({
            sampleRate: this.sampleRate,
            f1: 500,
            f2: 1500,
            f3: 2500,
            smoothingFactor: 0.05
        });
        
        this.pipeline = new AudioPipeline({
            sampleRate: this.sampleRate
        });
        
        this.pipeline.setVocalFold(this.vocalFold);
        this.pipeline.setVocalTract(this.vocalTract);
    }
    
    initCanvas() {
        this.vocalTractCanvas = document.getElementById('vocalTractCanvas');
        this.vocalTractCtx = this.vocalTractCanvas.getContext('2d');
        
        this.waveformCanvas = document.getElementById('waveformCanvas');
        this.waveformCtx = this.waveformCanvas.getContext('2d');
        
        this.spectrumCanvas = document.getElementById('spectrumCanvas');
        this.spectrumCtx = this.spectrumCanvas.getContext('2d');
        
        this.time = 0;
    }
    
    initControls() {
        this.sliders = {
            tension: document.getElementById('tensionSlider'),
            airflow: document.getElementById('airflowSlider'),
            f0: document.getElementById('f0Slider'),
            f1: document.getElementById('f1Slider'),
            f2: document.getElementById('f2Slider'),
            f3: document.getElementById('f3Slider')
        };
        
        this.valueDisplays = {
            tension: document.getElementById('tensionValue'),
            airflow: document.getElementById('airflowValue'),
            f0: document.getElementById('f0Value'),
            f1: document.getElementById('f1Value'),
            f2: document.getElementById('f2Value'),
            f3: document.getElementById('f3Value')
        };
        
        this.buttons = {
            start: document.getElementById('startBtn'),
            stop: document.getElementById('stopBtn'),
            saveParams: document.getElementById('saveParamsBtn'),
            record: document.getElementById('recordBtn')
        };
    }
    
    initEventListeners() {
        this.sliders.tension.addEventListener('input', (e) => {
            const value = parseFloat(e.target.value);
            this.valueDisplays.tension.textContent = value.toFixed(2);
            if (this.vocalFold) {
                this.vocalFold.setTension(value);
            }
        });
        
        this.sliders.airflow.addEventListener('input', (e) => {
            const value = parseFloat(e.target.value);
            this.valueDisplays.airflow.textContent = value.toFixed(2);
            if (this.vocalFold) {
                this.vocalFold.setAirflow(value);
            }
        });
        
        this.sliders.f0.addEventListener('input', (e) => {
            const value = parseFloat(e.target.value);
            this.valueDisplays.f0.textContent = value;
            if (this.vocalFold) {
                this.vocalFold.setF0(value);
            }
        });
        
        this.sliders.f1.addEventListener('input', (e) => {
            const value = parseFloat(e.target.value);
            this.valueDisplays.f1.textContent = value;
            if (this.vocalTract) {
                this.vocalTract.setF1(value);
            }
        });
        
        this.sliders.f2.addEventListener('input', (e) => {
            const value = parseFloat(e.target.value);
            this.valueDisplays.f2.textContent = value;
            if (this.vocalTract) {
                this.vocalTract.setF2(value);
            }
        });
        
        this.sliders.f3.addEventListener('input', (e) => {
            const value = parseFloat(e.target.value);
            this.valueDisplays.f3.textContent = value;
            if (this.vocalTract) {
                this.vocalTract.setF3(value);
            }
        });
        
        this.buttons.start.addEventListener('click', () => this.startAudio());
        this.buttons.stop.addEventListener('click', () => this.stopAudio());
        this.buttons.saveParams.addEventListener('click', () => this.showSaveModal());
        this.buttons.record.addEventListener('click', () => this.toggleRecording());
        
        document.getElementById('confirmSaveBtn').addEventListener('click', () => this.saveParameters());
        document.getElementById('cancelSaveBtn').addEventListener('click', () => this.hideSaveModal());
        
        this.pipeline.onProcess((state) => {
            if (this.isRecording && state.waveform) {
                const lastSamples = state.waveform.slice(-100);
                this.recordedData.push(...lastSamples);
            }
        });
    }
    
    startAudio() {
        if (this.isPlaying) return;
        
        this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
        this.sampleRate = this.audioContext.sampleRate;
        
        this.vocalFold.sampleRate = this.sampleRate;
        this.vocalTract.sampleRate = this.sampleRate;
        this.vocalTract.setAudioContext(this.audioContext);
        
        this.pipeline.setAudioContext(this.audioContext);
        this.pipeline.start();
        
        this.isPlaying = true;
        this.buttons.start.disabled = true;
        this.buttons.stop.disabled = false;
    }
    
    stopAudio() {
        if (!this.isPlaying) return;
        
        this.pipeline.stop();
        this.audioContext.close();
        
        this.isPlaying = false;
        this.buttons.start.disabled = false;
        this.buttons.stop.disabled = true;
        
        if (this.isRecording) {
            this.stopRecording();
        }
    }
    
    toggleRecording() {
        if (this.isRecording) {
            this.stopRecording();
        } else {
            this.startRecording();
        }
    }
    
    startRecording() {
        if (!this.isPlaying) {
            alert('请先开始发声');
            return;
        }
        this.isRecording = true;
        this.recordedData = [];
        this.buttons.record.innerHTML = '<span class="recording-indicator"></span>停止录制';
    }
    
    stopRecording() {
        this.isRecording = false;
        this.buttons.record.textContent = '录制样本';
        
        if (this.recordedData.length > 0) {
            this.saveSample();
        }
    }
    
    saveSample() {
        const name = prompt('输入样本名称:');
        if (!name) return;
        
        const duration = this.recordedData.length / this.sampleRate;
        const audioData = this.uint8ToBase64(new Uint8Array(new Float32Array(this.recordedData).buffer));
        
        fetch(`${API_BASE}/samples`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name,
                param_id: null,
                audio_data: audioData,
                duration
            })
        }).then(() => this.loadSavedData());
    }
    
    uint8ToBase64(uint8Data) {
        let binary = '';
        for (let i = 0; i < uint8Data.length; i++) {
            binary += String.fromCharCode(uint8Data[i]);
        }
        return btoa(binary);
    }
    
    drawVocalTract() {
        const ctx = this.vocalTractCtx;
        const w = this.vocalTractCanvas.width;
        const h = this.vocalTractCanvas.height;
        
        ctx.fillStyle = '#0a0a15';
        ctx.fillRect(0, 0, w, h);
        
        const centerX = w / 2;
        
        ctx.strokeStyle = '#4a90d9';
        ctx.lineWidth = 3;
        
        ctx.beginPath();
        ctx.moveTo(centerX - 60, 50);
        ctx.quadraticCurveTo(centerX - 80, 100, centerX - 70, 150);
        ctx.quadraticCurveTo(centerX - 90, 200, centerX - 60, 250);
        ctx.lineTo(centerX - 60, 550);
        ctx.stroke();
        
        ctx.beginPath();
        ctx.moveTo(centerX + 60, 50);
        ctx.quadraticCurveTo(centerX + 80, 100, centerX + 70, 150);
        ctx.quadraticCurveTo(centerX + 90, 200, centerX + 60, 250);
        ctx.lineTo(centerX + 60, 550);
        ctx.stroke();
        
        const cordY = 200;
        const cordAmplitude = this.vocalFold && this.vocalFold.state ? this.vocalFold.state.position * 30 : 0;
        
        ctx.fillStyle = '#ff6b6b';
        ctx.strokeStyle = '#ff8585';
        ctx.lineWidth = 2;
        
        ctx.beginPath();
        ctx.ellipse(centerX - 25, cordY + cordAmplitude, 35, 12, 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        
        ctx.beginPath();
        ctx.ellipse(centerX + 25, cordY - cordAmplitude, 35, 12, -0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        
        if (this.isPlaying) {
            ctx.strokeStyle = 'rgba(0, 212, 255, 0.5)';
            ctx.lineWidth = 2;
            
            for (let i = 0; i < 5; i++) {
                const waveY = 250 + i * 60;
                const phase = (this.time * 0.01 + i * 0.5) % 1;
                
                ctx.beginPath();
                for (let x = centerX - 50; x <= centerX + 50; x += 5) {
                    const y = waveY + Math.sin((x - centerX) * 0.1 + phase * Math.PI * 2) * 10;
                    if (x === centerX - 50) {
                        ctx.moveTo(x, y);
                    } else {
                        ctx.lineTo(x, y);
                    }
                }
                ctx.stroke();
            }
        }
        
        this.drawFormantMarkers(ctx, centerX, h);
        
        ctx.fillStyle = '#fff';
        ctx.font = '12px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('鼻腔', centerX, 40);
        ctx.fillText('声带', centerX, cordY - 25);
        ctx.fillText('气管', centerX, 570);
    }
    
    drawFormantMarkers(ctx, centerX, h) {
        const formants = this.vocalTract ? this.vocalTract.getFormants().current : { f1: 500, f2: 1500, f3: 2500 };
        const frequencies = [formants.f1, formants.f2, formants.f3];
        const colors = ['#00ff88', '#ffaa00', '#ff00aa'];
        const labels = ['F1', 'F2', 'F3'];
        
        frequencies.forEach((freq, i) => {
            const y = 300 + i * 80;
            const width = 20 + (freq - 200) / 80;
            
            ctx.fillStyle = colors[i];
            ctx.strokeStyle = colors[i];
            ctx.lineWidth = 2;
            
            ctx.fillRect(centerX - width / 2, y, width, 30);
            
            ctx.fillStyle = '#fff';
            ctx.font = '10px Arial';
            ctx.fillText(`${labels[i]}: ${Math.round(freq)}Hz`, centerX, y + 50);
        });
    }
    
    drawWaveform() {
        const ctx = this.waveformCtx;
        const w = this.waveformCanvas.width;
        const h = this.waveformCanvas.height;
        
        ctx.fillStyle = '#0a0a15';
        ctx.fillRect(0, 0, w, h);
        
        const waveform = this.pipeline ? this.pipeline.getWaveform() : new Array(500).fill(0);
        
        ctx.strokeStyle = '#00d4ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        
        for (let i = 0; i < waveform.length; i++) {
            const x = (i / waveform.length) * w;
            const y = h / 2 + waveform[i] * h * 2;
            
            if (i === 0) {
                ctx.moveTo(x, y);
            } else {
                ctx.lineTo(x, y);
            }
        }
        ctx.stroke();
        
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, h / 2);
        ctx.lineTo(w, h / 2);
        ctx.stroke();
    }
    
    drawSpectrum() {
        const ctx = this.spectrumCtx;
        const w = this.spectrumCanvas.width;
        const h = this.spectrumCanvas.height;
        
        ctx.fillStyle = '#0a0a15';
        ctx.fillRect(0, 0, w, h);
        
        const spectrumData = this.pipeline ? this.pipeline.getSpectrumData() : null;
        
        if (spectrumData) {
            const barWidth = w / spectrumData.length * 2.5;
            let x = 0;
            
            for (let i = 0; i < spectrumData.length; i++) {
                const barHeight = (spectrumData[i] / 255) * h;
                
                const gradient = ctx.createLinearGradient(0, h - barHeight, 0, h);
                gradient.addColorStop(0, '#00d4ff');
                gradient.addColorStop(1, '#7b2ff7');
                
                ctx.fillStyle = gradient;
                ctx.fillRect(x, h - barHeight, barWidth - 1, barHeight);
                
                x += barWidth;
                if (x > w) break;
            }
            
            const formants = this.vocalTract ? this.vocalTract.getFormants().current : { f1: 500, f2: 1500, f3: 2500 };
            const colors = ['#00ff88', '#ffaa00', '#ff00aa'];
            
            [formants.f1, formants.f2, formants.f3].forEach((freq, i) => {
                const xPos = (freq / (this.sampleRate / 2)) * w;
                
                ctx.strokeStyle = colors[i];
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(xPos, 0);
                ctx.lineTo(xPos, h);
                ctx.stroke();
            });
        }
    }
    
    animate() {
        this.drawVocalTract();
        this.drawWaveform();
        this.drawSpectrum();
        
        if (this.isPlaying) {
            this.time++;
        }
        
        requestAnimationFrame(() => this.animate());
    }
    
    showSaveModal() {
        document.getElementById('saveModal').classList.add('active');
    }
    
    hideSaveModal() {
        document.getElementById('saveModal').classList.remove('active');
        document.getElementById('paramNameInput').value = '';
    }
    
    saveParameters() {
        const name = document.getElementById('paramNameInput').value;
        if (!name) {
            alert('请输入参数名称');
            return;
        }
        
        const params = {
            name,
            vocal_cord_tension: parseFloat(this.sliders.tension.value),
            airflow_speed: parseFloat(this.sliders.airflow.value),
            f1_frequency: parseFloat(this.sliders.f1.value),
            f2_frequency: parseFloat(this.sliders.f2.value),
            f3_frequency: parseFloat(this.sliders.f3.value)
        };
        
        fetch(`${API_BASE}/params`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(params)
        }).then(() => {
            this.hideSaveModal();
            this.loadSavedData();
        });
    }
    
    loadSavedData() {
        fetch(`${API_BASE}/params`)
            .then(res => res.json())
            .then(data => this.renderParamsList(data));
        
        fetch(`${API_BASE}/samples`)
            .then(res => res.json())
            .then(data => this.renderSamplesList(data));
    }
    
    renderParamsList(params) {
        const container = document.getElementById('paramsList');
        container.innerHTML = '';
        
        params.forEach(param => {
            const item = document.createElement('div');
            item.className = 'list-item';
            item.innerHTML = `
                <div class="name">${param.name}</div>
                <div class="details">
                    张力: ${param.vocal_cord_tension.toFixed(2)} | 
                    气流: ${param.airflow_speed.toFixed(2)}
                </div>
                <div class="details">
                    F1: ${param.f1_frequency}Hz | F2: ${param.f2_frequency}Hz | F3: ${param.f3_frequency}Hz
                </div>
                <div class="actions">
                    <button onclick="app.loadParam(${param.id})">加载</button>
                    <button onclick="app.deleteParam(${param.id})">删除</button>
                </div>
            `;
            container.appendChild(item);
        });
    }
    
    renderSamplesList(samples) {
        const container = document.getElementById('samplesList');
        container.innerHTML = '';
        
        samples.forEach(sample => {
            const item = document.createElement('div');
            item.className = 'list-item';
            item.innerHTML = `
                <div class="name">${sample.name}</div>
                <div class="details">
                    时长: ${sample.duration.toFixed(2)}秒
                </div>
                <div class="actions">
                    <button onclick="app.playSample(${sample.id})">播放</button>
                    <button onclick="app.deleteSample(${sample.id})">删除</button>
                </div>
            `;
            container.appendChild(item);
        });
    }
    
    loadParam(id) {
        fetch(`${API_BASE}/params/${id}`)
            .then(res => res.json())
            .then(param => {
                this.sliders.tension.value = param.vocal_cord_tension;
                this.sliders.airflow.value = param.airflow_speed;
                this.sliders.f1.value = param.f1_frequency;
                this.sliders.f2.value = param.f2_frequency;
                this.sliders.f3.value = param.f3_frequency;
                
                this.valueDisplays.tension.textContent = param.vocal_cord_tension.toFixed(2);
                this.valueDisplays.airflow.textContent = param.airflow_speed.toFixed(2);
                this.valueDisplays.f1.textContent = param.f1_frequency;
                this.valueDisplays.f2.textContent = param.f2_frequency;
                this.valueDisplays.f3.textContent = param.f3_frequency;
                
                if (this.vocalFold) {
                    this.vocalFold.setTension(param.vocal_cord_tension);
                    this.vocalFold.setAirflow(param.airflow_speed);
                }
                
                if (this.vocalTract) {
                    this.vocalTract.setF1(param.f1_frequency);
                    this.vocalTract.setF2(param.f2_frequency);
                    this.vocalTract.setF3(param.f3_frequency);
                }
            });
    }
    
    deleteParam(id) {
        if (confirm('确定删除此参数？')) {
            fetch(`${API_BASE}/params/${id}`, { method: 'DELETE' })
                .then(() => this.loadSavedData());
        }
    }
    
    playSample(id) {
        alert('样本播放功能需要完整的音频解码实现，这里仅作演示');
    }
    
    deleteSample(id) {
        if (confirm('确定删除此样本？')) {
            fetch(`${API_BASE}/samples/${id}`, { method: 'DELETE' })
                .then(() => this.loadSavedData());
        }
    }
}

const app = new VocalCordSimulation();
