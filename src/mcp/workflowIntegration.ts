/**
 * MCP Workflow Integration - Issue #3689
 * 
 * This module demonstrates how to integrate the MCPInstanceRouter into
 * agent and database workflows, ensuring proper routing to configured instances.
 */

import {
  MCPInstanceRouter,
  MCPConfig,
  MCPInstance,
  ToolCall,
  createMCPRouter,
} from './instanceRouter';

/**
 * Workflow execution result
 */
export interface WorkflowResult {
  stepId: string;
  toolName: string;
  instanceId: string;
  instanceEndpoint: string;
  success: boolean;
  result?: any;
  error?: string;
}

/**
 * Workflow step definition
 */
export interface WorkflowStep {
  id: string;
  toolCall: ToolCall;
  description: string;
}

/**
 * MCP Workflow Executor
 * 
 * Executes multi-step workflows with proper instance routing
 */
export class MCPWorkflowExecutor {
  private router: MCPInstanceRouter;

  constructor(config: MCPConfig) {
    this.router = createMCPRouter(config);
  }

  /**
   * Execute a single tool call with proper routing
   * 
   * @param toolCall - The tool call to execute
   * @returns Workflow result with routing information
   */
  async executeToolCall(toolCall: ToolCall): Promise<WorkflowResult> {
    try {
      // Route to the correct instance
      const instanceId = this.router.routeToolCall(toolCall);
      const instance = this.router.getInstance(instanceId);

      if (!instance) {
        throw new Error(`Instance ${instanceId} not found`);
      }

      // In a real implementation, this would make an HTTP request to the instance endpoint
      // For this example, we'll simulate the call
      const result = await this.simulateToolExecution(
        instance,
        toolCall
      );

      return {
        stepId: toolCall.toolName,
        toolName: toolCall.toolName,
        instanceId: instance.id,
        instanceEndpoint: instance.endpoint,
        success: true,
        result,
      };
    } catch (error) {
      return {
        stepId: toolCall.toolName,
        toolName: toolCall.toolName,
        instanceId: '',
        instanceEndpoint: '',
        success: false,
        error: (error as Error).message,
      };
    }
  }

  /**
   * Execute a multi-step workflow
   * 
   * @param steps - Array of workflow steps
   * @returns Array of workflow results
   */
  async executeWorkflow(steps: WorkflowStep[]): Promise<WorkflowResult[]> {
    const results: WorkflowResult[] = [];

    for (const step of steps) {
      console.log(`Executing step: ${step.id} - ${step.description}`);
      const result = await this.executeToolCall(step.toolCall);
      results.push({
        ...result,
        stepId: step.id,
      });

      // Stop execution if a step fails
      if (!result.success) {
        console.error(`Step ${step.id} failed: ${result.error}`);
        break;
      }
    }

    return results;
  }

  /**
   * Execute workflow steps in parallel (for independent steps)
   * 
   * @param steps - Array of workflow steps
   * @returns Array of workflow results
   */
  async executeWorkflowParallel(
    steps: WorkflowStep[]
  ): Promise<WorkflowResult[]> {
    console.log(`Executing ${steps.length} steps in parallel`);
    const promises = steps.map(async (step) => {
      const result = await this.executeToolCall(step.toolCall);
      return {
        ...result,
        stepId: step.id,
      };
    });

    return Promise.all(promises);
  }

  /**
   * Get workflow execution summary
   */
  getWorkflowSummary(results: WorkflowResult[]): {
    totalSteps: number;
    successfulSteps: number;
    failedSteps: number;
    instancesUsed: string[];
  } {
    return {
      totalSteps: results.length,
      successfulSteps: results.filter(r => r.success).length,
      failedSteps: results.filter(r => !r.success).length,
      instancesUsed: Array.from(
        new Set(results.map(r => r.instanceId).filter(id => id))
      ),
    };
  }

  /**
   * Simulate tool execution (placeholder for actual implementation)
   */
  private async simulateToolExecution(
    instance: MCPInstance,
    toolCall: ToolCall
  ): Promise<any> {
    // In a real implementation, this would:
    // 1. Make an HTTP request to instance.endpoint
    // 2. Call the tool with toolCall.params
    // 3. Return the actual result

    // For demonstration, we'll return mock data
    return {
      instance: instance.name,
      tool: toolCall.toolName,
      params: toolCall.params,
      timestamp: new Date().toISOString(),
    };
  }
}

/**
 * Example: Agent and Database Workflow
 * 
 * Demonstrates a typical workflow that uses both agent and database instances
 */
