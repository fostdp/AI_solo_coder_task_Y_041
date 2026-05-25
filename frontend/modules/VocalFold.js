class VocalFold {
    constructor(options = {}) {
        this.sampleRate = options.sampleRate || 44100;
        
        this.params = {
            tension: options.tension || 0.5,
            airflow: options.airflow || 0.5,
            f0: options.f0 || 120
        };
        
        this.state = {
            position: 0,
            velocity: 0,
            mass: 0.1,
            damping: 0.95
        };
        
        this.phase = 0;
        this.tensionThreshold = 0.01;
        this.isVibrating = false;
    }
    
    setTension(tension) {
        this.params.tension = tension;
        this.isVibrating = tension >= this.tensionThreshold;
    }
    
    setAirflow(airflow) {
        this.params.airflow = airflow;
    }
    
    setF0(f0) {
        this.params.f0 = f0;
    }
    
    updatePhysics() {
        if (!this.isVibrating) {
            this.state.velocity *= 0.9;
            this.state.position *= 0.9;
            
            if (Math.abs(this.state.position) < 0.001) {
                this.state.position = 0;
                this.state.velocity = 0;
            }
            return;
        }
        
        const springForce = -this.params.tension * 100 * this.state.position;
        const airflowForce = this.params.airflow * 50 * (1 - Math.abs(this.state.position));
        const dampingForce = -this.state.damping * this.state.velocity;
        
        const acceleration = (springForce + airflowForce + dampingForce) / this.state.mass;
        this.state.velocity += acceleration * 0.001;
        this.state.position += this.state.velocity * 0.001;
    }
    
    generateGlottalFlow() {
        if (!this.isVibrating || this.state.position === 0) {
            return 0;
        }
        
        const period = this.sampleRate / this.params.f0;
        this.phase = (this.phase + 1) % period;
        const normalizedPhase = this.phase / period;
        
        let glottalFlow;
        if (normalizedPhase < 0.4) {
            glottalFlow = 0.5 * (1 - Math.cos(normalizedPhase * Math.PI / 0.4));
        } else if (normalizedPhase < 0.6) {
            glottalFlow = Math.cos((normalizedPhase - 0.4) * Math.PI / 0.2);
        } else {
            glottalFlow = 0;
        }
        
        glottalFlow *= (1 + this.state.position * 0.5);
        glottalFlow *= this.params.airflow;
        
        return glottalFlow;
    }
    
    processSample() {
        this.updatePhysics();
        return this.generateGlottalFlow();
    }
    
    processBlock(numSamples) {
        const output = new Float32Array(numSamples);
        for (let i = 0; i < numSamples; i++) {
            output[i] = this.processSample();
        }
        return output;
    }
    
    getState() {
        return {
            position: this.state.position,
            velocity: this.state.velocity,
            isVibrating: this.isVibrating,
            tension: this.params.tension,
            airflow: this.params.airflow
        };
    }
    
    reset() {
        this.state.position = 0;
        this.state.velocity = 0;
        this.phase = 0;
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = VocalFold;
}
