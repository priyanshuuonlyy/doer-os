import crypto from 'crypto';

/**
 * Doer OS - Automation & Workflow Execution Sandbox Engine
 * Implementing a persistent ReAct reasoning planner, step executor, validation, and checkpointing.
 */
export class WorkflowEngine {
  constructor() {
    this.workflows = new Map();
    this.tools = new Map();
    this.registerDefaultTools();
  }

  /**
   * Registers a new executable tool.
   * @param {string} name - Name of the tool.
   * @param {object} toolConfig - Tool configuration.
   * @param {Function} toolConfig.execute - Async function running the action.
   * @param {Function} [toolConfig.validatePre] - Optional function validating input parameters before execution.
   * @param {Function} [toolConfig.validatePost] - Optional function validating output results after execution.
   */
  registerTool(name, { execute, validatePre, validatePost }) {
    this.tools.set(name, { execute, validatePre, validatePost });
  }

  /**
   * Registers a set of default tools for core system automation and testing.
   */
  registerDefaultTools() {
    // 1. Data Fetcher Tool
    this.registerTool('fetch_data', {
      execute: async (args) => {
        if (args?.shouldFail) {
          throw new Error('Simulated network timeout fetching data');
        }
        return { 
          status: 'success', 
          data: `Fetched data from ${args?.url || 'default-url'}`,
          timestamp: new Date().toISOString() 
        };
      },
      validatePre: (args) => {
        if (!args || !args.url) {
          throw new Error('Validation Failed: "url" parameter is required for fetch_data');
        }
        return true;
      },
      validatePost: (result) => {
        if (!result || result.status !== 'success') {
          throw new Error('Validation Failed: Invalid result structure');
        }
        return true;
      }
    });

    // 2. Notification Dispatcher Tool
    this.registerTool('send_notification', {
      execute: async (args) => {
        return { 
          sent: true, 
          recipient: args?.recipient, 
          channel: args?.channel || 'email' 
        };
      },
      validatePre: (args) => {
        if (!args || !args.recipient) {
          throw new Error('Validation Failed: "recipient" parameter is required for send_notification');
        }
        return true;
      }
    });

    // 3. DB Writer Tool
    this.registerTool('write_db', {
      execute: async (args) => {
        return {
          recordId: args?.id || 'rec_' + Math.random().toString(36).substr(2, 9),
          written: true,
          payload: args?.payload
        };
      },
      validatePre: (args) => {
        if (!args || !args.payload) {
          throw new Error('Validation Failed: "payload" is required for write_db');
        }
      }
    });
  }

