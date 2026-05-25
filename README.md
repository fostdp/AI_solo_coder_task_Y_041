# 声带振动与语音共振模拟系统

## 项目概述

这是一个完整的全栈应用，用于模拟声带振动和语音共振过程。系统采用简化的质量-弹簧物理模型来模拟声带振动，并使用滤波器实现声道共振峰。

## 功能特性

### 前端功能
1. **喉部与声道剖面可视化** - 使用Canvas实时绘制声道结构
2. **声带振动物理模拟** - 质量-弹簧模型实现声带振动
3. **实时参数调节**
   - 声带张力 (Tension)
   - 气流速度 (Airflow)
   - 基频 (F0)
   - 共振峰频率 (F1, F2, F3)
4. **语音合成与播放** - 基于Web Audio API的实时音频合成
5. **声门波形显示** - 实时显示声门波形状
6. **频谱分析** - 实时FFT频谱显示
7. **参数保存与加载** - 保存声学参数配置
8. **语音样本录制** - 录制合成的语音样本

### 后端功能
1. **RESTful API接口** - Express.js构建的API服务
2. **SQLite数据库** - 存储声学参数和语音样本
3. **CORS支持** - 跨域请求处理
4. **数据持久化** - 参数和样本的CRUD操作

## 项目结构

```
Y_041/
├── backend/
│   ├── package.json      # 后端依赖配置
│   ├── server.js         # Express服务器主文件
│   └── database.js       # SQLite数据库初始化
└── frontend/
    ├── index.html        # 主页面
    ├── style.css         # 样式文件
    └── app.js            # 前端核心逻辑
```

## 安装与运行

### 后端设置

1. 进入后端目录：
```bash
cd backend
```

2. 安装依赖：
```bash
npm install
```

3. 启动服务器：
```bash
node server.js
```

服务器将在 http://localhost:3001 运行

### 前端设置

直接在浏览器中打开 `frontend/index.html` 文件即可。

> 注意：由于浏览器的安全策略，建议使用本地HTTP服务器提供前端文件，例如：
> - Python: `python -m http.server`
> - Node.js: 使用 `http-server` 包
> - VS Code: 使用 Live Server 扩展

## API接口

### 声学参数 (Parameters)

- `GET /api/params` - 获取所有参数配置
- `POST /api/params` - 保存新的参数配置
- `GET /api/params/:id` - 获取指定ID的参数
- `DELETE /api/params/:id` - 删除指定参数

### 语音样本 (Samples)

- `GET /api/samples` - 获取所有语音样本
- `POST /api/samples` - 保存新的语音样本
- `DELETE /api/samples/:id` - 删除指定样本

## 技术实现

### 物理模型

使用简化的质量-弹簧阻尼模型：
```
加速度 = (弹簧力 + 气动力 + 阻尼力) / 质量
速度 += 加速度 * 时间步长
位置 += 速度 * 时间步长
```

### 声门波模型

采用LF模型（Liljencrants-Fant）的简化版本：
- 开启相：上升余弦曲线
- 闭合相：下降余弦曲线
- 闭合期：零输出

### 声道滤波器

使用三个级联的带通滤波器（BiquadFilter）来模拟F1、F2、F3三个共振峰。

## 共振峰参考值

| 元音 | F1 (Hz) | F2 (Hz) | F3 (Hz) |
|------|---------|---------|---------|
| /i/  | 270     | 2290    | 3010    |
| /e/  | 530     | 1840    | 2480    |
| /a/  | 730     | 1090    | 2440    |
| /o/  | 570     | 840     | 2410    |
| /u/  | 300     | 870     | 2240    |

## 使用说明

1. 点击"开始发声"按钮启动音频合成
2. 调节各个滑块参数观察效果：
   - 增加声带张力 → 提高音高
   - 增加气流速度 → 提高音量
   - 调整F1/F2/F3 → 改变音色（元音）
3. 观察左侧声道剖面图中声带的振动
4. 观察中间的声门波形和频谱分析
5. 点击"保存参数"保存当前配置
6. 点击"录制样本"录制语音（需要先开始发声）

## 技术栈

**前端:**
- HTML5 Canvas
- CSS3 (Grid, Flexbox)
- Web Audio API
- JavaScript (ES6+)

**后端:**
- Node.js
- Express.js
- SQLite3
- CORS middleware
