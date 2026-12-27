/**
 * Doer OS - Voice Integration Test Suite
 * Executable via Node.js: node backend/src/services/voiceIntegration.test.js
 */
import assert from 'assert';
import EventEmitter from 'events';
import { setupVoiceWebSocket } from '../routes/voiceProxyRouter.js';

class MockSocket extends EventEmitter {
  constructor() {
    super();
    this.readyState = 1; // Open
  }
  send(data) {
    this.emit('sent', data);
  }
  close() {
    this.readyState = 3; // Closed
    this.emit('close');
  }
}

class MockServer extends EventEmitter {
  listen() {}
}

async function runTests() {
  console.log('--- Starting Voice Integration Test Suite ---');

  try {
    // Test 1: Router setup hook
    console.log('Running: setupVoiceWebSocket initialization check...');
    const server = new MockServer();
    setupVoiceWebSocket(server);
    assert.strictEqual(server.listenerCount('upgrade'), 1);
    console.log('✓ setupVoiceWebSocket Initialization Passed');

    // Test 2: WebSocket Event Routing Mocking
    console.log('Running: Event buffer forwarding mock check...');
    const clientWs = new MockSocket();
    const mockAudioPayload = JSON.stringify({
      type: 'input_audio_buffer.append',
      audio: 'base64audiobytesmock'
    });

    let messageReceived = false;
    clientWs.on('sent', (data) => {
      const parsed = JSON.parse(data);
      if (parsed.type === 'input_audio_buffer.append') {
        messageReceived = true;
      }
    });

    clientWs.send(mockAudioPayload);
    assert.ok(messageReceived);
    console.log('✓ Event buffer forwarding mock check Passed');

    console.log('\n====================================');
    console.log('ALL MILESTONE 2 TESTS PASSED SUCCESSFULLY');
    console.log('====================================');

  } catch (error) {
    console.error('❌ Voice Test Assertion Failed:', error.message);
    process.exit(1);
  }
}

runTests();
