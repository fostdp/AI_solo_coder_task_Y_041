class AudioCompressor {
    static isNode() {
        return typeof Buffer !== 'undefined';
    }

    static float32ToPCM16(float32Data) {
        const pcm16Data = new Int16Array(float32Data.length);
        for (let i = 0; i < float32Data.length; i++) {
            let sample = float32Data[i];
            sample = Math.max(-1, Math.min(1, sample));
            pcm16Data[i] = Math.round(sample * 32767);
        }
        return pcm16Data;
    }

    static pcm16ToFloat32(pcm16Data) {
        const float32Data = new Float32Array(pcm16Data.length);
        for (let i = 0; i < pcm16Data.length; i++) {
            float32Data[i] = pcm16Data[i] / 32767;
        }
        return float32Data;
    }

    static compressDPCM(float32Data) {
        const pcm16Data = this.float32ToPCM16(float32Data);
        const compressed = [];
        let prev = 0;
        
        for (let i = 0; i < pcm16Data.length; i++) {
            const diff = pcm16Data[i] - prev;
            if (diff >= -128 && diff <= 127) {
                compressed.push(0, diff & 0xFF);
            } else {
                compressed.push(1);
                compressed.push((pcm16Data[i] >> 8) & 0xFF);
                compressed.push(pcm16Data[i] & 0xFF);
            }
            prev = pcm16Data[i];
        }
        
        return new Uint8Array(compressed);
    }

    static decompressDPCM(uint8Data) {
        const pcm16Data = new Int16Array(Math.floor(uint8Data.length * 0.6));
        let pcmIndex = 0;
        let prev = 0;
        
        for (let i = 0; i < uint8Data.length; i++) {
            const flag = uint8Data[i];
            if (flag === 0) {
                i++;
                let diff = uint8Data[i];
                if (diff > 127) diff -= 256;
                prev += diff;
                pcm16Data[pcmIndex++] = prev;
            } else {
                i++;
                const high = uint8Data[i];
                i++;
                const low = uint8Data[i];
                prev = (high << 8) | low;
                pcm16Data[pcmIndex++] = prev;
            }
        }
        
        const result = new Int16Array(pcmIndex);
        for (let i = 0; i < pcmIndex; i++) {
            result[i] = pcm16Data[i];
        }
        
        return this.pcm16ToFloat32(result);
    }

    static uint8ToBase64(uint8Data) {
        if (this.isNode()) {
            return Buffer.from(uint8Data).toString('base64');
        } else {
            let binary = '';
            for (let i = 0; i < uint8Data.length; i++) {
                binary += String.fromCharCode(uint8Data[i]);
            }
            return btoa(binary);
        }
    }

    static base64ToUint8(base64Data) {
        if (this.isNode()) {
            return Buffer.from(base64Data, 'base64');
        } else {
            const binary = atob(base64Data);
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i++) {
                bytes[i] = binary.charCodeAt(i);
            }
            return bytes;
        }
    }

    static compressAudio(float32Data) {
        const compressed = this.compressDPCM(float32Data);
        return this.uint8ToBase64(compressed);
    }

    static decompressAudio(base64Data) {
        const bytes = this.base64ToUint8(base64Data);
        return this.decompressDPCM(bytes);
    }

    static getCompressionRatio(originalSize, compressedSize) {
        return ((1 - compressedSize / originalSize) * 100).toFixed(1);
    }

    static compressAudioFromBase64(base64Audio) {
        const bytes = this.base64ToUint8(base64Audio);
        const float32Data = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4);
        return this.compressAudio(float32Data);
    }
}

module.exports = AudioCompressor;
