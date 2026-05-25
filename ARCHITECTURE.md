# 声带振动与语音共振模拟系统 - 架构文档

## 概述

本系统采用模块化设计，将声门波生成（声带振动）和声道滤波（共振峰处理）分离为独立模块，通过管线模式串联，实现高可维护性和可扩展性。

---

## 模块架构图

```
┌─────────────────────────────────────────────────────────────────┐
│                      AudioPipeline (管线)                         │
│  ┌───────────┐     ┌───────────┐     ┌───────────┐            │
│  │ VocalFold │────▶│ VocalTract│────▶│ Effects   │────▶ Output │
│  │ (声源)    │     │ (声道)    │     │ (效果器)  │            │
│  └───────────┘     └───────────┘     └───────────┘            │
└─────────────────────────────────────────────────────────────────┘
```

---

## 核心模块详解

### 1. VocalFold 声带振动模块

**文件:** `frontend/modules/VocalFold.js`

**职责:**
- 模拟声带的物理振动
- 生成声门波（glottal flow）
- 处理张力、气流速度等参数

**物理模型:**
- 质量-弹簧-阻尼系统
- 振动方程: `加速度 = (弹簧力 + 气动力 + 阻尼力) / 质量`
- 弹簧力: `-张力 × 位置系数 × 位置`
- 气动力: `气流 × 增益 × (1 - |位置|)`

**API接口:**

| 方法 | 参数 | 说明 |
|------|------|------|
| `constructor(options)` | sampleRate, tension, airflow, f0 | 初始化声带 |
| `setTension(value)` | 张力值 (0-1) | 设置声带张力 |
| `setAirflow(value)` | 气流值 (0-1) | 设置气流速度 |
| `setF0(value)` | 基频 (Hz) | 设置振动基频 |
| `processSample()` | 无 | 生成单采样声门波 |
| `processBlock(numSamples)` | 采样数 | 生成批量声门波 |
| `getState()` | 无 | 获取当前物理状态 |
| `reset()` | 无 | 重置物理状态 |

**状态对象:**
```javascript
{
    position: number,      // 声带位置
    velocity: number,      // 振动速度
    isVibrating: boolean,  // 是否在振动
    tension: number,       // 当前张力
    airflow: number        // 当前气流
}
```

---

### 2. VocalTract 声道滤波模块

**文件:** `frontend/modules/VocalTract.js`

**职责:**
- 模拟声道的共振特性
- 实现三个级联的共振峰滤波器
- 处理参数平滑过渡

**滤波模型:**
- 二阶IIR带通滤波器
- 共振峰F1: 200-1000 Hz (主要元音高度)
- 共振峰F2: 800-2500 Hz (主要元音前后)
- 共振峰F3: 2000-3500 Hz (音色细节)

**参数平滑:**
- 指数平滑算法: `current += (target - current) × alpha`
- 平滑系数 alpha = 0.05 (约20个处理块达到目标值的90%)

**API接口:**

| 方法 | 参数 | 说明 |
|------|------|------|
| `constructor(options)` | sampleRate, f1, f2, f3, smoothingFactor | 初始化声道 |
| `setF1(freq)` | 频率 (Hz) | 设置F1共振峰 |
| `setF2(freq)` | 频率 (Hz) | 设置F2共振峰 |
| `setF3(freq)` | 频率 (Hz) | 设置F3共振峰 |
| `setSmoothingFactor(alpha)` | 平滑系数 (0-1) | 设置过渡平滑度 |
| `setAudioContext(ctx)` | WebAudio上下文 | 关联音频上下文 |
| `processSample(input)` | 输入采样 | 处理单采样滤波 |
| `processBlock(inputBlock)` | 输入数组 | 处理批量滤波 |
| `getFormants()` | 无 | 获取目标和当前共振峰 |
| `createWebAudioFilters()` | 无 | 创建WebAudio滤波器节点 |
| `connectFilters(inputNode)` | 输入节点 | 连接级联滤波器 |
| `dispose()` | 无 | 释放资源 |

**共振峰对象:**
```javascript
{
    target: { f1: 500, f2: 1500, f3: 2500 },    // 目标值
    current: { f1: 500, f2: 1500, f3: 2500 }    // 平滑后的当前值
}
```

---

### 3. AudioPipeline 音频处理管线

**文件:** `frontend/modules/AudioPipeline.js`

**职责:**
- 串联各音频处理模块
- 管理音频生命周期
- 统一处理回调和状态管理

**管线流程:**
```
输入 → VocalFold(生成声门波) → VocalTract(共振峰滤波) 
     → Effects(效果器链) → 输出 + 波形记录
```

**API接口:**

