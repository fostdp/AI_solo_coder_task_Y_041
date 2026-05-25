class ADPCMCompressor {
    constructor() {
        this.index = 0;
        this.prevSample = 0;
        
        this.stepTable = [
            7, 8, 9, 10, 11, 12, 13, 14, 16, 17,
            19, 21, 23, 25, 28, 31, 34, 37, 41, 45,
            50, 55, 60, 66, 73, 80, 88, 97, 107, 118,
            130, 143, 157, 173, 190, 209, 230, 253, 279, 307,
            337, 371, 408, 449, 494, 544, 598, 658, 724, 796,
            876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066,
            2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358,
            5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899,
            15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767
        ];
        
        this.indexTable = [-1, -1, -1, -1, 2, 4, 6, 8];
    }
    
    reset() {
        this.index = 0;
        this.prevSample = 0;
    }
    
    encodeSample(sample) {
        const step = this.stepTable[this.index];
        let diff = sample - this.prevSample;
        let code = 0;
        
        if (diff >= 0) {
            code = 0;
        } else {
            code = 8;
            diff = -diff;
        }
        
        let tempStep = step;
        if (diff >= tempStep) {
            code |= 4;
            diff -= tempStep;
        }
        tempStep >>= 1;
        if (diff >= tempStep) {
            code |= 2;
            diff -= tempStep;
        }
        tempStep >>= 1;
        if (diff >= tempStep) {
            code |= 1;
            diff -= tempStep;
        }
        
        this.decodeSample(code);
        
        return code;
    }
    
    decodeSample(code) {
        const step = this.stepTable[this.index];
        let diff = step >> 3;
        
        if (code & 4) diff += step;
        if (code & 2) diff += step >> 1;
        if (code & 1) diff += step >> 2;
        
        if (code & 8) {
            this.prevSample -= diff;
        } else {
            this.prevSample += diff;
        }
        
        if (this.prevSample > 32767) this.prevSample = 32767;
        else if (this.prevSample < -32768) this.prevSample = -32768;
        
        this.index += this.indexTable[code & 7];
        if (this.index < 0) this.index = 0;
        else if (this.index > 88) this.index = 88;
        
        return this.prevSample;
    }
    
    static float32ToInt16(float32Data) {
        const int16Data = new Int16Array(float32Data.length);
        for (let i = 0; i < float32Data.length; i++) {
            let sample = float32Data[i];
            sample = Math.max(-1, Math.min(1, sample));
            int16Data[i] = Math.round(sample * 32767);
        }
        return int16Data;
    }
    
    static int16ToFloat32(int16Data) {
        const float32Data = new Float32Array(int16Data.length);
        for (let i = 0; i < int16Data.length; i++) {
            float32Data[i] = int16Data[i] / 32767;
        }
        return float32Data;
    }
    
    compress(float32Data) {
        const int16Data = ADPCMCompressor.float32ToInt16(float32Data);
        return this.compressInt16(int16Data);
    }
    
    compressInt16(int16Data) {
        this.reset();
        const byteLength = Math.ceil(int16Data.length / 2);
        const compressed = new Uint8Array(byteLength);
        let byteIndex = 0;
        let nibbleBuffer = 0;
        let isHighNibble = true;
        
        for (let i = 0; i < int16Data.length; i++) {
            const code = this.encodeSample(int16Data[i]);
            
            if (isHighNibble) {
                nibbleBuffer = (code & 0x0F) << 4;
            } else {
                nibbleBuffer |= (code & 0x0F);
                compressed[byteIndex++] = nibbleBuffer;
            }
            
            isHighNibble = !isHighNibble;
        }
        
        if (!isHighNibble) {
            compressed[byteIndex] = nibbleBuffer;
        }
        
        return compressed;
    }
    
    decompress(compressedData, originalLength) {
        this.reset();
        const int16Data = new Int16Array(originalLength);
        let sampleIndex = 0;
        
        for (let i = 0; i < compressedData.length && sampleIndex < originalLength; i++) {
            const byte = compressedData[i];
            
            const highCode = (byte >> 4) & 0x0F;
            int16Data[sampleIndex++] = this.decodeSample(highCode);
            
            if (sampleIndex < originalLength) {
                const lowCode = byte & 0x0F;
                int16Data[sampleIndex++] = this.decodeSample(lowCode);
            }
        }
        
        return ADPCMCompressor.int16ToFloat32(int16Data);
    }
    
    static getCompressionRatio(originalSamples, compressedBytes) {
        const originalBytes = originalSamples * 4;
        return ((1 - compressedBytes / originalBytes) * 100).toFixed(1);
    }
}

class AudioStorage {
    constructor() {
        this.compressor = new ADPCMCompressor();
    }
    
    encodeAudio(float32Data) {
        const compressed = this.compressor.compress(float32Data);
        const base64 = Buffer.from(compressed).toString('base64');
        return {
            data: base64,
            format: 'adpcm',
            originalLength: float32Data.length,
            compressedSize: compressed.length,
            ratio: ADPCMCompressor.getCompressionRatio(float32Data.length, compressed.length)
        };
    }
    
    decodeAudio(base64Data, originalLength) {
        const compressed = Buffer.from(base64Data, 'base64');
        return this.compressor.decompress(compressed, originalLength);
    }
    
    encodeAudioToWAV(float32Data, sampleRate = 44100) {
        const int16Data = ADPCMCompressor.float32ToInt16(float32Data);
        const byteRate = sampleRate * 2;
        const blockAlign = 2;
        const bitsPerSample = 16;
        const dataSize = int16Data.length * 2;
        const fileSize = 36 + dataSize;
        
        const buffer = Buffer.alloc(44 + dataSize);
        let offset = 0;
        
        buffer.write('RIFF', offset); offset += 4;
        buffer.writeUInt32LE(fileSize, offset); offset += 4;
        buffer.write('WAVE', offset); offset += 4;
        
        buffer.write('fmt ', offset); offset += 4;
        buffer.writeUInt32LE(16, offset); offset += 4;
        buffer.writeUInt16LE(1, offset); offset += 2;
        buffer.writeUInt16LE(1, offset); offset += 2;
        buffer.writeUInt32LE(sampleRate, offset); offset += 4;
        buffer.writeUInt32LE(byteRate, offset); offset += 4;
        buffer.writeUInt16LE(blockAlign, offset); offset += 2;
        buffer.writeUInt16LE(bitsPerSample, offset); offset += 2;
        
        buffer.write('data', offset); offset += 4;
        buffer.writeUInt32LE(dataSize, offset); offset += 4;
        
        for (let i = 0; i < int16Data.length; i++) {
            buffer.writeInt16LE(int16Data[i], offset);
            offset += 2;
        }
        
        return buffer.toString('base64');
    }
}

module.exports = { ADPCMCompressor, AudioStorage };
