/**
 * Doer OS - PCM AudioWorklet Processor
 * Converts Float32 microphone input samples to 16-bit linear PCM on a background thread.
 */
class PCMProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    if (!input || !input[0]) return true;

    // Capture single channel input buffer
    const channelData = input[0];
    const length = channelData.length;

    // Convert Float32 samples to Int16 PCM array
    const pcm16 = new Int16Array(length);
    for (let i = 0; i < length; i++) {
      const s = Math.max(-1, Math.min(1, channelData[i]));
      pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
    }

    // Post PCM buffer data back to the main UI context thread
    this.port.postMessage(pcm16.buffer, [pcm16.buffer]);

    return true;
  }
}

registerProcessor('pcm-processor', PCMProcessor);
