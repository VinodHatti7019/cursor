/**
 * MCP Instance Router - Fix for Issue #3689
 * 
 * This module ensures that MCP agent and database tool calls are correctly
 * routed to their configured instance instead of always being routed to the
 * first instance.
 */

export interface MCPInstance {
  id: string;
  name: string;
  endpoint: string;
  tools: string[]; // List of tool names provided by this instance
  type: 'agent' | 'database' | 'general';
}

export interface MCPConfig {
  instances: MCPInstance[];
}

export interface ToolCall {
  toolName: string;
  instanceId?: string; // Optional explicit instance ID
  params: Record<string, any>;
}

export class MCPInstanceRouter {
  private config: MCPConfig;
  private toolToInstanceMap: Map<string, string>;

  constructor(config: MCPConfig) {
    this.config = config;
    this.toolToInstanceMap = new Map();
    this.buildToolMap();
  }

  /**
   * Build a mapping from tool names to instance IDs
   * This ensures each tool is mapped to its correct instance
   */
  private buildToolMap(): void {
    this.toolToInstanceMap.clear();
    
    for (const instance of this.config.instances) {
      for (const tool of instance.tools) {
        if (this.toolToInstanceMap.has(tool)) {
          console.warn(
            `Tool "${tool}" is defined in multiple instances. ` +
            `Using instance "${this.toolToInstanceMap.get(tool)}" ` +
            `instead of "${instance.id}"`
          );
        } else {
          this.toolToInstanceMap.set(tool, instance.id);
        }
      }
    }
  }

  /**
   * Route a tool call to the correct MCP instance
   * 
   * @param toolCall - The tool call to route
   * @returns The instance ID that should handle this tool call
   * @throws Error if no instance can handle the tool
   */
  public routeToolCall(toolCall: ToolCall): string {
    // If explicit instance ID is provided, use it
    if (toolCall.instanceId) {
      const instance = this.config.instances.find(i => i.id === toolCall.instanceId);
      if (!instance) {
        throw new Error(
          `Instance "${toolCall.instanceId}" not found in configuration`
        );
      }
      return toolCall.instanceId;
    }

    // Look up the tool in the tool-to-instance map
    const instanceId = this.toolToInstanceMap.get(toolCall.toolName);
    
    if (!instanceId) {
      throw new Error(
        `No instance found for tool "${toolCall.toolName}". ` +
        `Available tools: ${Array.from(this.toolToInstanceMap.keys()).join(', ')}`
      );
    }

    return instanceId;
  }

  /**
   * Get an instance by ID
   * 
   * @param instanceId - The instance ID
   * @returns The instance configuration or undefined
   */
  public getInstance(instanceId: string): MCPInstance | undefined {
    return this.config.instances.find(i => i.id === instanceId);
  }

  /**
   * Get all instances
   */
  public getAllInstances(): MCPInstance[] {
    return [...this.config.instances];
  }

  /**
   * Get all tools available across all instances
   */
  public getAllTools(): string[] {
    return Array.from(this.toolToInstanceMap.keys());
  }

  /**
   * Update configuration and rebuild tool map
   */
  public updateConfig(config: MCPConfig): void {
    this.config = config;
    this.buildToolMap();
  }
}

/**
 * Factory function to create a router from configuration
 */
export function createMCPRouter(config: MCPConfig): MCPInstanceRouter {
  return new MCPInstanceRouter(config);
}
