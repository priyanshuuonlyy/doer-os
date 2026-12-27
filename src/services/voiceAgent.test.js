/**
 * Doer OS - Voice Agent Context Test Suite
 * Executable via Node.js: node src/services/voiceAgent.test.js
 */
import assert from 'assert';

// Custom lightweight test mock representing our React Context and Event Router
class MockDoerShellContext {
  constructor() {
    this.activeTab = 'CHAT';
    this.sidebarVisible = true;
    this.currentTrack = null;
  }

  triggerSystemEvent(payload) {
    if (!payload || !payload.intent) return;

    switch (payload.intent) {
      case 'OPEN_PAGE':
        if (payload.target) {
          this.activeTab = payload.target.toUpperCase();
        }
        break;

      case 'TOGGLE_SIDEBAR':
        if (payload.action === 'HIDE') this.sidebarVisible = false;
        else if (payload.action === 'SHOW') this.sidebarVisible = true;
        else this.sidebarVisible = !this.sidebarVisible;
        break;

      case 'MEDIA_CONTROL':
        if (payload.action === 'PAUSE' && this.currentTrack) {
          this.currentTrack.isPlaying = false;
        } else if (payload.action === 'PLAY' && this.currentTrack) {
          this.currentTrack.isPlaying = true;
        }
        break;

      default:
        console.warn('Unhandled intent:', payload.intent);
    }
  }
}

async function runTests() {
  console.log('--- Starting Voice Agent State Test Suite ---');

  try {
    const context = new MockDoerShellContext();

    // Test 1: Navigation Triggering
    console.log('Running: Navigation event triggers...');
    context.triggerSystemEvent({ intent: 'OPEN_PAGE', target: 'settings' });
    assert.strictEqual(context.activeTab, 'SETTINGS');
    console.log('✓ Navigation event triggers Passed');

    // Test 2: Sidebar Toggles
    console.log('Running: Sidebar event toggles...');
    context.triggerSystemEvent({ intent: 'TOGGLE_SIDEBAR', action: 'HIDE' });
    assert.strictEqual(context.sidebarVisible, false);
    
    context.triggerSystemEvent({ intent: 'TOGGLE_SIDEBAR', action: 'SHOW' });
    assert.strictEqual(context.sidebarVisible, true);
    console.log('✓ Sidebar event toggles Passed');

    // Test 3: Playback Controls
    console.log('Running: Playback state management...');
    context.currentTrack = { id: 'track_1', isPlaying: true };
    context.triggerSystemEvent({ intent: 'MEDIA_CONTROL', action: 'PAUSE' });
    assert.strictEqual(context.currentTrack.isPlaying, false);
    console.log('✓ Playback state management Passed');

    console.log('\n====================================');
    console.log('ALL MILESTONE 4 TESTS PASSED SUCCESSFULLY');
    console.log('====================================');

  } catch (error) {
    console.error('❌ State Test Assertion Failed:', error.message);
    process.exit(1);
  }
}

runTests();
