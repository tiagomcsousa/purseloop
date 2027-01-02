import cdkJson from '../cdk.json' with { type: 'json' };
import { Match, Template } from 'aws-cdk-lib/assertions';
import type { Stack } from 'aws-cdk-lib';
import { describe, expect, it } from 'vitest';
import { createApp } from '../lib/app.ts';

const stacks = createApp({ context: cdkJson.context }).node.children as Stack[];
const templates = stacks.map((stack) => Template.fromStack(stack));
const guardrails = Template.fromStack(
  stacks.find((stack) => stack.stackName === 'GuardrailsStack')!,
);

function resources(type: string) {
  return templates.flatMap((template) =>
    Object.values(template.findResources(type)).map((resource) => resource['Properties']),
  );
}

// ADR-0009. Allowing one of these needs a new ADR.
const COST_TRAPS = [
  'AWS::EC2::NatGateway',
  'AWS::EC2::EIP',
  'AWS::ElasticLoadBalancingV2::LoadBalancer',
  'AWS::KMS::Key',
  'AWS::SecretsManager::Secret',
  'AWS::RDS::DBInstance',
];

describe('every stack', () => {
  it.each(COST_TRAPS)('has no %s', (type) => {
    templates.forEach((template) => template.resourceCountIs(type, 0));
  });

  it('keeps logs for 14 days', () => {
    const logGroups = resources('AWS::Logs::LogGroup');
    const functions = resources('AWS::Lambda::Function');

    expect(functions).not.toHaveLength(0);
    logGroups.forEach((logGroup) => expect(logGroup.RetentionInDays).toBe(14));
    functions.forEach((lambda) => expect(lambda.LoggingConfig?.LogGroup).toBeDefined());
  });

  it('tags its resources', () => {
    const tag = { Key: 'project', Value: 'purseloop' };

    stacks.forEach((stack) => expect(stack.tags.tagValues()).toEqual({ project: 'purseloop' }));
    guardrails.hasResourceProperties('AWS::Budgets::Budget', { ResourceTags: [tag] });
    guardrails.hasResourceProperties('AWS::SNS::Topic', { Tags: [tag] });
  });
});

describe('the budget', () => {
  it('sends emails at 1 and 3 dollars, and also stops the backend at 5', () => {
    const budget = Object.values(guardrails.findResources('AWS::Budgets::Budget'))[0]!;
    const notifications = budget['Properties'].NotificationsWithSubscribers.map(
      (item: {
        Notification: { NotificationType: string; Threshold: number };
        Subscribers: { SubscriptionType: string }[];
      }) => [
        item.Notification.NotificationType,
        item.Notification.Threshold,
        item.Subscribers.map((subscriber) => subscriber.SubscriptionType),
      ],
    );

    expect(notifications).toEqual([
      ['ACTUAL', 1, ['EMAIL']],
      ['FORECASTED', 1, ['EMAIL']],
      ['ACTUAL', 3, ['EMAIL']],
      ['FORECASTED', 3, ['EMAIL']],
      ['ACTUAL', 5, ['EMAIL', 'SNS']],
    ]);
  });
});

describe('the deploy role', () => {
  it('trusts only the production environment of this repository, and can do nothing yet', () => {
    const deployAccess = Template.fromStack(
      stacks.find((stack) => stack.stackName === 'DeployAccessStack')!,
    );
    deployAccess.hasResourceProperties('AWS::IAM::Role', {
      AssumeRolePolicyDocument: {
        Statement: [
          Match.objectLike({
            Condition: {
              StringEquals: {
                'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
                'token.actions.githubusercontent.com:sub':
                  'repo:tiagomcsousa@39371574/purseloop@1498508570:environment:production',
              },
            },
          }),
        ],
      },
      ManagedPolicyArns: Match.absent(),
      Policies: Match.absent(),
    });
    deployAccess.resourceCountIs('AWS::IAM::Policy', 0);
  });
});
