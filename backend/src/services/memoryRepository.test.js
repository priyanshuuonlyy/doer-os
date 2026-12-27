/**
 * Doer OS - Memory Repository Test Suite
 * Executable directly via Node.js: node backend/src/services/memoryRepository.test.js
 */
import assert from 'assert';
import { pool } from '../config/db.js';
import * as memoryRepo from './memoryRepository.js';

// Mock DB pool queries for testing assertions when a live PG node is not available
const originalQuery = pool.query;
const mockDbState = {
  users: [],
  threads: [],
  messages: [],
  memories: []
};

function enableMockDatabase() {
  pool.query = async (text, params) => {
    const queryNormalized = text.replace(/\s+/g, ' ').trim().toLowerCase();

    // 1. Mock createUser
    if (queryNormalized.includes('insert into users')) {
      const row = { user_id: params[0], name: params[1], created_at: new Date() };
      mockDbState.users.push(row);
      return { rows: [row] };
    }

    // 2. Mock createThread
    if (queryNormalized.includes('insert into threads')) {
      const row = { thread_id: 'mock-thread-uuid', user_id: params[0], title: params[1], created_at: new Date() };
      mockDbState.threads.push(row);
      return { rows: [row] };
    }

    // 3. Mock saveMessage
    if (queryNormalized.includes('insert into messages')) {
      const row = { message_id: 'mock-message-uuid', thread_id: params[0], role: params[1], content: params[2], created_at: new Date() };
      mockDbState.messages.push(row);
      return { rows: [row] };
    }

    // 4. Mock saveMemory
    if (queryNormalized.includes('insert into memories')) {
      const row = { memory_id: 'mock-memory-uuid', user_id: params[0], content: params[1], embedding: params[2], category: params[3], importance: params[4], created_at: new Date() };
      mockDbState.memories.push(row);
      return { rows: [row] };
    }

    // 5. Mock getHybridMemories
    if (queryNormalized.includes('with dense_search as')) {
      // Simulate vector match return
      return {
        rows: mockDbState.memories.map(m => ({
          memory_id: m.memory_id,
          content: m.content,
          category: m.category,
          importance: m.importance,
          dense_score: 0.85,
          sparse_score: 0.15,
          hybrid_score: 0.64
        }))
      };
    }

    throw new Error(`Unhandled query in mock: ${text}`);
  };
}

function restoreDatabase() {
  pool.query = originalQuery;
}

async function runTests() {
  console.log('--- Starting Memory Repository Test Suite ---');
  enableMockDatabase();

  try {
    // Test 1: Create User
    console.log('Running: User Profile Insertion...');
    const user = await memoryRepo.createUser('usr_test', 'Alice');
    assert.strictEqual(user.user_id, 'usr_test');
    assert.strictEqual(user.name, 'Alice');
    console.log('✓ User Profile Insertion Passed');

    // Test 2: Create Thread
    console.log('Running: Chat Thread Creation...');
    const thread = await memoryRepo.createThread('usr_test', 'Daily Standup');
    assert.strictEqual(thread.user_id, 'usr_test');
    assert.strictEqual(thread.title, 'Daily Standup');
    console.log('✓ Chat Thread Creation Passed');

    // Test 3: Save Message
    console.log('Running: Save Message...');
    const message = await memoryRepo.saveMessage('mock-thread-uuid', 'user', 'Hello Doer');
    assert.strictEqual(message.role, 'user');
    assert.strictEqual(message.content, 'Hello Doer');
    console.log('✓ Save Message Passed');

    // Test 4: Save Vector Memory
    console.log('Running: Save Vector Memory...');
    const mockVector = Array(1536).fill(0.1);
    const memory = await memoryRepo.saveMemory({
      userId: 'usr_test',
      content: 'I prefer lo-fi background tracks',
      embedding: mockVector,
      category: 'preference',
      importance: 8
    });
    assert.strictEqual(memory.user_id, 'usr_test');
    assert.strictEqual(memory.category, 'preference');
    assert.strictEqual(memory.importance, 8);
    console.log('✓ Save Vector Memory Passed');

    // Test 5: Hybrid Retrieval Match
    console.log('Running: Hybrid Similarity Retrieval...');
    const matches = await memoryRepo.getHybridMemories({
      userId: 'usr_test',
      queryText: 'music preference',
      embedding: mockVector,
      alpha: 0.7,
      limit: 2
    });
    assert.ok(matches.length > 0);
    assert.strictEqual(matches[0].content, 'I prefer lo-fi background tracks');
    assert.ok(matches[0].hybrid_score > 0);
    console.log('✓ Hybrid Similarity Retrieval Passed');

    console.log('\n====================================');
    console.log('ALL MILESTONE 1 TESTS PASSED SUCCESSFULLY');
    console.log('====================================');
    
  } catch (error) {
    console.error('❌ Test Assertion Failed:', error.message);
    process.exit(1);
  } finally {
    restoreDatabase();
    await pool.end();
  }
}

// Run test runner
runTests();
