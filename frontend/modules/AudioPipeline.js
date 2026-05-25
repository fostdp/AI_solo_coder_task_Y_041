class AudioPipeline {
    constructor(options = {}) {
        this.sampleRate = options.sampleRate || 44100;
        this.audioContext = options.audioContext || null;
        this.scriptProcessor = null;
        this.analyser = null;
        this.isPlaying = false;
        
        this.modules = {
            source: null,
            vocalFold: null,
            vocalTract: null,
            effects: [],
            output: null
        };
        
        this.waveformHistory = new Array(500).fill(0);
        this.onProcessCallback = null;
    }
    
    setAudioContext(audioContext) {
        this.audioContext = audioContext;
        this.sampleRate = audioContext.sampleRate;
    }
    
    setVocalFold(vocalFold) {
        this.modules.vocalFold = vocalFold;
        this.modules.vocalFold.sampleRate = this.sampleRate;
    }
    
    setVocalTract(vocalTract) {
        this.modules.vocalTract = vocalTract;
        this.modules.vocalTract.sampleRate = this.sampleRate;
        if (this.audioContext) {
            this.modules.vocalTract.setAudioContext(this.audioContext);
        }
    }
    
    addEffect(effectModule) {
        this.modules.effects.push(effectModule);
        return this.modules.effects.length - 1;
    }
    
    removeEffect(index) {
        if (index >= 0 && index < this.modules.effects.length) {
            this.modules.effects.splice(index, 1);
        }
    }
    
    clearEffects() {
        this.modules.effects = [];
    }
    
    onProcess(callback) {
        this.onProcessCallback = callback;
    }
    
    processSample(inputSample = 0) {
        let sample = inputSample;
        
        if (this.modules.vocalFold) {
            sample = this.modules.vocalFold.processSample() * 0.5;
        }
        
        if (this.modules.vocalTract) {
            sample = this.modules.vocalTract.processSample(sample);
        }
        
        for (const effect of this.modules.effects) {
            if (effect.processSample) {
                sample = effect.processSample(sample);
            }
        }
        
        return sample;
    }
    
    processBlock(numSamples, inputBlock = null) {
        const output = new Float32Array(numSamples);
        
        for (let i = 0; i < numSamples; i++) {
            const input = inputBlock ? inputBlock[i] : 0;
            output[i] = this.processSample(input);
            
            this.waveformHistory.push(output[i]);
            this.waveformHistory.shift();
        }
        
        return output;
    }
    
    setupAudioProcessing() {
        if (!this.audioContext) return false;
        
        this.scriptProcessor = this.audioContext.createScriptProcessor(4096, 1, 1);
        this.scriptProcessor.onaudioprocess = (e) => {
            const output = e.outputBuffer.getChannelData(0);
            const processed = this.processBlock(output.length);
            
            for (let i = 0; i < output.length; i++) {
                output[i] = processed[i];
            }
            
            if (this.onProcessCallback) {
                this.onProcessCallback(this.getState());
            }
        };
        
        if (this.modules.vocalTract) {
            this.modules.vocalTract.createWebAudioFilters();
        }
        
        this.analyser = this.audioContext.createAnalyser();
        this.analyser.fftSize = 2048;
        
        this.scriptProcessor.connect(this.analyser);
        this.analyser.connect(this.audioContext.destination);
        
        return true;
    }
    
    start() {
        if (this.isPlaying) return false;
        if (!this.setupAudioProcessing()) return false;
        
        this.isPlaying = true;
        return true;
    }
    
    stop() {
        if (!this.isPlaying) return false;
        
        if (this.scriptProcessor) {
            this.scriptProcessor.disconnect();
        }
        if (this.analyser) {
            this.analyser.disconnect();
        }
        if (this.modules.vocalTract) {
            this.modules.vocalTract.dispose();
        }
        
        this.isPlaying = false;
        return true;
    }
    
    getWaveform() {
        return this.waveformHistory;
    }
    
    getSpectrumData() {
        if (!this.analyser) return null;
        const bufferLength = this.analyser.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);
        this.analyser.getByteFrequencyData(dataArray);
        return dataArray;
    }
    
    getState() {
        return {
            isPlaying: this.isPlaying,
            vocalFoldState: this.modules.vocalFold ? this.modules.vocalFold.getState() : null,
            formants: this.modules.vocalTract ? this.modules.vocalTract.getFormants() : null,
            waveform: this.waveformHistory
        };
    }
    
    reset() {
        if (this.modules.vocalFold) {
            this.modules.vocalFold.reset();
        }
        if (this.modules.vocalTract) {
            this.modules.vocalTract.reset();
        }
        this.waveformHistory.fill(0);
    }
    
    dispose() {
        this.stop();
        this.clearEffects();
        this.modules.vocalFold = null;
        this.modules.vocalTract = null;
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = AudioPipeline;
}