| 方法 | 参数 | 说明 |
|------|------|------|
| `constructor(options)` | sampleRate | 初始化管线 |
| `setAudioContext(ctx)` | WebAudio上下文 | 设置音频上下文 |
| `setVocalFold(module)` | VocalFold实例 | 设置声门源模块 |
| `setVocalTract(module)` | VocalTract实例 | 设置声道模块 |
| `addEffect(module)` | 效果器模块 | 添加效果器到链尾 |
| `removeEffect(index)` | 索引 | 移除效果器 |
| `clearEffects()` | 无 | 清空效果器链 |
| `onProcess(callback)` | 回调函数 | 每处理块后回调 |
| `processSample(input)` | 输入采样 | 执行单采样完整管线 |
| `processBlock(numSamples, input)` | 采样数, 可选输入 | 执行批量处理 |
| `start()` | 无 | 启动音频处理 |
| `stop()` | 无 | 停止音频处理 |
| `getWaveform()` | 无 | 获取波形历史 |
| `getSpectrumData()` | 无 | 获取FFT频谱数据 |
| `getState()` | 无 | 获取完整状态快照 |
| `reset()` | 无 | 重置所有模块状态 |
| `dispose()` | 无 | 释放所有资源 |

**状态快照对象:**
```javascript
{
    isPlaying: boolean,
    vocalFoldState: { position, velocity, isVibrating, tension, airflow },
    formants: { target: { f1, f2, f3 }, current: { f1, f2, f3 } },
    waveform: Float32Array(500)
}
```

---

## 主应用集成

**文件:** `frontend/app.js`

**集成方式:**

1. **初始化模块** (行23-45):
```javascript
initAudioModules() {
    this.vocalFold = new VocalFold({...});
    this.vocalTract = new VocalTract({...});
    this.pipeline = new AudioPipeline({...});
    
    this.pipeline.setVocalFold(this.vocalFold);
    this.pipeline.setVocalTract(this.vocalTract);
}
```

2. **参数绑定** (行87-134):
   - 滑块事件 → 调用对应模块的setter方法
   - 例如: `this.vocalFold.setTension(value)`

3. **音频启动** (行152-168):
```javascript
startAudio() {
    this.audioContext = new AudioContext();
    // 更新各模块的sampleRate
    this.pipeline.setAudioContext(this.audioContext);
    this.pipeline.start();
}
```

4. **回调处理** (行144-149):
```javascript
this.pipeline.onProcess((state) => {
    // 处理录制、可视化更新等
});
```

---

## 模块间数据流向

```
用户输入 (滑块事件)
    ↓
    ├─→ VocalFold.setTension() / setAirflow()
    │     ↓ 物理模拟
    │     声门波信号
    │
    └─→ VocalTract.setF1/F2/F3()
          ↓ 参数平滑
          滤波器系数更新
          ↓
AudioPipeline.processBlock()
    ↓ 按顺序处理
VocalFold.processSample() → 声门波
    ↓
VocalTract.processSample() → 滤波后的语音
    ↓
Effects... → 效果处理
    ↓
输出 → 扬声器 + 波形可视化 + 频谱显示
```

---

## 扩展性设计

### 添加新的效果器

任何实现以下接口的对象都可作为效果器添加到管线:

```javascript
class MyEffect {
    processSample(inputSample) {
        // 处理逻辑
        return processedSample;
    }
    
    // 可选: 批量处理优化
    processBlock(inputArray) {
        const output = new Float32Array(inputArray.length);
        for (let i = 0; i < inputArray.length; i++) {
            output[i] = this.processSample(inputArray[i]);
        }
        return output;
    }
}

// 使用
pipeline.addEffect(new MyEffect());
```

**示例效果器类型:**
- ✅ 混响 (Reverb)
- ✅ 延迟 (Delay)
- ✅ 失真 (Distortion)
- ✅ 噪声门 (NoiseGate)
- ✅ 压缩器 (Compressor)
- ✅ 均衡器 (EQ)

---

### 替换声带模型

可以替换为更复杂的物理模型，只需保持相同的API接口:

```javascript
class AdvancedVocalFold {
    // 双质量模型、有限元模型等
    processSample() {
        // 返回声门波采样
    }
}

pipeline.setVocalFold(new AdvancedVocalFold());
```

---

## 性能优化

### 1. 缓存计算结果
- 滤波器系数在参数不变时缓存
- 物理模型系数批量预计算

### 2. 批量处理优化
- 优先使用`processBlock`而非多次调用`processSample`
- 利用TypedArray的连续内存特性

### 3. 平滑参数更新
- 避免每一帧都更新滤波器系数
- 指数平滑减少高频抖动

---

## 测试策略

### 单元测试
- 测试VocalFold的零输入响应
- 测试VocalTract的频率响应
- 测试参数边界条件

### 集成测试
- 测试管线的信号完整性
- 测试模块间交互
- 测试启停流程

### 验证指标
- ✅ 声门波周期性
- ✅ 共振峰频率准确性
- ✅ 平滑过渡无咔哒声
- ✅ 零张力时输出为零

---

## 浏览器兼容性

| 特性 | 要求 |
|------|------|
| Web Audio API | Chrome 10+, Firefox 25+, Safari 6+ |
| Float32Array | 所有现代浏览器 |
| TypedArray | 所有现代浏览器 |

---

## 未来扩展方向

1. **声道模型增强**
   - 加入声道截面积函数
   - 实现波导数字滤波器模型
   
2. **声带模型改进**
   - 双质量模型
   - 接触压力模拟
   
3. **实时语音分析**
   - 基频检测 (pitch detection)
   - 共振峰跟踪
   
4. **UI增强**
   - 交互式声道形状编辑
   - 可视化参数调节面板
