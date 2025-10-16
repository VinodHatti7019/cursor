# MCP Multi-Instance Routing Fix - Issue #3689

## Overview

This directory contains the implementation of a fix for **Issue #3689**: MCP multi-instance routing bug where all tool calls were incorrectly routed to the first configured instance instead of their respective instances.

## Problem Statement

When multiple MCP (Model Context Protocol) instances are configured (e.g., separate agent and database instances), all tool calls were being routed to the first instance in the configuration, regardless of which instance actually provides the requested tool. This caused:

- Agent tools being sent to database instances
- Database queries being sent to agent instances
- Complete failure of multi-instance workflows
- Inability to properly separate concerns between different MCP servers

## Solution

The fix implements a proper instance routing mechanism that:

1. **Maps tools to instances**: Builds a lookup table mapping each tool name to its configured instance ID
2. **Routes calls correctly**: Ensures each tool call is sent to the instance that provides that specific tool
3. **Supports explicit routing**: Allows explicit instance ID specification when needed
4. **Validates configuration**: Warns about duplicate tools and validates instance existence

## Files

### 1. `instanceRouter.ts`

Core implementation of the MCP instance router.

**Key Features:**
- `MCPInstanceRouter` class: Main router implementation
- `routeToolCall()`: Routes a tool call to the correct instance
- `getInstance()`: Retrieves instance configuration by ID
- `getAllInstances()`: Lists all configured instances
- `updateConfig()`: Dynamically updates configuration

**Example:**
```typescript
import { createMCPRouter, MCPConfig } from './instanceRouter';

const config: MCPConfig = {
  instances: [
    {
      id: 'agent-server',
      name: 'Code Agent',
      endpoint: 'http://localhost:8001',
      tools: ['analyze_code', 'generate_tests'],
      type: 'agent',
    },
    {
      id: 'db-server',
      name: 'Database',
      endpoint: 'http://localhost:8002',
      tools: ['query_users', 'insert_data'],
      type: 'database',
    },
  ],
};

const router = createMCPRouter(config);

// This will correctly route to 'agent-server'
const agentInstanceId = router.routeToolCall({
  toolName: 'analyze_code',
  params: { file: 'app.ts' },
});

// This will correctly route to 'db-server'
const dbInstanceId = router.routeToolCall({
  toolName: 'query_users',
  params: { role: 'admin' },
});
```

### 2. `instanceRouter.test.ts`

Comprehensive test suite for the router implementation.

**Test Coverage:**
- ✅ Agent tool routing to correct agent instance
- ✅ Database tool routing to correct database instance
- ✅ Multi-instance workflow execution
- ✅ Explicit instance ID override
- ✅ Error handling for unknown tools
- ✅ Error handling for invalid instance IDs
- ✅ Concurrent tool calls to different instances
- ✅ Configuration updates
- ✅ Edge cases (empty config, duplicate tools)

**Key Test:**
```typescript
it('should NOT route all tools to the first instance (bug fix verification)', () => {
  const toolCalls = [
    { toolName: 'query_users', params: {} },
    { toolName: 'review_pr', params: {} },
    { toolName: 'insert_data', params: {} },
  ];

  const instanceIds = toolCalls.map(tc => router.routeToolCall(tc));

  // Verify that NOT all calls go to the first instance
  expect(new Set(instanceIds).size).toBeGreaterThan(1);
});
```

### 3. `workflowIntegration.ts`

Integration layer for executing multi-step workflows with proper routing.

**Key Features:**
- `MCPWorkflowExecutor` class: Executes workflows with proper instance routing
- Sequential workflow execution
- Parallel workflow execution for independent steps
- Workflow result tracking and summaries
- Example workflows demonstrating agent/database integration

**Example:**
```typescript
import { MCPWorkflowExecutor, WorkflowStep } from './workflowIntegration';

const executor = new MCPWorkflowExecutor(config);

const workflow: WorkflowStep[] = [
  {
    id: 'step-1',
    description: 'Analyze code',
    toolCall: { toolName: 'analyze_code', params: { file: 'app.ts' } },
  },
  {
    id: 'step-2',
    description: 'Query users',
    toolCall: { toolName: 'query_users', params: { role: 'admin' } },
  },
];

const results = await executor.executeWorkflow(workflow);

// Verify multi-instance usage
const summary = executor.getWorkflowSummary(results);
console.log(`Instances used: ${summary.instancesUsed.length}`);
```

## Testing

Run the test suite to verify the fix:

```bash
# Run all tests
npm test src/mcp/instanceRouter.test.ts

# Run with coverage
npm test -- --coverage src/mcp/instanceRouter.test.ts
```

## Integration

To integrate this fix into your MCP client:

1. **Import the router:**
   ```typescript
   import { createMCPRouter } from './mcp/instanceRouter';
   ```

2. **Configure your instances:**
   ```typescript
   const config = {
     instances: [
       // Define your MCP instances here
     ],
   };
   ```

3. **Create the router:**
   ```typescript
   const router = createMCPRouter(config);
   ```

4. **Route tool calls:**
   ```typescript
   const instanceId = router.routeToolCall(toolCall);
   const instance = router.getInstance(instanceId);
   // Make HTTP request to instance.endpoint
   ```

## Verification

The fix ensures that:

✅ **Each tool is routed to its configured instance**
- Agent tools go to agent instances
- Database tools go to database instances
- No tool calls are sent to the wrong instance

✅ **Multi-instance workflows execute correctly**
- Workflows can use tools from multiple instances
- Each step is routed to the appropriate instance
- Instance usage is tracked and reported

✅ **Error handling is robust**
- Unknown tools produce clear error messages
- Invalid instance IDs are caught and reported
- Configuration errors are detected

## Migration Notes

### Before (Broken):
```typescript
// All calls went to the first instance
const instance = instances[0]; // WRONG!
await callTool(instance, toolCall);
```

### After (Fixed):
```typescript
// Calls are routed to the correct instance
const instanceId = router.routeToolCall(toolCall);
const instance = router.getInstance(instanceId);
await callTool(instance, toolCall);
```

## Contributing

If you find any issues with the multi-instance routing, please:

1. Add a test case to `instanceRouter.test.ts`
2. Update the implementation in `instanceRouter.ts`
3. Verify workflow integration in `workflowIntegration.ts`
4. Submit a pull request with your fix

## Related Issues

- **Issue #3689**: MCP multi-instance routing bug (FIXED)
- Related to proper MCP server management and tool routing

## License

Same as the parent Cursor project.