export async function exampleAgentDatabaseWorkflow() {
  // Setup configuration with multiple instances
  const config: MCPConfig = {
    instances: [
      {
        id: 'code-agent',
        name: 'Code Analysis Agent',
        endpoint: 'http://localhost:8001',
        tools: ['analyze_code', 'generate_tests', 'refactor_code'],
        type: 'agent',
      },
      {
        id: 'user-db',
        name: 'User Database',
        endpoint: 'http://localhost:8002',
        tools: ['query_users', 'create_user', 'update_user'],
        type: 'database',
      },
      {
        id: 'review-agent',
        name: 'Code Review Agent',
        endpoint: 'http://localhost:8003',
        tools: ['review_pr', 'suggest_improvements', 'check_style'],
        type: 'agent',
      },
      {
        id: 'audit-db',
        name: 'Audit Database',
        endpoint: 'http://localhost:8004',
        tools: ['log_action', 'query_logs', 'generate_report'],
        type: 'database',
      },
    ],
  };

  // Create workflow executor
  const executor = new MCPWorkflowExecutor(config);

  // Define workflow steps
  const workflow: WorkflowStep[] = [
    {
      id: 'step-1',
      description: 'Analyze code for issues',
      toolCall: {
        toolName: 'analyze_code',
        params: { file: 'src/main.ts', checkTypes: true },
      },
    },
    {
      id: 'step-2',
      description: 'Query user permissions',
      toolCall: {
        toolName: 'query_users',
        params: { role: 'developer', status: 'active' },
      },
    },
    {
      id: 'step-3',
      description: 'Review pull request',
      toolCall: {
        toolName: 'review_pr',
        params: { prNumber: 123, checkStyle: true },
      },
    },
    {
      id: 'step-4',
      description: 'Log workflow execution',
      toolCall: {
        toolName: 'log_action',
        params: {
          action: 'workflow_execution',
          workflow: 'code_review',
          timestamp: new Date().toISOString(),
        },
      },
    },
    {
      id: 'step-5',
      description: 'Generate test cases',
      toolCall: {
        toolName: 'generate_tests',
        params: { coverage: 80, framework: 'vitest' },
      },
    },
  ];

  console.log('Starting agent-database workflow...');
  console.log(`Total steps: ${workflow.length}`);

  // Execute workflow
  const results = await executor.executeWorkflow(workflow);

  // Print results
  console.log('\nWorkflow Results:');
  results.forEach(result => {
    console.log(
      `  ${result.stepId}: ${result.toolName} -> ${result.instanceId} (${result.instanceEndpoint})`
    );
  });

  // Print summary
  const summary = executor.getWorkflowSummary(results);
  console.log('\nWorkflow Summary:');
  console.log(`  Total steps: ${summary.totalSteps}`);
  console.log(`  Successful: ${summary.successfulSteps}`);
  console.log(`  Failed: ${summary.failedSteps}`);
  console.log(`  Instances used: ${summary.instancesUsed.join(', ')}`);

  // Verify that different instances were used (fix for issue #3689)
  if (summary.instancesUsed.length > 1) {
    console.log(
      '\n✓ SUCCESS: Tool calls were routed to multiple instances (issue #3689 fixed)'
    );
  } else {
    console.log(
      '\n✗ FAILURE: All tool calls went to the same instance (issue #3689 not fixed)'
    );
  }

  return results;
}

/**
 * Example: Parallel execution of independent tool calls
 */
export async function exampleParallelExecution() {
  const config: MCPConfig = {
    instances: [
      {
        id: 'agent-1',
        name: 'Agent 1',
        endpoint: 'http://localhost:8001',
        tools: ['task_a', 'task_b'],
        type: 'agent',
      },
      {
        id: 'agent-2',
        name: 'Agent 2',
        endpoint: 'http://localhost:8002',
        tools: ['task_c', 'task_d'],
        type: 'agent',
      },
      {
        id: 'db-1',
        name: 'Database 1',
        endpoint: 'http://localhost:8003',
        tools: ['fetch_data', 'store_data'],
        type: 'database',
      },
    ],
  };

  const executor = new MCPWorkflowExecutor(config);

  // Define independent steps that can run in parallel
  const parallelSteps: WorkflowStep[] = [
    {
      id: 'parallel-1',
      description: 'Execute task A',
      toolCall: { toolName: 'task_a', params: {} },
    },
    {
      id: 'parallel-2',
      description: 'Execute task C',
      toolCall: { toolName: 'task_c', params: {} },
    },
    {
      id: 'parallel-3',
      description: 'Fetch data',
      toolCall: { toolName: 'fetch_data', params: { table: 'users' } },
    },
  ];

  console.log('Starting parallel execution...');
  const results = await executor.executeWorkflowParallel(parallelSteps);

  console.log('\nParallel Execution Results:');
  results.forEach(result => {
    console.log(
      `  ${result.stepId}: ${result.instanceId} (${result.success ? '✓' : '✗'})`
    );
  });

  // Verify that all three instances were used
  const summary = executor.getWorkflowSummary(results);
  console.log(`\nInstances used: ${summary.instancesUsed.length}/3`);

  return results;
}

// Export executor class and example functions
export { MCPWorkflowExecutor };
