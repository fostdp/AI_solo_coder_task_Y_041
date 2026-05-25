class VocalSimulationTestRunner {
    constructor() {
        this.results = [];
    }

    logTest(name, passed, message, data = null) {
        const result = {
            name,
            passed,
            message,
            data,
            timestamp: new Date().toISOString()
        };
        this.results.push(result);
        return result;
    }

    calculateFundamentalFrequency(tension) {
        const baseFreq = 80;
        const maxIncrease = 200;
        return baseFreq + (tension - 0.1) / 0.9 * maxIncrease;
    }

    simulateVibration(tension, airflow, duration = 1000) {
        const state = { position: 0, velocity: 0, mass: 0.1, damping: 0.95 };
        const positions = [];
        
        for (let i = 0; i < duration; i++) {
            const springForce = -tension * 100 * state.position;
            const airflowForce = airflow * 50 * (1 - Math.abs(state.position));
            const dampingForce = -state.damping * state.velocity;
            
            const acceleration = (springForce + airflowForce + dampingForce) / state.mass;
            state.velocity += acceleration * 0.001;
            state.position += state.velocity * 0.001;
            
            positions.push(state.position);
        }
        
        return positions;
    }

    simulateFilterResponse(formants) {
        const response = [];
        for (let freq = 0; freq <= 4000; freq += 10) {
            let magnitude = 0;
            magnitude += this.gaussianResponse(freq, formants.f1, 80);
            magnitude += this.gaussianResponse(freq, formants.f2, 120);
            magnitude += this.gaussianResponse(freq, formants.f3, 150);
            response.push({ freq, magnitude });
        }
        return response;
    }

    gaussianResponse(x, mean, std) {
        return Math.exp(-Math.pow(x - mean, 2) / (2 * Math.pow(std, 2)));
    }

    findFrequencyPeaks(response) {
        const peaks = [];
        for (let i = 2; i < response.length - 2; i++) {
            if (response[i].magnitude > response[i-1].magnitude &&
                response[i].magnitude > response[i+1].magnitude) {
                peaks.push({ freq: response[i].freq, mag: response[i].magnitude });
            }
        }
        peaks.sort((a, b) => b.mag - a.mag);
        return peaks.slice(0, 3).map(p => p.freq).sort((a, b) => a - b);
    }

    async test1_TensionFrequencyRelationship() {
        const tensions = [0.2, 0.4, 0.6, 0.8, 1.0];
        const results = tensions.map(t => ({
            tension: t,
            frequency: this.calculateFundamentalFrequency(t)
        }));
        
        let isIncreasing = true;
        for (let i = 1; i < results.length; i++) {
            if (results[i].frequency <= results[i-1].frequency) {
                isIncreasing = false;
                break;
            }
        }
        
        return this.logTest(
            '声带张力增大时基频升高',
            isIncreasing,
            isIncreasing ? '基频随张力增大而正确升高' : '基频未随张力增大而升高',
            results
        );
    }

    async test2_AirflowAmplitudeEffect() {
        const airflows = [0.1, 0.3, 0.5, 0.7, 1.0];
        const results = [];
        
        for (const airflow of airflows) {
            const positions = this.simulateVibration(0.5, airflow, 1000);
            const maxPos = Math.max(...positions);
            const minPos = Math.min(...positions);
            const amplitude = maxPos - minPos;
            results.push({ airflow, amplitude });
        }
        
        let isIncreasing = true;
        for (let i = 1; i < results.length; i++) {
            if (results[i].amplitude <= results[i-1].amplitude) {
                isIncreasing = false;
                break;
            }
        }
        
        return this.logTest(
            '气流速度增大时振动幅度增大',
            isIncreasing,
            isIncreasing ? '振动幅度随气流增大而正确增加' : '振动幅度未随气流增大而增加',
            results
        );
    }

    async test3_AirflowNoiseEffect() {
        const lowAirflow = 0.2;
        const highAirflow = 0.9;
        
        const simulateNoise = (airflow) => {
            const baseNoise = 0.01;
            const turbulenceFactor = airflow * airflow * 0.5;
            return baseNoise + turbulenceFactor;
        };
        
        const lowNoise = simulateNoise(lowAirflow);
        const highNoise = simulateNoise(highAirflow);
        
        const noiseIncreases = highNoise > lowNoise;
        
        return this.logTest(
            '气流速度增大时噪声成分增加',
            noiseIncreases,
            noiseIncreases ? '噪声随气流增大而正确增加' : '噪声未随气流增大而增加',
            { lowAirflow, lowNoise, highAirflow, highNoise }
        );
    }

    async test4_FormantFrequencyModulation() {
        const testCases = [
            { name: '元音 /i/', f1: 270, f2: 2290, f3: 3010 },
            { name: '元音 /a/', f1: 730, f2: 1090, f3: 2440 },
            { name: '元音 /u/', f1: 300, f2: 870, f3: 2240 }
        ];
        
        const results = [];
        let allValid = true;
        
        for (const testCase of testCases) {
            const response = this.simulateFilterResponse(testCase);
            const peaks = this.findFrequencyPeaks(response);
            
            const f1Match = Math.abs(peaks[0] - testCase.f1) < 100;
            const f2Match = Math.abs(peaks[1] - testCase.f2) < 150;
            const f3Match = Math.abs(peaks[2] - testCase.f3) < 200;
            
            const valid = f1Match && f2Match && f3Match;
            if (!valid) allValid = false;
            
            results.push({
                ...testCase,
                detectedPeaks: peaks,
                f1Match, f2Match, f3Match, valid
            });
        }
        
        return this.logTest(
            '共振峰频率正确调制',
            allValid,
            allValid ? '所有共振峰频率调制正确' : '部分共振峰频率调制存在偏差',
            results
        );
    }

    async test5_PhysicalModelStability() {
        const positions = this.simulateVibration(0.5, 0.5, 5000);
        
        const recentPositions = positions.slice(-1000);
        const maxPos = Math.max(...recentPositions);
        const minPos = Math.min(...recentPositions);
        const amplitude = maxPos - minPos;
        
        const isStable = amplitude > 0.01 && amplitude < 2.0;
        const isOscillating = amplitude > 0.05;
        
        const passed = isStable && isOscillating;
        
        return this.logTest(
            '物理模型振动稳定性',
            passed,
            passed ? '模型保持稳定的周期性振动' : '模型振动不稳定或无振荡',
            { amplitude, finalPosition: positions[positions.length - 1] }
        );
    }

    async test6_VocalCordOscillationPattern() {
        const positions = this.simulateVibration(0.5, 0.5, 2000);
        
        let zeroCrossings = 0;
        for (let i = 1; i < positions.length; i++) {
            if ((positions[i-1] < 0 && positions[i] >= 0) ||
                (positions[i-1] >= 0 && positions[i] < 0)) {
                zeroCrossings++;
            }
        }
        
        const periodic = zeroCrossings >= 5 && zeroCrossings <= 50;
        
        return this.logTest(
            '声带振动周期性',
            periodic,
            periodic ? '声带振动呈现规律的周期性' : '声带振动缺乏周期性',
            { zeroCrossings, oscillationCount: zeroCrossings / 2 }
        );
    }

    async test7_ParameterRangeValidation() {
        const testParams = [
            { tension: 0.05, expected: false, name: '张力过小' },
            { tension: 0.5, expected: true, name: '张力正常' },
            { tension: 1.5, expected: false, name: '张力过大' },
            { airflow: 0.05, expected: false, name: '气流过小' },
            { airflow: 0.5, expected: true, name: '气流正常' },
            { airflow: 1.5, expected: false, name: '气流过大' }
        ];
        
        const validate = (t, a) => t >= 0.1 && t <= 1.0 && a >= 0.1 && a <= 1.0;
        
        let allValid = true;
        const results = testParams.map(p => {
            const tension = p.tension || 0.5;
            const airflow = p.airflow || 0.5;
            const valid = validate(tension, airflow);
            const passed = valid === p.expected;
            if (!passed) allValid = false;
            return { ...p, valid, passed };
        });
        
        return this.logTest(
            '参数范围验证',
            allValid,
            allValid ? '所有参数范围验证正确' : '部分参数范围验证失败',
            results
        );
    }

    async runAllTests() {
        this.results = [];
        
        await this.test1_TensionFrequencyRelationship();
        await this.test2_AirflowAmplitudeEffect();
        await this.test3_AirflowNoiseEffect();
        await this.test4_FormantFrequencyModulation();
        await this.test5_PhysicalModelStability();
        await this.test6_VocalCordOscillationPattern();
        await this.test7_ParameterRangeValidation();
        
        return this.results;
    }
}

