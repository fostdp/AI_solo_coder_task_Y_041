class LowPassFilter {
    constructor(cutoffFreq, sampleRate) {
        this.sampleRate = sampleRate;
        this.setCutoff(cutoffFreq);
        this.prevY = 0;
        this.prevX = 0;
    }

    setCutoff(freq) {
        const dt = 1 / this.sampleRate;
        const rc = 1 / (2 * Math.PI * freq);
        this.alpha = dt / (rc + dt);
    }

    process(input) {
        this.prevY = this.alpha * input + (1 - this.alpha) * this.prevY;
        return this.prevY;
    }

    reset() {
        this.prevY = 0;
        this.prevX = 0;
    }
}

class DoubleBuffer {
    constructor() {
        this.buffers = [new Float32Array(1024), new Float32Array(1024)];
        this.writeIndex = 0;
        this.readIndex = 0;
        this.currentBuffer = 0;
    }

    write(sample) {
        const buf = this.buffers[this.currentBuffer];
        buf[this.writeIndex++] = sample;
        
        if (this.writeIndex >= buf.length) {
            this.currentBuffer = 1 - this.currentBuffer;
            this.writeIndex = 0;
        }
    }

    read() {
        const buf = this.buffers[1 - this.currentBuffer];
        const sample = buf[this.readIndex++];
        
        if (this.readIndex >= buf.length) {
            this.readIndex = 0;
        }
        return sample;
    }

    reset() {
        this.writeIndex = 0;
        this.readIndex = 0;
        this.currentBuffer = 0;
        this.buffers[0].fill(0);
        this.buffers[1].fill(0);
    }
}

class VocalTract {
    constructor(options = {}) {
        this.sampleRate = options.sampleRate || 44100;
        this.audioContext = options.audioContext || null;
        this.targetFormants = {
            f1: options.f1 || 500,
            f2: options.f2 || 1500,
            f3: options.f3 || 2500
        };
        this.currentFormants = { ...this.targetFormants };
        
        this.smoothingFactor = options.smoothingFactor || 0.02;
        this.smoothingFilters = {
            f1: new LowPassFilter(50, this.sampleRate),
            f2: new LowPassFilter(50, this.sampleRate),
            f3: new LowPassFilter(50, this.sampleRate)
        };
        
        this.ringBuffer = new DoubleBuffer();
        this.filters = { f1: null, f2: null, f3: null };
        this.filterState = {
            f1: { x1: 0, x2: 0, y1: 0, y2: 0 },
            f2: { x1: 0, x2: 0, y1: 0, y2: 0 },
            f3: { x1: 0, x2: 0, y1: 0, y2: 0 }
        };
        this.bandpassCoeffs = { f1: null, f2: null, f3: null };
        this.dirty = { f1: true, f2: true, f3: true };
        this.updateThreshold = 1;
    }

    setAudioContext(audioContext) {
        this.audioContext = audioContext;
    }

    setFormant(formant, frequency) {
        if (this.targetFormants.hasOwnProperty(formant)) {
            const diff = Math.abs(this.targetFormants[formant] - frequency);
            if (diff > this.updateThreshold) {
                this.targetFormants[formant] = frequency;
                this.dirty[formant] = true;
            }
        }
    }

    setF1(frequency) {
        this.setFormant('f1', frequency);
    }

    setF2(frequency) {
        this.setFormant('f2', frequency);
    }

    setF3(frequency) {
        this.setFormant('f3', frequency);
    }

    setSmoothingFactor(factor) {
        this.smoothingFactor = Math.max(0.001, Math.min(0.1, factor));
    }

