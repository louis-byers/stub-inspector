import { SSMClient } from '@aws-sdk/client-ssm';
import { createApiHandler } from './api-handler.ts';
import { ROUTE } from './logger.ts';
import { createParameterReader } from './parameters.ts';

/** Temporary: proves the path from browser to Lambda works. Milestone 1.12 removes it. */
export const handler = createApiHandler(ROUTE.HEALTH, createParameterReader(new SSMClient({})), () => ({ status: 'ok' }));
