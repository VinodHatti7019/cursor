/**
 * Test Suite for MCPInstanceRouter - Issue #3689
 * 
 * Tests to verify that MCP agent and database tool calls are correctly
 * routed to their configured instance instead of always being routed to
 * the first instance.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  MCPInstanceRouter,
  MCPConfig,
  MCPInstance,
  ToolCall,
  createMCPRouter,
} from './instanceRouter';

describe('MCPInstanceRouter', () => {
  let config: MCPConfig;
  let router: MCPInstanceRouter;

  beforeEach(() => {
    // Setup multi-instance configuration
    config = {
      instances: [
        {
          id: 'agent-instance-1',
          name: 'Agent Server 1',
          endpoint: 'http://localhost:8001',
          tools: ['analyze_code', 'generate_tests', 'refactor'],
          type: 'agent',
        },
        {
          id: 'database-instance-1',
          name: 'Database Server 1',
          endpoint: 'http://localhost:8002',
          tools: ['query_users', 'insert_data', 'update_record'],
          type: 'database',
        },
        {
          id: 'agent-instance-2',
          name: 'Agent Server 2',
          endpoint: 'http://localhost:8003',
          tools: ['review_pr', 'suggest_improvements'],
          type: 'agent',
        },
      ],
    };
    router = new MCPInstanceRouter(config);
  });

  describe('routeToolCall', () => {
    it('should route agent tools to the correct agent instance', () => {
      const toolCall: ToolCall = {
        toolName: 'analyze_code',
        params: { file: 'test.ts' },
      };

      const instanceId = router.routeToolCall(toolCall);
      expect(instanceId).toBe('agent-instance-1');
    });

    it('should route database tools to the correct database instance', () => {
      const toolCall: ToolCall = {
        toolName: 'query_users',
        params: { filter: 'active' },
      };

      const instanceId = router.routeToolCall(toolCall);
      expect(instanceId).toBe('database-instance-1');
    });

    it('should route tools to the second agent instance correctly', () => {
      const toolCall: ToolCall = {
        toolName: 'review_pr',
        params: { prNumber: 123 },
      };

      const instanceId = router.routeToolCall(toolCall);
      expect(instanceId).toBe('agent-instance-2');
    });

    it('should NOT route all tools to the first instance (bug fix verification)', () => {
      // This test verifies the fix for issue #3689
      const toolCalls: ToolCall[] = [
        { toolName: 'query_users', params: {} },
        { toolName: 'review_pr', params: {} },
        { toolName: 'insert_data', params: {} },
        { toolName: 'suggest_improvements', params: {} },
      ];

      const instanceIds = toolCalls.map(tc => router.routeToolCall(tc));

      // Verify that NOT all calls go to the first instance
      expect(instanceIds).toContain('database-instance-1');
      expect(instanceIds).toContain('agent-instance-2');
      expect(new Set(instanceIds).size).toBeGreaterThan(1);
    });

    it('should respect explicit instance ID when provided', () => {
      const toolCall: ToolCall = {
        toolName: 'analyze_code',
        instanceId: 'agent-instance-1',
        params: {},
      };

      const instanceId = router.routeToolCall(toolCall);
      expect(instanceId).toBe('agent-instance-1');
    });

    it('should throw error for unknown tool', () => {
      const toolCall: ToolCall = {
        toolName: 'unknown_tool',
        params: {},
      };

      expect(() => router.routeToolCall(toolCall)).toThrow(
        'No instance found for tool "unknown_tool"'
      );
    });

    it('should throw error for invalid explicit instance ID', () => {
      const toolCall: ToolCall = {
        toolName: 'analyze_code',
        instanceId: 'invalid-instance',
        params: {},
      };

      expect(() => router.routeToolCall(toolCall)).toThrow(
        'Instance "invalid-instance" not found in configuration'
      );
    });
  });

  describe('multi-instance workflow execution', () => {
    it('should execute a workflow with multiple instances correctly', () => {
      // Simulate a workflow that uses multiple instances
      const workflow: ToolCall[] = [
        { toolName: 'analyze_code', params: { file: 'app.ts' } },
        { toolName: 'query_users', params: { role: 'admin' } },
        { toolName: 'generate_tests', params: { coverage: 80 } },
        { toolName: 'insert_data', params: { table: 'logs' } },
        { toolName: 'review_pr', params: { prId: 456 } },
      ];

      const executionPlan = workflow.map(toolCall => ({
        toolCall,
        instanceId: router.routeToolCall(toolCall),
        instance: router.getInstance(router.routeToolCall(toolCall)),
      }));

      // Verify correct routing
      expect(executionPlan[0].instanceId).toBe('agent-instance-1');
      expect(executionPlan[1].instanceId).toBe('database-instance-1');
      expect(executionPlan[2].instanceId).toBe('agent-instance-1');
      expect(executionPlan[3].instanceId).toBe('database-instance-1');
      expect(executionPlan[4].instanceId).toBe('agent-instance-2');

      // Verify instance details
      expect(executionPlan[0].instance?.type).toBe('agent');
      expect(executionPlan[1].instance?.type).toBe('database');
      expect(executionPlan[4].instance?.endpoint).toBe('http://localhost:8003');
    });

    it('should handle concurrent tool calls to different instances', () => {
      const concurrentCalls: ToolCall[] = [
        { toolName: 'analyze_code', params: {} },
        { toolName: 'query_users', params: {} },
        { toolName: 'review_pr', params: {} },
      ];

      const instanceIds = concurrentCalls.map(tc => router.routeToolCall(tc));

      // Verify all three different instances are used
      expect(instanceIds).toContain('agent-instance-1');
      expect(instanceIds).toContain('database-instance-1');
      expect(instanceIds).toContain('agent-instance-2');
      expect(new Set(instanceIds).size).toBe(3);
    });
  });

  describe('getInstance', () => {
    it('should retrieve instance by ID', () => {
      const instance = router.getInstance('database-instance-1');

      expect(instance).toBeDefined();
      expect(instance?.name).toBe('Database Server 1');
      expect(instance?.type).toBe('database');
    });

    it('should return undefined for non-existent instance', () => {
      const instance = router.getInstance('non-existent');
      expect(instance).toBeUndefined();
    });
  });

  describe('getAllInstances', () => {
    it('should return all configured instances', () => {
      const instances = router.getAllInstances();
      expect(instances).toHaveLength(3);
      expect(instances.map(i => i.id)).toEqual([
        'agent-instance-1',
        'database-instance-1',
        'agent-instance-2',
      ]);
    });
  });

  describe('getAllTools', () => {
    it('should return all available tools across all instances', () => {
      const tools = router.getAllTools();
      expect(tools).toHaveLength(8);
      expect(tools).toContain('analyze_code');
      expect(tools).toContain('query_users');
      expect(tools).toContain('review_pr');
    });
  });

  describe('updateConfig', () => {
    it('should update configuration and rebuild tool map', () => {
      const newConfig: MCPConfig = {
        instances: [
          {
            id: 'new-instance',
            name: 'New Server',
            endpoint: 'http://localhost:9000',
            tools: ['new_tool'],
            type: 'general',
          },
        ],
      };

      router.updateConfig(newConfig);

      const toolCall: ToolCall = {
        toolName: 'new_tool',
        params: {},
      };

      const instanceId = router.routeToolCall(toolCall);
      expect(instanceId).toBe('new-instance');

      // Old tools should no longer be available
      expect(() =>
        router.routeToolCall({ toolName: 'analyze_code', params: {} })
      ).toThrow();
    });
  });

  describe('createMCPRouter factory', () => {
    it('should create a router instance', () => {
      const factoryRouter = createMCPRouter(config);
      expect(factoryRouter).toBeInstanceOf(MCPInstanceRouter);

      const toolCall: ToolCall = {
        toolName: 'analyze_code',
        params: {},
      };

      expect(factoryRouter.routeToolCall(toolCall)).toBe('agent-instance-1');
    });
  });

  describe('edge cases', () => {
    it('should handle empty configuration gracefully', () => {
      const emptyConfig: MCPConfig = { instances: [] };
      const emptyRouter = new MCPInstanceRouter(emptyConfig);

      expect(() =>
        emptyRouter.routeToolCall({ toolName: 'any_tool', params: {} })
      ).toThrow();
    });

    it('should warn about duplicate tools across instances', () => {
      const duplicateConfig: MCPConfig = {
        instances: [
          {
            id: 'instance-1',
            name: 'Server 1',
            endpoint: 'http://localhost:8001',
            tools: ['shared_tool'],
            type: 'agent',
          },
          {
            id: 'instance-2',
            name: 'Server 2',
            endpoint: 'http://localhost:8002',
            tools: ['shared_tool'],
            type: 'agent',
          },
        ],
      };

      // Should not throw, but should use first instance
      const duplicateRouter = new MCPInstanceRouter(duplicateConfig);
      const instanceId = duplicateRouter.routeToolCall({
        toolName: 'shared_tool',
        params: {},
      });

      expect(instanceId).toBe('instance-1');
    });
  });
});
