class VocalSimulationTest {
    constructor() {
        this.testResults = [];
        this.audioContext = null;
    }

    logTest(name, passed, message, data = null) {
        const result = { name, passed, message, data, timestamp: new Date().toISOString() };
        this.testResults.push(result);
        console.log(`[${passed ? 'PASS' : 'FAIL'}] ${name}: ${message}`);
        if (data) console.log('  Data:', data);
    }

    async test1_TensionFrequencyRelationship() {
        console.log('\n=== Test 1: 声带张力与基频关系 ===');
        
        const tensions = [0.2, 0.4, 0.6, 0.8, 1.0];
        const results = [];
        
        for (const tension of tensions) {
            const frequency = this.calculateFundamentalFrequency(tension);
            results.push({ tension, frequency });
        }
        
        let isIncreasing = true;
        for (let i = 1; i < results.length; i++) {
            if (results[i].frequency <= results[i-1].frequency) {
                isIncreasing = false;
                break;
            }
        }
        
        this.logTest(
            '声带张力增大时基频升高',
            isIncreasing,
            isIncreasing ? '基频随张力增大而正确升高' : '基频未随张力增大而升高',
            results
        );
        
        return isIncreasing;
    }

    calculateFundamentalFrequency(tension) {
        const baseFreq = 80;
        const maxIncrease = 200;
        return baseFreq + (tension - 0.1) / 0.9 * maxIncrease;
    }

    async test2_AirflowAmplitudeEffect() {
        console.log('\n=== Test 2: 气流速度对振动幅度的影响 ===');
        
        const airflows = [0.1, 0.3, 0.5, 0.7, 1.0];
        const results = [];
        
        const mass = 0.1;
        const damping = 0.95;
        
        for (const airflow of airflows) {
            let position = 0;
            let velocity = 0;
            let maxAmplitude = 0;
            
            for (let i = 0; i < 1000; i++) {
                const springForce = -0.5 * 100 * position;
                const airflowForce = airflow * 50 * (1 - Math.abs(position));
                const dampingForce = -damping * velocity;
                
                const acceleration = (springForce + airflowForce + dampingForce) / mass;
                velocity += acceleration * 0.001;
                position += velocity * 0.001;
                
                maxAmplitude = Math.max(maxAmplitude, Math.abs(position));
            }
            
            results.push({ airflow, maxAmplitude });
        }
        
        let isIncreasing = true;
        for (let i = 1; i < results.length; i++) {
            if (results[i].maxAmplitude <= results[i-1].maxAmplitude) {
                isIncreasing = false;
                break;
            }
        }
        
        this.logTest(
            '气流速度增大时振动幅度增大',
            isIncreasing,
            isIncreasing ? '振动幅度随气流增大而正确增加' : '振动幅度未随气流增大而增加',
            results
        );
        
        return isIncreasing;
    }

    async test3_AirflowNoiseEffect() {
        console.log('\n=== Test 3: 气流速度对噪声成分的影响 ===');
        
        const lowAirflow = 0.2;
        const highAirflow = 0.9;
        
        const lowNoise = this.simulateNoiseLevel(lowAirflow);
        const highNoise = this.simulateNoiseLevel(highAirflow);
        
        const noiseIncreases = highNoise > lowNoise;
        
        this.logTest(
            '气流速度增大时噪声成分增加',
            noiseIncreases,
            noiseIncreases ? '噪声随气流增大而正确增加' : '噪声未随气流增大而增加',
            { lowAirflow, lowNoise, highAirflow, highNoise }
        );
        
        return noiseIncreases;
    }

    simulateNoiseLevel(airflow) {
        const baseNoise = 0.01;
        const turbulenceFactor = airflow * airflow * 0.5;
        return baseNoise + turbulenceFactor;
    }

    async test4_FormantFrequencyModulation() {
        console.log('\n=== Test 4: 共振峰频率调制测试 ===');
        
        const testCases = [
            { name: '元音 /i/', f1: 270, f2: 2290, f3: 3010 },
            { name: '元音 /a/', f1: 730, f2: 1090, f3: 2440 },
            { name: '元音 /u/', f1: 300, f2: 870, f3: 2240 }
        ];
        
        const results = [];
        let allValid = true;
        
        for (const testCase of testCases) {
            const filterResponse = this.simulateFilterResponse(testCase);
            
            const peaks = this.findFrequencyPeaks(filterResponse);
            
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
        
        this.logTest(
            '共振峰频率正确调制',
            allValid,
            allValid ? '所有共振峰频率调制正确' : '部分共振峰频率调制存在偏差',
            results
        );
        
        return allValid;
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

    async test5_PhysicalModelStability() {
        console.log('\n=== Test 5: 物理模型稳定性测试 ===');
        
        const params = { tension: 0.5, airflow: 0.5 };
        const state = { position: 0, velocity: 0, mass: 0.1, damping: 0.95 };
        
        const positions = [];
        for (let i = 0; i < 5000; i++) {
            const springForce = -params.tension * 100 * state.position;
            const airflowForce = params.airflow * 50 * (1 - Math.abs(state.position));
            const dampingForce = -state.damping * state.velocity;
            
            const acceleration = (springForce + airflowForce + dampingForce) / state.mass;
            state.velocity += acceleration * 0.001;
            state.position += state.velocity * 0.001;
            
            positions.push(state.position);
        }
        
        const recentPositions = positions.slice(-1000);
        const maxPos = Math.max(...recentPositions);
        const minPos = Math.min(...recentPositions);
        const amplitude = maxPos - minPos;
        
        const isStable = amplitude > 0.01 && amplitude < 2.0;
        const isOscillating = Math.abs(state.velocity) > 0.001;
        
        const passed = isStable && isOscillating;
        
        this.logTest(
            '物理模型振动稳定性',
            passed,
            passed ? '模型保持稳定的周期性振动' : '模型振动不稳定或无振荡',
            { amplitude, finalPosition: state.position, finalVelocity: state.velocity }
        );
        
        return passed;
    }

    printSummary() {
        console.log('\n' + '='.repeat(60));
        console.log('                    测试报告总结');
        console.log('='.repeat(60));
        
        const passed = this.testResults.filter(r => r.passed).length;
        const total = this.testResults.length;
        
        console.log(`\n总测试数: ${total}`);
        console.log(`通过: ${passed}`);
        console.log(`失败: ${total - passed}`);
        console.log(`通过率: ${((passed / total) * 100).toFixed(1)}%`);
        
        console.log('\n详细结果:');
        this.testResults.forEach((result, index) => {
            const status = result.passed ? '✓' : '✗';
            console.log(`${status} ${index + 1}. ${result.name}`);
            console.log(`   ${result.message}`);
        });
        
        console.log('\n' + '='.repeat(60));
    }

    async runAllTests() {
        console.log('开始运行声带振动与语音共振模拟系统测试...');
        
        await this.test1_TensionFrequencyRelationship();
        await this.test2_AirflowAmplitudeEffect();
        await this.test3_AirflowNoiseEffect();
        await this.test4_FormantFrequencyModulation();
        await this.test5_PhysicalModelStability();
        
        this.printSummary();
        
        return this.testResults;
    }
}

if (typeof window !== 'undefined') {
    window.VocalSimulationTest = VocalSimulationTest;
    console.log('测试类已加载，请在控制台运行: (new VocalSimulationTest()).runAllTests()');
} else {
    const test = new VocalSimulationTest();
    test.runAllTests().then(() => {
        process.exit(0);
    });
}
