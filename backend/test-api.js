const http = require('http');
const fs = require('fs');
const path = require('path');

const BASE_URL = 'http://localhost:3001';
const testResults = [];

function logTest(name, passed, message, data = null) {
    const result = { name, passed, message, data, timestamp: new Date().toISOString() };
    testResults.push(result);
    console.log(`[${passed ? 'PASS' : 'FAIL'}] ${name}: ${message}`);
    if (data) console.log('  Data:', JSON.stringify(data, null, 2));
}

function request(method, endpoint, data = null) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: 'localhost',
            port: 3001,
            path: endpoint,
            method: method,
            headers: {
                'Content-Type': 'application/json'
            }
        };

        const req = http.request(options, (res) => {
            let body = '';
            res.on('data', (chunk) => body += chunk);
            res.on('end', () => {
                try {
                    resolve({ status: res.statusCode, data: JSON.parse(body) });
                } catch (e) {
                    resolve({ status: res.statusCode, data: body });
                }
            });
        });

        req.on('error', reject);
        
        if (data) {
            req.write(JSON.stringify(data));
        }
        req.end();
    });
}

async function test1_ParameterCRUD() {
    console.log('\n=== Test 1: 声学参数CRUD操作 ===');
    
    let paramId;
    
    try {
        const testParam = {
            name: '测试参数_' + Date.now(),
            vocal_cord_tension: 0.6,
            airflow_speed: 0.7,
            f1_frequency: 500,
            f2_frequency: 1500,
            f3_frequency: 2500
        };
        
        const createRes = await request('POST', '/api/params', testParam);
        const createSuccess = createRes.status === 200 && createRes.data.id;
        paramId = createRes.data?.id;
        
        logTest('创建参数记录', createSuccess, 
            createSuccess ? '参数创建成功' : '参数创建失败',
            { status: createRes.status, response: createRes.data });
        
        if (!createSuccess) return false;

        const getRes = await request('GET', `/api/params/${paramId}`);
        const getSuccess = getRes.status === 200 && getRes.data.name === testParam.name;
        
        logTest('读取参数记录', getSuccess,
            getSuccess ? '参数读取正确' : '参数读取失败',
            { status: getRes.status, response: getRes.data });

        const listRes = await request('GET', '/api/params');
        const listSuccess = listRes.status === 200 && Array.isArray(listRes.data);
        
        logTest('列出所有参数', listSuccess,
            listSuccess ? `成功获取 ${listRes.data.length} 条参数记录` : '参数列表获取失败',
            { status: listRes.status, count: listRes.data?.length });

        return createSuccess && getSuccess && listSuccess;
        
    } catch (error) {
        logTest('参数CRUD操作', false, '测试过程出错: ' + error.message);
        return false;
    }
}

async function test2_SampleStorage() {
    console.log('\n=== Test 2: 语音样本存储测试 ===');
    
    try {
        const audioData = generateTestAudioData();
        const base64Audio = Buffer.from(audioData.buffer).toString('base64');
        
        const sample = {
            name: '测试样本_' + Date.now(),
            param_id: null,
            audio_data: base64Audio,
            duration: 1.5
        };
        
        const createRes = await request('POST', '/api/samples', sample);
        const createSuccess = createRes.status === 200 && createRes.data.id;
        
        logTest('存储语音样本', createSuccess,
            createSuccess ? '样本存储成功' : '样本存储失败',
            { status: createRes.status, sampleId: createRes.data?.id });

        const listRes = await request('GET', '/api/samples');
        const listSuccess = listRes.status === 200 && Array.isArray(listRes.data);
        
        logTest('列出所有样本', listSuccess,
            listSuccess ? `成功获取 ${listRes.data.length} 条样本记录` : '样本列表获取失败',
            { status: listRes.status, count: listRes.data?.length });

        if (listSuccess && listRes.data.length > 0) {
            const storedSample = listRes.data[0];
            const audioValid = storedSample.audio_data && storedSample.audio_data.length > 0;
            const durationValid = storedSample.duration > 0;
            
            logTest('音频数据完整性', audioValid && durationValid,
                audioValid && durationValid ? '音频数据完整存储' : '音频数据存在缺失',
                { 
                    hasAudioData: audioValid, 
                    hasDuration: durationValid,
                    audioDataLength: storedSample.audio_data?.length || 0
                });
        }

        return createSuccess && listSuccess;
        
    } catch (error) {
        logTest('样本存储测试', false, '测试过程出错: ' + error.message);
        return false;
    }
}

function generateTestAudioData() {
    const sampleRate = 44100;
    const duration = 0.5;
    const samples = new Float32Array(Math.floor(sampleRate * duration));
    
    for (let i = 0; i < samples.length; i++) {
        const t = i / sampleRate;
        samples[i] = Math.sin(2 * Math.PI * 150 * t) * 0.3;
    }
    
    return samples;
}