  /**
   * Formulates a list of checklist steps for a given task description.
   * Can use a custom planner or default to rule-based step generation.
   * @param {string} taskDescription - Natural language task.
   * @param {object} [options] - Configuration and overrides.
   */
  async formulatePlan(taskDescription, options = {}) {
    const workflowId = crypto.randomUUID();
    let plan = [];

    if (options.predefinedPlan) {
      plan = options.predefinedPlan.map((step, idx) => ({
        id: step.id || `step_${idx + 1}`,
        title: step.title || `Step ${idx + 1}`,
        description: step.description || '',
        status: 'pending',
        tool: step.tool,
        args: step.args || {},
        retryCount: 0,
        maxRetries: step.maxRetries ?? options.maxRetries ?? 2,
        requiresApproval: step.requiresApproval ?? false,
        approved: step.approved ?? false
      }));
    } else if (options.plannerFn) {
      plan = await options.plannerFn(taskDescription);
    } else {
      // Rule-based heuristic planner for local tests and basic execution
      const normalized = taskDescription.toLowerCase();
      if (normalized.includes('report') || normalized.includes('fetch')) {
        plan = [
          {
            id: 'step_1',
            title: 'Fetch Data',
            description: 'Download data from the targeted endpoint',
            status: 'pending',
            tool: 'fetch_data',
            args: { 
              url: 'https://api.example.com/data', 
              shouldFail: normalized.includes('fail') 
            },
            retryCount: 0,
            maxRetries: options.maxRetries ?? 2,
            requiresApproval: false,
            approved: false
          },
          {
            id: 'step_2',
            title: 'Send Report Notification',
            description: 'Notify the administrator about the fetched data',
            status: 'pending',
            tool: 'send_notification',
            args: { 
              recipient: 'admin@doer.os',
              channel: 'email'
            },
            retryCount: 0,
            maxRetries: options.maxRetries ?? 1,
            requiresApproval: normalized.includes('approval'),
            approved: false
          }
        ];
      } else {
        plan = [
          {
            id: 'step_1',
            title: 'Fetch System Health Data',
            description: 'Poll internal diagnostic endpoint',
            status: 'pending',
            tool: 'fetch_data',
            args: { url: 'https://api.example.com/health' },
            retryCount: 0,
            maxRetries: 1,
            requiresApproval: false,
            approved: false
          }
        ];
      }
    }

    const workflowState = {
      id: workflowId,
      taskDescription,
      status: 'pending',
      plan,
      currentStepIndex: 0,
      reactHistory: [],
      context: {},
      error: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    this.workflows.set(workflowId, workflowState);
    return this.createCheckpoint(workflowId);
  }

  /**
   * Logic loop generating thoughts for ReAct reasoning.
   */
  async generateThought(workflow, step) {
    if (workflow.thoughtGenerator) {
      return await workflow.thoughtGenerator(workflow, step);
    }
    const stepNum = workflow.currentStepIndex + 1;
    const total = workflow.plan.length;
    return `[ReAct Thought: Step ${stepNum}/${total}] Analyzing state. Executing tool '${step.tool}' with inputs: ${JSON.stringify(step.args)}. Context keys: ${Object.keys(workflow.context).join(', ') || 'none'}`;
  }

  /**
   * Runs the workflow's ReAct execution loop. Runs steps sequentially,
   * handles failures, validations, approvals, and records history.
   * @param {string} workflowId - ID of the workflow to run.
   * @param {object} [options] - Overrides.
   */
  async runWorkflow(workflowId, options = {}) {
    const workflow = this.workflows.get(workflowId);
    if (!workflow) {
      throw new Error(`Workflow with ID ${workflowId} not found`);
    }

    if (workflow.status === 'completed' || workflow.status === 'failed') {
      return this.createCheckpoint(workflowId);
    }

    workflow.status = 'running';
    workflow.updatedAt = new Date().toISOString();
    
    const retryDelay = options.retryDelay ?? 10; // short default delay for testing

    while (workflow.currentStepIndex < workflow.plan.length) {
      const step = workflow.plan[workflow.currentStepIndex];
      step.status = 'running';
      workflow.updatedAt = new Date().toISOString();

      // 1. Generate Thought (ReAct Loop element)
      const thought = await this.generateThought(workflow, step);

      // 2. Action Check - Handle approvals
      if (step.requiresApproval && !step.approved) {
        workflow.status = 'waiting_for_approval';
        step.status = 'pending';
        workflow.updatedAt = new Date().toISOString();

        workflow.reactHistory.push({
          stepIndex: workflow.currentStepIndex,
          thought,
          action: `SUSPEND: Awaiting approval for '${step.tool}'`,
          observation: 'Execution paused. User approval required.',
          timestamp: new Date().toISOString()
        });

        return this.createCheckpoint(workflowId);
      }

      // 3. Pre-execution Validation
      const toolDef = this.tools.get(step.tool);
      if (!toolDef) {
        workflow.status = 'failed';
        workflow.error = `Tool '${step.tool}' is not registered`;
        step.status = 'failed';
        workflow.updatedAt = new Date().toISOString();
        return this.createCheckpoint(workflowId);
      }

      if (toolDef.validatePre) {
        try {
          toolDef.validatePre(step.args);
        } catch (valErr) {
          workflow.status = 'failed';
          workflow.error = `Pre-validation failed for step '${step.title}': ${valErr.message}`;
          step.status = 'failed';
          workflow.updatedAt = new Date().toISOString();
          return this.createCheckpoint(workflowId);
        }
      }

      // 4. Execute Step Action with Retries
      let success = false;
      let toolResult = null;
      let lastError = null;

      while (step.retryCount <= step.maxRetries && !success) {
        try {
          // Resolve arguments from context if they reference previous steps output
          // e.g., if args contains { payload: "$step_1.data" }, replace with actual value
          const resolvedArgs = this.resolveArgs(step.args, workflow.context);
          
          toolResult = await toolDef.execute(resolvedArgs, workflow.context);

          // Post-execution Validation
          if (toolDef.validatePost) {
            toolDef.validatePost(toolResult);
          }

          success = true;
        } catch (err) {
          lastError = err;
          step.retryCount++;

          workflow.reactHistory.push({
            stepIndex: workflow.currentStepIndex,
            thought: `Attempt ${step.retryCount} failed: ${err.message}`,
            action: `RETRY: Re-running '${step.tool}' (Attempt ${step.retryCount}/${step.maxRetries})`,
            observation: `Failure: ${err.message}`,
            timestamp: new Date().toISOString()
          });

          if (step.retryCount <= step.maxRetries && retryDelay > 0) {
            await new Promise((resolve) => setTimeout(resolve, retryDelay));
          }
        }
      }

      if (!success) {
        workflow.status = 'failed';
        workflow.error = `Step '${step.title}' failed after ${step.retryCount} attempts. Last error: ${lastError?.message}`;
        step.status = 'failed';
        workflow.updatedAt = new Date().toISOString();
        return this.createCheckpoint(workflowId);
      }

      // 5. Record Observation and Update Step
      step.status = 'completed';
      workflow.reactHistory.push({
        stepIndex: workflow.currentStepIndex,
        thought,
        action: `EXECUTE: Tool '${step.tool}' with inputs ${JSON.stringify(step.args)}`,
        observation: `SUCCESS: Output: ${JSON.stringify(toolResult)}`,
        timestamp: new Date().toISOString()
      });

      // Update Context
      workflow.context[step.id] = toolResult;

      // Move to next step
      workflow.currentStepIndex++;
      workflow.updatedAt = new Date().toISOString();
    }

    workflow.status = 'completed';
    workflow.updatedAt = new Date().toISOString();
    return this.createCheckpoint(workflowId);
  }

  /**
   * Resolves arguments containing variables from previous steps (e.g. "$step_1.data")
   */
  resolveArgs(args, context) {
    if (!args || typeof args !== 'object') return args;
    const resolved = Array.isArray(args) ? [] : {};
    
    for (const [key, val] of Object.entries(args)) {
      if (typeof val === 'string' && val.startsWith('$')) {
        const path = val.slice(1).split('.');
        let current = context;
        for (const part of path) {
          if (current && typeof current === 'object') {
            current = current[part];
          } else {
            current = undefined;
            break;
          }
        }
        resolved[key] = current !== undefined ? current : val;
      } else if (val && typeof val === 'object') {
        resolved[key] = this.resolveArgs(val, context);
      } else {
        resolved[key] = val;
      }
    }
    return resolved;
  }

  /**
   * Approves a step that required authorization.
   * @param {string} workflowId 
   * @param {string} stepId 
   */
  async approveStep(workflowId, stepId) {
    const workflow = this.workflows.get(workflowId);
    if (!workflow) {
      throw new Error(`Workflow with ID ${workflowId} not found`);
    }

    const step = workflow.plan.find((s) => s.id === stepId);
    if (!step) {
      throw new Error(`Step '${stepId}' not found in workflow '${workflowId}'`);
    }

    step.approved = true;
    workflow.updatedAt = new Date().toISOString();

    if (workflow.status === 'waiting_for_approval') {
      workflow.status = 'pending';
    }

    return this.createCheckpoint(workflowId);
  }

  /**
   * Returns a deep clone of the workflow as a checkpoint snapshot.
   * @param {string} workflowId 
   */
  createCheckpoint(workflowId) {
    const workflow = this.workflows.get(workflowId);
    if (!workflow) {
      throw new Error(`Workflow with ID ${workflowId} not found`);
    }
    return JSON.parse(JSON.stringify(workflow));
  }

  /**
   * Restores a workflow from a checkpoint snapshot.
   * @param {object} snapshot 
   */
  restoreCheckpoint(snapshot) {
    if (!snapshot || !snapshot.id) {
      throw new Error('Invalid checkpoint snapshot: missing ID');
    }
    const cloned = JSON.parse(JSON.stringify(snapshot));
    this.workflows.set(cloned.id, cloned);
    return cloned;
  }
}
