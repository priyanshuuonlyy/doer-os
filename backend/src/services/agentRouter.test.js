/**
 * Doer OS - Agent Router Test Suite
 * Executable via Node.js: node backend/src/services/agentRouter.test.js
 */
import assert from 'assert';
import { parseSystemIntent } from './agentRouter.js';

async function runTests() {
  console.log('--- Starting Agent Router Test Suite ---');

  try {
    // Test 1: Navigation commands
    console.log('Running: Navigation intent parsing...');
    const navIntent = parseSystemIntent('open settings');
    assert.ok(navIntent);
    assert.strictEqual(navIntent.intent, 'OPEN_PAGE');
    assert.strictEqual(navIntent.target, 'SETTINGS');
    console.log('✓ Navigation intent parsing Passed');

    // Test 2: Toggle sidebar
    console.log('Running: Sidebar intent parsing...');
    const sidebarIntent = parseSystemIntent('hide sidebar');
    assert.ok(sidebarIntent);
    assert.strictEqual(sidebarIntent.intent, 'TOGGLE_SIDEBAR');
    assert.strictEqual(sidebarIntent.action, 'HIDE');
    console.log('✓ Sidebar intent parsing Passed');

    // Test 3: Media controls
    console.log('Running: Media controls intent parsing...');
    const mediaIntent = parseSystemIntent('play music');
    assert.ok(mediaIntent);
    assert.strictEqual(mediaIntent.intent, 'MEDIA_CONTROL');
    assert.strictEqual(mediaIntent.action, 'PLAY');
    console.log('✓ Media controls intent parsing Passed');

    // Test 4: General conversational prompts
    console.log('Running: Conversation trigger bypass check...');
    const chatIntent = parseSystemIntent('what is the weather today?');
    assert.strictEqual(chatIntent, null);
    console.log('✓ Conversation trigger bypass check Passed');

    console.log('\n====================================');
    console.log('ALL MILESTONE 3 TESTS PASSED SUCCESSFULLY');
    console.log('====================================');

  } catch (error) {
    console.error('❌ Agent Router Test Failed:', error.message);
    process.exit(1);
  }
}

runTests();