async function test3_DatabaseIntegrity() {
    console.log('\n=== Test 3: 数据库完整性测试 ===');
    
    try {
        const dbPath = path.join(__dirname, 'vocal_simulation.db');
        const dbExists = fs.existsSync(dbPath);
        
        logTest('数据库文件存在', dbExists,
            dbExists ? '数据库文件已创建' : '数据库文件不存在',
            { dbPath, exists: dbExists });

        if (dbExists) {
            const stats = fs.statSync(dbPath);
            const sizeValid = stats.size > 0;
            
            logTest('数据库文件非空', sizeValid,
                sizeValid ? `数据库大小: ${(stats.size / 1024).toFixed(2)} KB` : '数据库文件为空',
                { size: stats.size });
                
            return sizeValid;
        }
        
        return false;
        
    } catch (error) {
        logTest('数据库完整性', false, '测试过程出错: ' + error.message);
        return false;
    }
}

async function test4_AudioFormatValidation() {
    console.log('\n=== Test 4: 音频格式验证 ===');
    
    try {
        const testData = generateTestAudioData();
        
        const float32Valid = testData instanceof Float32Array;
        const rangeValid = Array.from(testData).every(s => Math.abs(s) <= 1.0);
        
        const encoded = Buffer.from(testData.buffer).toString('base64');
        const encodedValid = typeof encoded === 'string' && encoded.length > 0;
        
        const decoded = new Float32Array(Buffer.from(encoded, 'base64').buffer);
        const decodeValid = decoded.length === testData.length;
        
        const allValid = float32Valid && rangeValid && encodedValid && decodeValid;
        
        logTest('音频格式验证', allValid,
            allValid ? '音频格式编码解码正确' : '音频格式存在问题',
            { float32Valid, rangeValid, encodedValid, decodeValid });
            
        return allValid;
        
    } catch (error) {
        logTest('音频格式验证', false, '测试过程出错: ' + error.message);
        return false;
    }
}

async function test5_DeleteOperations() {
    console.log('\n=== Test 5: 删除操作测试 ===');
    
    try {
        const paramRes = await request('GET', '/api/params');
        if (paramRes.status === 200 && paramRes.data.length > 0) {
            const paramId = paramRes.data[0].id;
            const deleteRes = await request('DELETE', `/api/params/${paramId}`);
            
            logTest('删除参数记录', deleteRes.status === 200,
                deleteRes.status === 200 ? '参数删除成功' : '参数删除失败',
                { status: deleteRes.status });
        }

        const sampleRes = await request('GET', '/api/samples');
        if (sampleRes.status === 200 && sampleRes.data.length > 0) {
            const sampleId = sampleRes.data[0].id;
            const deleteRes = await request('DELETE', `/api/samples/${sampleId}`);
            
            logTest('删除样本记录', deleteRes.status === 200,
                deleteRes.status === 200 ? '样本删除成功' : '样本删除失败',
                { status: deleteRes.status });
        }

        return true;
        
    } catch (error) {
        logTest('删除操作测试', false, '测试过程出错: ' + error.message);
        return false;
    }
}

function printSummary() {
    console.log('\n' + '='.repeat(60));
    console.log('                    后端API测试报告');
    console.log('='.repeat(60));
    
    const passed = testResults.filter(r => r.passed).length;
    const total = testResults.length;
    
    console.log(`\n总测试数: ${total}`);
    console.log(`通过: ${passed}`);
    console.log(`失败: ${total - passed}`);
    console.log(`通过率: ${((passed / total) * 100).toFixed(1)}%`);
    
    console.log('\n详细结果:');
    testResults.forEach((result, index) => {
        const status = result.passed ? '✓' : '✗';
        console.log(`${status} ${index + 1}. ${result.name}`);
        console.log(`   ${result.message}`);
    });
    
    console.log('\n' + '='.repeat(60));
    
    const report = {
        summary: { total, passed, failed: total - passed },
        results: testResults,
        generatedAt: new Date().toISOString()
    };
    
    fs.writeFileSync(
        path.join(__dirname, 'test-report.json'),
        JSON.stringify(report, null, 2)
    );
    console.log('\n详细报告已保存至: test-report.json');
}

async function runAllTests() {
    console.log('开始运行后端API测试...');
    console.log('确保后端服务器已启动 (node server.js)');
    console.log('='.repeat(60));
    
    await test1_ParameterCRUD();
    await test2_SampleStorage();
    await test3_DatabaseIntegrity();
    await test4_AudioFormatValidation();
    await test5_DeleteOperations();
    
    printSummary();
}

runAllTests().catch(console.error);
