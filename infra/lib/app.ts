import { App, type AppProps, Tags } from 'aws-cdk-lib';
import { DeployAccessStack } from './deploy-access-stack.ts';
import { GuardrailsStack } from './guardrails/guardrails-stack.ts';

export function createApp(props?: AppProps): App {
  const app = new App(props);
  const tags = { project: 'purseloop' };
  const env = { account: process.env['CDK_DEFAULT_ACCOUNT'], region: 'eu-west-1' };

  const guardrails = new GuardrailsStack(app, 'GuardrailsStack', {
    env,
    tags,
    description: 'Purseloop: spending alerts and the kill switch (ADR-0009)',
    terminationProtection: true,
  });
  const deployAccess = new DeployAccessStack(app, 'DeployAccessStack', {
    env,
    tags,
    description: 'Purseloop: lets GitHub Actions deploy without stored keys (ADR-0010)',
  });
  deployAccess.addStackDependency(guardrails);

  // The tags of a stack may not reach budgets and anomaly monitors.
  Object.entries(tags).forEach(([key, value]) => Tags.of(app).add(key, value));
  return app;
}
