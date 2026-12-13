import { getPublicHubTools, type ToolDefinition } from './ToolRegistry';

export type LabsHubAppItem = ToolDefinition;
export const LABS_HUB_APPS: readonly ToolDefinition[] = getPublicHubTools();
