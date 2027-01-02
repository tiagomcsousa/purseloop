import {
  LambdaClient,
  PutFunctionConcurrencyCommand,
  ResourceNotFoundException,
} from '@aws-sdk/client-lambda';
import { PublishCommand, SNSClient } from '@aws-sdk/client-sns';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { handler } from '../lib/guardrails/kill-switch.ts';

const stop = vi.spyOn(LambdaClient.prototype, 'send');
const publish = vi.spyOn(SNSClient.prototype, 'send');

beforeEach(() => {
  vi.stubEnv('BACKEND_FUNCTION_NAME', 'purseloop-backend');
  vi.stubEnv('ALERTS_TOPIC_ARN', 'alerts');
  vi.spyOn(console, 'log').mockReturnValue();
  stop.mockReset().mockResolvedValue({} as never);
  publish.mockReset().mockResolvedValue({} as never);
});

afterEach(() => vi.unstubAllEnvs());

function sentSubject(): string | undefined {
  return (publish.mock.calls[0]![0] as PublishCommand).input.Subject;
}

it('stops the backend and says so', async () => {
  await handler();

  expect((stop.mock.calls[0]![0] as PutFunctionConcurrencyCommand).input).toEqual({
    FunctionName: 'purseloop-backend',
    ReservedConcurrentExecutions: 0,
  });
  expect(sentSubject()).toBe('Purseloop was stopped');
});

it('says that there is nothing to stop while the backend is not deployed', async () => {
  stop.mockRejectedValue(
    new ResourceNotFoundException({ $metadata: {}, message: 'not found' }) as never,
  );

  await handler();

  expect(sentSubject()).toBe('Purseloop kill switch: nothing to stop');
});

it('fails when the backend cannot be stopped, so that the alarm goes off', async () => {
  stop.mockRejectedValue(new Error('access denied') as never);

  await expect(handler()).rejects.toThrow('access denied');
  expect(publish).not.toHaveBeenCalled();
});