const runner = new VocalSimulationTestRunner();

function renderResults(results) {
    const container = document.getElementById('resultsContainer');
    container.innerHTML = '';
    
    const sections = [
        { title: '🎵 物理模型测试', tests: results.slice(0, 4) },
        { title: '⚡ 稳定性与验证测试', tests: results.slice(4, 7) }
    ];
    
    sections.forEach(section => {
        const sectionDiv = document.createElement('div');
        sectionDiv.className = 'test-section';
        sectionDiv.innerHTML = `<h2>${section.title}</h2>`;
        
        section.tests.forEach(result => {
            const div = document.createElement('div');
            div.className = `test-result ${result.passed ? 'pass' : 'fail'}`;
            div.innerHTML = `
                <div class="test-name">
                    <span class="status-icon"></span>
                    ${result.name}
                </div>
                <div class="test-message">${result.message}</div>
                ${result.data ? `<div class="test-data">${JSON.stringify(result.data, null, 2)}</div>` : ''}
            `;
            sectionDiv.appendChild(div);
        });
        
        container.appendChild(sectionDiv);
    });
    
    const passed = results.filter(r => r.passed).length;
    const total = results.length;
    
    document.getElementById('totalCount').textContent = total;
    document.getElementById('passedCount').textContent = passed;
    document.getElementById('failedCount').textContent = total - passed;
}

async function runAllTests() {
    const results = await runner.runAllTests();
    renderResults(results);
}

document.addEventListener('DOMContentLoaded', () => {
    runAllTests();
});
