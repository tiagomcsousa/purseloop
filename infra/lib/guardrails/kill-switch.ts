import {
  LambdaClient,
  PutFunctionConcurrencyCommand,
  ResourceNotFoundException,
} from '@aws-sdk/client-lambda';
import { PublishCommand, SNSClient } from '@aws-sdk/client-sns';

const lambda = new LambdaClient();
const sns = new SNSClient();

export async function handler(): Promise<void> {
  const backend = process.env['BACKEND_FUNCTION_NAME'];
  const stopped = await stop(backend);
  console.log(JSON.stringify({ event: 'kill_switch', backend, stopped }));

  await sns.send(
    new PublishCommand({
      TopicArn: process.env['ALERTS_TOPIC_ARN'],
      Subject: stopped ? 'Purseloop was stopped' : 'Purseloop kill switch: nothing to stop',
      Message: stopped
        ? 'Spending crossed the limit, so the backend was stopped. Find the cause before starting it again. The steps are in infra/README.md.'
        : 'Spending crossed the limit, but the backend is not deployed. Something else in the account is costing money.',
    }),
  );
}

async function stop(backend: string | undefined): Promise<boolean> {
  try {
    await lambda.send(
      new PutFunctionConcurrencyCommand({
        FunctionName: backend,
        ReservedConcurrentExecutions: 0,
      }),
    );
    return true;
  } catch (error) {
    if (error instanceof ResourceNotFoundException) {
      return false;
    }
    throw error;
  }
}