    updateSmoothFormants() {
        this.currentFormants.f1 = this.smoothingFilters.f1.process(this.targetFormants.f1);
        this.currentFormants.f2 = this.smoothingFilters.f2.process(this.targetFormants.f2);
        this.currentFormants.f3 = this.smoothingFilters.f3.process(this.targetFormants.f3);
        
        if (this.dirty.f1) {
            this.updateBandpassCoeffs('f1', this.currentFormants.f1);
            this.dirty.f1 = false;
        }
        if (this.dirty.f2) {
            this.updateBandpassCoeffs('f2', this.currentFormants.f2);
            this.dirty.f2 = false;
        }
        if (this.dirty.f3) {
            this.updateBandpassCoeffs('f3', this.currentFormants.f3);
            this.dirty.f3 = false;
        }
    }

    updateBandpassCoeffs(formant, freq) {
        const normalizedFreq = freq / this.sampleRate;
        const r = 0.98;
        const theta = 2 * Math.PI * normalizedFreq;
        
        const b0 = (1 - r * r) * Math.sin(theta) * 0.5;
        const a1 = -2 * r * Math.cos(theta);
        const a2 = r * r;
        
        this.bandpassCoeffs[formant] = { b0, a1, a2 };
    }

    applyBandpass(input, formant, state) {
        const coeffs = this.bandpassCoeffs[formant];
        if (!coeffs) return input;
        
        const output = coeffs.b0 * input - coeffs.a1 * state.y1 - coeffs.a2 * state.y2;
        
        state.x2 = state.x1;
        state.x1 = input;
        state.y2 = state.y1;
        state.y1 = output;
        
        return output;
    }

    processSample(input) {
        this.updateSmoothFormants();
        
        let output = this.applyBandpass(input, 'f1', this.filterState.f1);
        output = this.applyBandpass(output, 'f2', this.filterState.f2);
        output = this.applyBandpass(output, 'f3', this.filterState.f3);
        
        return output;
    }

    processBlock(inputBlock) {
        const output = new Float32Array(inputBlock.length);
        for (let i = 0; i < inputBlock.length; i++) {
            output[i] = this.processSample(inputBlock[i]);
        }
        return output;
    }

    getFormants() {
        return {
            target: { ...this.targetFormants },
            current: { ...this.currentFormants }
        };
    }

    createWebAudioFilters() {
        if (!this.audioContext) return null;
        
        Object.keys(this.filters).forEach(key => {
            if (this.filters[key]) {
                try {
                    this.filters[key].disconnect();
                } catch (e) {}
            }
        });
        
        this.filters.f1 = this.audioContext.createBiquadFilter();
        this.filters.f1.type = 'bandpass';
        this.filters.f1.frequency.value = this.currentFormants.f1;
        this.filters.f1.Q.value = 10;
        this.filters.f1.gain.value = 10;
        
        this.filters.f2 = this.audioContext.createBiquadFilter();
        this.filters.f2.type = 'bandpass';
        this.filters.f2.frequency.value = this.currentFormants.f2;
        this.filters.f2.Q.value = 10;
        this.filters.f2.gain.value = 8;
        
        this.filters.f3 = this.audioContext.createBiquadFilter();
        this.filters.f3.type = 'bandpass';
        this.filters.f3.frequency.value = this.currentFormants.f3;
        this.filters.f3.Q.value = 10;
        this.filters.f3.gain.value = 5;
        
        return this.filters;
    }

    connectFilters(inputNode) {
        if (!this.filters.f1) return null;
        
        inputNode.connect(this.filters.f1);
        this.filters.f1.connect(this.filters.f2);
        this.filters.f2.connect(this.filters.f3);
        
        return this.filters.f3;
    }

    reset() {
        Object.values(this.filterState).forEach(state => {
            state.x1 = 0;
            state.x2 = 0;
            state.y1 = 0;
            state.y2 = 0;
        });
        
        Object.values(this.smoothingFilters).forEach(filter => {
            filter.reset();
        });
        
        this.ringBuffer.reset();
        this.currentFormants = { ...this.targetFormants };
        this.dirty = { f1: true, f2: true, f3: true };
    }

    dispose() {
        Object.values(this.filters).forEach(filter => {
            if (filter) {
                try { filter.disconnect(); } catch (e) {}
            }
        });
        this.filters = { f1: null, f2: null, f3: null };
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = VocalTract;
}
