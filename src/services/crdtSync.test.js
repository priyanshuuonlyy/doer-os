/**
 * Doer OS - Multi-Device Synchronization & CRDT Broker Test Suite
 * Executable via Node.js: node src/services/crdtSync.test.js
 */

import assert from 'assert';
import { NoteCRDT, WidgetPositionsCRDT, TabLayoutCRDT, CrdtSyncManager } from './crdtSync.js';

// Helper to simulate small pauses for timestamp progress if needed
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function runTests() {
  console.log('========================================================');
  console.log('    DOER OS - Milestone 6: Multi-Device Sync & CRDT     ');
  console.log('========================================================\n');

  try {
    // -------------------------------------------------------------------------
    // TEST GROUP 1: NoteCRDT - Collaborative Text & RGA Sequence Logic
    // -------------------------------------------------------------------------
    console.log('▶ Running: NoteCRDT Sequence & History Tests...');

    // Test 1.1: Basic character insertion and text retrieval
    {
      const note = new NoteCRDT('note_1', 'device_A');
      note.insertText(0, 'Hello');
      assert.strictEqual(note.getText(), 'Hello');
      note.insertText(5, ' World');
      assert.strictEqual(note.getText(), 'Hello World');
      
      // Delete " World" (index 5, length 6)
      note.deleteText(5, 6);
      assert.strictEqual(note.getText(), 'Hello');
      console.log('  ✓ Basic insert, append, and delete operations passed.');
    }

    // Test 1.2: Commutative concurrent insertions (RGA sibling ordering tie-breaker)
    {
      // We start with character 'a'
      const stateA = new NoteCRDT('note_2', 'device_A');
      stateA.insertText(0, 'a');
      const baseState = stateA.exportState();

      // Device A inserts 'b' after 'a'
      const clientA = new NoteCRDT('note_2', 'device_A', JSON.parse(JSON.stringify(baseState)));
      clientA.insertText(1, 'b'); // clientA has 'ab'

      // Device B inserts 'c' after 'a' concurrently
      const clientB = new NoteCRDT('note_2', 'device_B', JSON.parse(JSON.stringify(baseState)));
      clientB.insertText(1, 'c'); // clientB has 'ac'

      // Merge clientB state into clientA
      clientA.merge(clientB);
      const textA = clientA.getText();

      // Merge clientA state into clientB
      clientB.merge(clientA);
      const textB = clientB.getText();

      // Commutativity: both must end up with the same string
      assert.strictEqual(textA, textB);
      // Let's assert the exact merged value.
      // Sibling elements: 'b'@device_A (clock 2) and 'c'@device_B (clock 2).
      // Since clocks are equal (both are 2), the tie-breaker is deviceId descending.
      // 'device_B' > 'device_A', so 'c' must come before 'b'.
      // Therefore, the text must be 'acb'.
      assert.strictEqual(textA, 'acb');
      console.log('  ✓ Concurrent insertions resolved deterministically: ' + textA);
    }

    // Test 1.3: Concurrent edits with deletions
    {
      const stateA = new NoteCRDT('note_3', 'device_A');
      stateA.insertText(0, 'abcdef');
      const base = stateA.exportState();

      // Client A deletes 'bc' (index 1, length 2) -> 'adef'
      const clientA = new NoteCRDT('note_3', 'device_A', JSON.parse(JSON.stringify(base)));
      clientA.deleteText(1, 2);

      // Client B concurrently deletes 'de' (index 3, length 2) -> 'abcf'
      const clientB = new NoteCRDT('note_3', 'device_B', JSON.parse(JSON.stringify(base)));
      clientB.deleteText(3, 2);

      clientA.merge(clientB);
      clientB.merge(clientA);

      // Both should merge to 'af'
      assert.strictEqual(clientA.getText(), 'af');
      assert.strictEqual(clientB.getText(), 'af');
      console.log('  ✓ Concurrent deletions merged successfully.');
    }

    // Test 1.4: Title LWW metadata updates
    {
      const noteA = new NoteCRDT('note_4', 'device_A');
      const noteB = new NoteCRDT('note_4', 'device_B');

      noteA.setTitle('First Title');
      await delay(10); // ensure time difference
      noteB.setTitle('Second Title');

      noteA.merge(noteB);
      assert.strictEqual(noteA.getTitle(), 'Second Title');

      // Concurrent title updates with identical timestamps
      const timestamp = Date.now();
      
      const noteC = new NoteCRDT('note_4', 'device_C');
      noteC.metadata.title = 'Title C';
      noteC.metadata.titleUpdatedAt = timestamp;
      noteC.metadata.titleDeviceId = 'device_C';

      const noteD = new NoteCRDT('note_4', 'device_D');
      noteD.metadata.title = 'Title D';
      noteD.metadata.titleUpdatedAt = timestamp;
      noteD.metadata.titleDeviceId = 'device_D';

      noteC.merge(noteD);
      // 'device_D' > 'device_C', so 'Title D' should win
      assert.strictEqual(noteC.getTitle(), 'Title D');
      console.log('  ✓ Title Last-Write-Wins and tie-breaker passed.');
    }

    // Test 1.5: History timeline scrubbing (getTextAt)
    {
      const note = new NoteCRDT('note_5', 'device_A');
      
      const t0 = Date.now();
      await delay(5);
      
      note.insertText(0, 'H');
      const t1 = Date.now();
      await delay(5);

      note.insertText(1, 'e');
      const t2 = Date.now();
      await delay(5);

      note.insertText(2, 'l');
      const t3 = Date.now();
      await delay(5);

      note.insertText(3, 'lo');
      const t4 = Date.now();
      await delay(5);

      note.deleteText(2, 2); // Deletes 'll' -> 'Heo'
      const t5 = Date.now();

      // Verify scrubbing
      assert.strictEqual(note.getTextAt(t0), '');
      assert.strictEqual(note.getTextAt(t1), 'H');
      assert.strictEqual(note.getTextAt(t2), 'He');
      assert.strictEqual(note.getTextAt(t3), 'Hel');
      assert.strictEqual(note.getTextAt(t4), 'Hello');
      assert.strictEqual(note.getTextAt(t5), 'Heo');
      console.log('  ✓ History timeline scrubbing successfully reconstructed historical states.');
    }

    console.log('✓ NoteCRDT Tests Passed.\n');

    // -------------------------------------------------------------------------
    // TEST GROUP 2: WidgetPositionsCRDT - Grid Positions & Tombstones
    // -------------------------------------------------------------------------
    console.log('▶ Running: WidgetPositionsCRDT Grid & Tombstones Tests...');
    {
      const clientA = new WidgetPositionsCRDT('device_A');
      const clientB = new WidgetPositionsCRDT('device_B');

      // Update widget positions
      clientA.updateWidget('widget_1', 0, 0, 2, 2);
      clientA.updateWidget('widget_2', 2, 0, 4, 2);

      // Sync state initially
      clientB.merge(clientA);
      assert.strictEqual(clientB.getWidgets().length, 2);

      // Concurrent updates:
      // Client A updates widget_1 position
      clientA.updateWidget('widget_1', 1, 1, 3, 3);
      
      // Client B concurrently deletes widget_2, and updates widget_1 to another position older than A's update
      await delay(5);
      clientB.deleteWidget('widget_2');
      
      // Simulate Client B update happening after Client A update
      await delay(5);
      clientB.updateWidget('widget_1', 5, 5, 2, 2);

      // Merge states
      clientA.merge(clientB);
      clientB.merge(clientA);

      // widget_1 should have Client B's position because of later timestamp
      const widgetsA = clientA.getWidgets();
      const widget1 = widgetsA.find(w => w.id === 'widget_1');
      assert.strictEqual(widget1.x, 5);
      assert.strictEqual(widget1.y, 5);

      // widget_2 should be deleted (not present in getWidgets())
      const widget2 = widgetsA.find(w => w.id === 'widget_2');
      assert.strictEqual(widget2, undefined);

      console.log('  ✓ Widget LWW merges and deletions (tombstones) passed.');
    }
    console.log('✓ WidgetPositionsCRDT Tests Passed.\n');

    // -------------------------------------------------------------------------
    // TEST GROUP 3: TabLayoutCRDT - Active Tab & Tab Layout Merges
    // -------------------------------------------------------------------------
    console.log('▶ Running: TabLayoutCRDT Layout Sync Tests...');
    {
      const clientA = new TabLayoutCRDT('device_A');
      const clientB = new TabLayoutCRDT('device_B');

      // Configure initial tabs
      clientA.updateTab('HOME', 0, true);
      clientA.updateTab('CHAT', 1, true);
      clientA.updateTab('SETTINGS', 2, false);
      clientA.setActiveTab('HOME');

      clientB.merge(clientA);

      // Make concurrent updates
      clientA.updateTab('SETTINGS', 2, true); // make SETTINGS visible
      
      await delay(5);
      clientB.setActiveTab('CHAT'); // active tab changed later
      clientB.updateTab('CHAT', 3, true); // move CHAT order to 3

      // Merge
      clientA.merge(clientB);
      
      const layout = clientA.getLayout();
      assert.strictEqual(layout.activeTab, 'CHAT');
      assert.strictEqual(layout.tabs.length, 3);
      // Sorted orders: HOME (0), SETTINGS (2), CHAT (3)
      assert.strictEqual(layout.tabs[0].id, 'HOME');
      assert.strictEqual(layout.tabs[1].id, 'SETTINGS');
      assert.strictEqual(layout.tabs[2].id, 'CHAT');

      console.log('  ✓ Active tab and tab layouts merged and ordered correctly.');
    }
    console.log('✓ TabLayoutCRDT Tests Passed.\n');

    // -------------------------------------------------------------------------
    // TEST GROUP 4: CrdtSyncManager - Integrator & Network Convergence Tests
    // -------------------------------------------------------------------------
    console.log('▶ Running: CrdtSyncManager Convergence Tests...');
    {
      const managerA = new CrdtSyncManager('device_A');
      const managerB = new CrdtSyncManager('device_B');

      // Initialize states
      managerA.tabLayout.updateTab('HOME', 0);
      managerA.widgets.updateWidget('w1', 1, 1, 1, 1);
      
      const noteA = managerA.getNote('n1');
      noteA.setTitle('Draft 1');
      noteA.insertText(0, 'Hello');

      // Sync A to B
      managerB.merge(managerA.exportState());

      // Concurrent edits offline:
      // Device A updates note text and widget position
      noteA.insertText(5, ' World');
      await delay(5);
      managerA.widgets.updateWidget('w1', 2, 2, 2, 2);

      // Device B concurrently sets active tab and edits note title
      const noteB = managerB.getNote('n1');
      noteB.setTitle('Draft 2');
      managerB.tabLayout.setActiveTab('SETTINGS');

      // Sync and converge
      const stateA = managerA.exportState();
      const stateB = managerB.exportState();

      managerA.merge(stateB);
      managerB.merge(stateA);

      // Assert full state convergence (JSON payloads are identical except for local deviceId)
      const exportA = managerA.exportState();
      const exportB = managerB.exportState();
      delete exportA.deviceId;
      delete exportB.deviceId;
      assert.deepStrictEqual(exportA, exportB);

      // Assert specific integrated values
      const mergedNote = managerA.getNote('n1');
      assert.strictEqual(mergedNote.getTitle(), 'Draft 2');
      assert.strictEqual(mergedNote.getText(), 'Hello World');
      assert.strictEqual(managerA.tabLayout.getLayout().activeTab, 'SETTINGS');
      
      const w1 = managerA.widgets.getWidgets().find(w => w.id === 'w1');
      assert.strictEqual(w1.x, 2);
      assert.strictEqual(w1.y, 2);

      console.log('  ✓ Full client managers successfully converged to identical state.');
    }
    console.log('✓ CrdtSyncManager Convergence Tests Passed.\n');

    // -------------------------------------------------------------------------
    // TEST GROUP 5: Mathematical Verification (CRDT Axioms)
    // -------------------------------------------------------------------------
    console.log('▶ Running: CRDT Axioms (Commutativity, Associativity, Idempotency)...');
    {
      const stateBase = new NoteCRDT('math_note', 'device_base');
      stateBase.insertText(0, 'Initial');
      const baseState = stateBase.exportState();

      // Create 3 diverging states A, B, C
      const noteA = new NoteCRDT('math_note', 'device_A', JSON.parse(JSON.stringify(baseState)));
      noteA.insertText(7, ' A');
      
      const noteB = new NoteCRDT('math_note', 'device_B', JSON.parse(JSON.stringify(baseState)));
      noteB.insertText(7, ' B');
      
      const noteC = new NoteCRDT('math_note', 'device_C', JSON.parse(JSON.stringify(baseState)));
      noteC.insertText(7, ' C');

      // Idempotency: merge(A, A) == A
      const beforeSelfMerge = noteA.getText();
      noteA.merge(noteA);
      assert.strictEqual(noteA.getText(), beforeSelfMerge);
      console.log('  ✓ Idempotency verified.');

      // Commutativity: merge(A, B) == merge(B, A)
      const mergeAB = new NoteCRDT('math_note', 'device_A', JSON.parse(JSON.stringify(noteA.exportState())));
      mergeAB.merge(noteB);

      const mergeBA = new NoteCRDT('math_note', 'device_B', JSON.parse(JSON.stringify(noteB.exportState())));
      mergeBA.merge(noteA);

      assert.strictEqual(mergeAB.getText(), mergeBA.getText());
      console.log('  ✓ Commutativity verified.');

      // Associativity: merge(merge(A, B), C) == merge(A, merge(B, C))
      const leftAssociative = new NoteCRDT('math_note', 'device_A', JSON.parse(JSON.stringify(mergeAB.exportState())));
      leftAssociative.merge(noteC);

      const mergeBC = new NoteCRDT('math_note', 'device_B', JSON.parse(JSON.stringify(noteB.exportState())));
      mergeBC.merge(noteC);

      const rightAssociative = new NoteCRDT('math_note', 'device_A', JSON.parse(JSON.stringify(noteA.exportState())));
      rightAssociative.merge(mergeBC);

      assert.strictEqual(leftAssociative.getText(), rightAssociative.getText());
      console.log('  ✓ Associativity verified.');
    }
    console.log('✓ CRDT Axioms Tests Passed.\n');

    console.log('========================================================');
    console.log('  ALL MILESTONE 6 CRDT TESTS PASSED SUCCESSFULLY  ');
    console.log('========================================================');
    process.exit(0);

  } catch (error) {
    console.error('\n❌ CRDT Test Suite Assertion Failed:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

runTests();
