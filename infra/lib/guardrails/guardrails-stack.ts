import { fileURLToPath } from 'node:url';
import {
  ArnFormat,
  CfnCondition,
  CfnOutput,
  CfnParameter,
  Duration,
  Fn,
  RemovalPolicy,
  Stack,
  type StackProps,
  Validations,
} from 'aws-cdk-lib';
import * as budgets from 'aws-cdk-lib/aws-budgets';
import * as ce from 'aws-cdk-lib/aws-ce';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import { SnsAction } from 'aws-cdk-lib/aws-cloudwatch-actions';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction, OutputFormat } from 'aws-cdk-lib/aws-lambda-nodejs';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as sns from 'aws-cdk-lib/aws-sns';
import { EmailSubscription, LambdaSubscription } from 'aws-cdk-lib/aws-sns-subscriptions';
import type { Construct } from 'constructs';
import { BACKEND_FUNCTION_NAME } from '../backend-function-name.ts';

// In USD, the currency AWS bills in.
const ALERT_THRESHOLDS = [1, 3];
const KILL_SWITCH_THRESHOLD = 5;
const ANOMALY_THRESHOLD = 1;

export class GuardrailsStack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    const alertEmail = new CfnParameter(this, 'AlertEmail', {
      description: 'Receives every spending alert',
      allowedPattern: '[^@\\s]+@[^@\\s]+\\.[^@\\s]+',
      noEcho: true,
    }).valueAsString;

    const alerts = new sns.Topic(this, 'Alerts', { displayName: 'Purseloop' });
    alerts.addSubscription(new EmailSubscription(alertEmail));

    const killSwitchTopic = this.addKillSwitch(alerts);
    this.addBudget(alertEmail, killSwitchTopic);
    this.addAnomalyDetection(alertEmail);

    new CfnOutput(this, 'KillSwitchTopicArn', { value: killSwitchTopic.topicArn });
  }

  private addKillSwitch(alerts: sns.Topic): sns.Topic {
    const topic = new sns.Topic(this, 'KillSwitchTopic');
    topic.addToResourcePolicy(
      new iam.PolicyStatement({
        actions: ['sns:Publish'],
        principals: [new iam.ServicePrincipal('budgets.amazonaws.com')],
        resources: [topic.topicArn],
        conditions: {
          StringEquals: { 'aws:SourceAccount': this.account },
          ArnLike: { 'aws:SourceArn': `arn:aws:budgets::${this.account}:*` },
        },
      }),
    );

    const killSwitch = new NodejsFunction(this, 'KillSwitch', {
      functionName: 'purseloop-kill-switch',
      entry: fileURLToPath(new URL('kill-switch.ts', import.meta.url)),
      runtime: lambda.Runtime.NODEJS_24_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 256,
      timeout: Duration.seconds(30),
      bundling: { format: OutputFormat.ESM },
      environment: {
        BACKEND_FUNCTION_NAME,
        ALERTS_TOPIC_ARN: alerts.topicArn,
      },
      logGroup: new logs.LogGroup(this, 'KillSwitchLogs', {
        retention: logs.RetentionDays.TWO_WEEKS,
        removalPolicy: RemovalPolicy.DESTROY,
      }),
    });
    killSwitch.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['lambda:PutFunctionConcurrency'],
        resources: [
          this.formatArn({
            service: 'lambda',
            resource: 'function',
            resourceName: BACKEND_FUNCTION_NAME,
            arnFormat: ArnFormat.COLON_RESOURCE_NAME,
          }),
        ],
      }),
    );
    alerts.grantPublish(killSwitch);
    topic.addSubscription(new LambdaSubscription(killSwitch));

    new cloudwatch.Alarm(this, 'KillSwitchFailed', {
      alarmDescription: 'The kill switch failed, so the backend may still be costing money.',
      metric: killSwitch.metricErrors({ period: Duration.minutes(5) }),
      threshold: 1,
      evaluationPeriods: 1,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(new SnsAction(alerts));

    return topic;
  }

  private addBudget(alertEmail: string, killSwitchTopic: sns.Topic): void {
    const email = { subscriptionType: 'EMAIL', address: alertEmail };
    const notify = (
      notificationType: 'ACTUAL' | 'FORECASTED',
      threshold: number,
      subscribers: budgets.CfnBudget.SubscriberProperty[],
    ): budgets.CfnBudget.NotificationWithSubscribersProperty => ({
      notification: {
        notificationType,
        comparisonOperator: 'GREATER_THAN',
        threshold,
        thresholdType: 'ABSOLUTE_VALUE',
      },
      subscribers,
    });

    const budget = new budgets.CfnBudget(this, 'MonthlyBudget', {
      budget: {
        budgetName: 'purseloop-monthly',
        budgetType: 'COST',
        timeUnit: 'MONTHLY',
        budgetLimit: { amount: KILL_SWITCH_THRESHOLD, unit: 'USD' },
      },
      notificationsWithSubscribers: [
        ...ALERT_THRESHOLDS.flatMap((threshold) => [
          notify('ACTUAL', threshold, [email]),
          notify('FORECASTED', threshold, [email]),
        ]),
        notify('ACTUAL', KILL_SWITCH_THRESHOLD, [
          email,
          { subscriptionType: 'SNS', address: killSwitchTopic.topicArn },
        ]),
      ],
    });
    // Budgets checks that it may publish to the topic when the budget is created.
    budget.node.addDependency(killSwitchTopic);
  }

  private addAnomalyDetection(alertEmail: string): void {
    // AWS allows one monitor of this kind per account, and may have created it already.
    const existingMonitorArn = new CfnParameter(this, 'ExistingAnomalyMonitorArn', {
      description: 'The services monitor of this account, if it already has one',
      default: '',
    }).valueAsString;
    const needsMonitor = new CfnCondition(this, 'NeedsAnomalyMonitor', {
      expression: Fn.conditionEquals(existingMonitorArn, ''),
    });

    const monitor = new ce.CfnAnomalyMonitor(this, 'AnomalyMonitor', {
      monitorName: 'purseloop-services',
      monitorType: 'DIMENSIONAL',
      monitorDimension: 'SERVICE',
    });
    monitor.cfnOptions.condition = needsMonitor;

    new ce.CfnAnomalySubscription(this, 'AnomalySubscription', {
      subscriptionName: 'purseloop-anomalies',
      frequency: 'DAILY',
      monitorArnList: [
        Fn.conditionIf(
          needsMonitor.logicalId,
          monitor.attrMonitorArn,
          existingMonitorArn,
        ).toString(),
      ],
      subscribers: [{ type: 'EMAIL', address: alertEmail }],
      thresholdExpression: JSON.stringify({
        Dimensions: {
          Key: 'ANOMALY_TOTAL_IMPACT_ABSOLUTE',
          MatchOptions: ['GREATER_THAN_OR_EQUAL'],
          Values: [String(ANOMALY_THRESHOLD)],
        },
      }),
    });
    Validations.of(this).acknowledge({
      id: 'CloudFormation-Validate::W1030',
      reason: 'With the empty default, the condition picks the new monitor instead.',
    });
  }
}
