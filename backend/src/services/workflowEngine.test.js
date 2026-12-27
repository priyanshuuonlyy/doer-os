/**
 * Doer OS - Automation & Workflow Sandbox Engine Test Suite
 * Executable via Node.js: node backend/src/services/workflowEngine.test.js
 */
import assert from 'assert';
import { WorkflowEngine } from './workflowEngine.js';

async function runTests() {
  console.log('--- Starting Workflow Engine Test Suite ---');

  try {
    // ------------------------------------------------------------
    // Test 1: Plan Formulation Correctness
    // ------------------------------------------------------------
    console.log('\nRunning: Plan Formulation Correctness...');
    const engine = new WorkflowEngine();
    const taskDescription = 'Generate system monthly sales report and send email';
    const state = await engine.formulatePlan(taskDescription, { maxRetries: 3 });

    assert.ok(state.id, 'Workflow ID should be generated');
    assert.strictEqual(state.status, 'pending', 'Initial status should be pending');
    assert.strictEqual(state.plan.length, 2, 'Should formulate exactly two steps');
    
    // Assert Step 1 properties
    assert.strictEqual(state.plan[0].tool, 'fetch_data', 'First tool should be fetch_data');
    assert.strictEqual(state.plan[0].maxRetries, 3, 'First step maxRetries should match overrides');
    assert.strictEqual(state.plan[0].requiresApproval, false, 'First step should not require approval');

    // Assert Step 2 properties
    assert.strictEqual(state.plan[1].tool, 'send_notification', 'Second tool should be send_notification');
    assert.strictEqual(state.plan[1].requiresApproval, false, 'Second step should not require approval by default');
    
    console.log('✓ Plan Formulation Correctness Passed');

    // ------------------------------------------------------------
    // Test 2: Step Execution Retries (Recovering or Failing)
    // ------------------------------------------------------------
    console.log('\nRunning: Step Execution Retries...');
    
    // Test a failing workflow where retry limit is hit
    const failTaskDescription = 'Fetch failing report';
    const failWorkflow = await engine.formulatePlan(failTaskDescription, { maxRetries: 1 });
    
    // Assert that the first step will fail
    failWorkflow.plan[0].args.shouldFail = true;
    
    const finishedState = await engine.runWorkflow(failWorkflow.id, { retryDelay: 5 });
    
    assert.strictEqual(finishedState.status, 'failed', 'Workflow should transition to failed');
    assert.strictEqual(finishedState.plan[0].status, 'failed', 'Failing step status should be failed');
    assert.strictEqual(finishedState.plan[0].retryCount, 2, 'Retry count should be 2 (original attempt + 1 retry)');
    assert.ok(finishedState.error.includes('failed after 2 attempts'), 'Error message should indicate retries exhausted');
    
    // Test execution with dynamic context variables mapping
    console.log('✓ Step Execution Retries Passed');

    // ------------------------------------------------------------
    // Test 3: Tool Approvals
    // ------------------------------------------------------------
    console.log('\nRunning: Tool Approvals...');
    
    const approvalTaskDescription = 'Fetch report data with approval';
    const approvalWorkflow = await engine.formulatePlan(approvalTaskDescription);
    
    // Force the second step (notification) to require approval
    approvalWorkflow.plan[1].requiresApproval = true;
    
    // Execute the workflow. It should execute Step 1, then pause on Step 2.
    let runState = await engine.runWorkflow(approvalWorkflow.id, { retryDelay: 5 });
    
    assert.strictEqual(runState.status, 'waiting_for_approval', 'Workflow should be waiting for approval');
    assert.strictEqual(runState.currentStepIndex, 1, 'Current step index should remain at 1');
    assert.strictEqual(runState.plan[0].status, 'completed', 'Step 1 should be completed');
    assert.strictEqual(runState.plan[1].status, 'pending', 'Step 2 should remain pending');
    
    // Approve the step
    const approvedState = await engine.approveStep(approvalWorkflow.id, 'step_2');
    assert.strictEqual(approvedState.plan[1].approved, true, 'Step 2 should now be approved');
    
    // Resume workflow execution
    const completedState = await engine.runWorkflow(approvalWorkflow.id, { retryDelay: 5 });
    assert.strictEqual(completedState.status, 'completed', 'Workflow should run to completion');
    assert.strictEqual(completedState.plan[1].status, 'completed', 'Step 2 should be completed');
    
    console.log('✓ Tool Approvals Passed');

    // ------------------------------------------------------------
    // Test 4: Checkpoint Snapshots (Serialization & Restore)
    // ------------------------------------------------------------
    console.log('\nRunning: Checkpoint Snapshots...');
    
    const checkpointTaskDescription = 'Fetch with approval for checkpoint check';
    const checkpointWorkflow = await engine.formulatePlan(checkpointTaskDescription);
    checkpointWorkflow.plan[1].requiresApproval = true;

    // Run to pause point (waiting_for_approval)
    const pauseState = await engine.runWorkflow(checkpointWorkflow.id, { retryDelay: 5 });
    assert.strictEqual(pauseState.status, 'waiting_for_approval', 'Should pause at approval stage');

    // Create a checkpoint snapshot (JSON string/object serialization)
    const snapshot = engine.createCheckpoint(checkpointWorkflow.id);
    
    // Create a brand new engine instance to test persistence / state restore
    const secondEngine = new WorkflowEngine();
    
    // Restore state from snapshot
    const restoredState = secondEngine.restoreCheckpoint(snapshot);
    assert.strictEqual(restoredState.id, checkpointWorkflow.id, 'Restored workflow ID should match');
    assert.strictEqual(restoredState.status, 'waiting_for_approval', 'Restored status should match');
    assert.strictEqual(restoredState.currentStepIndex, 1, 'Restored execution index should match');

    // Approve step in new engine instance
    await secondEngine.approveStep(restoredState.id, 'step_2');
    
    // Resume in new engine instance
    const finalState = await secondEngine.runWorkflow(restoredState.id, { retryDelay: 5 });
    
    assert.strictEqual(finalState.status, 'completed', 'Restored workflow should complete in new engine');
    assert.strictEqual(finalState.plan[1].status, 'completed', 'Restored Step 2 should be completed');
    assert.ok(finalState.context.step_1, 'Output from pre-checkpoint step should be preserved in context');
    assert.ok(finalState.context.step_2, 'Output from resumed step should exist in context');
    
    console.log('✓ Checkpoint Snapshots Passed');

    console.log('\n======================================================');
    assert.strictEqual(2 + 2, 4); // Basic sanity check
    console.log('ALL MILESTONE 7 TESTS PASSED SUCCESSFULLY');
    console.log('======================================================');

  } catch (error) {
    console.error('\n❌ Workflow Engine Test Failed:', error);
    process.exit(1);
  }
}

runTests();
