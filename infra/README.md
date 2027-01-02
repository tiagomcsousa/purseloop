# Infrastructure

AWS CDK app in TypeScript ([ADR-0008](../docs/adr/0008-infrastructure-as-code-with-cdk.md)). Node runs the TypeScript files directly, so there is no build output. Everything is in `eu-west-1`.

| Stack               | Contents                                                                                                                                                       |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GuardrailsStack`   | Budget alerts at $1 and $3, a kill switch at $5 and Cost Anomaly Detection ([ADR-0009](../docs/adr/0009-cost-guardrails.md)). Deployed before everything else. |
| `DeployAccessStack` | The role that GitHub Actions assumes to deploy. It has no permissions until step G4 of the [go-live plan](../docs/go-live-plan.md).                            |

The kill switch sets the reserved concurrency of the Lambda function `purseloop-backend` to 0. If the switch itself fails, an alarm sends an email.

## Commands

Run from `infra/` in PowerShell, with Node 24. None of them needs AWS.

| Command                             | What it does                           |
| ----------------------------------- | -------------------------------------- |
| `npm ci`                            | Installs the dependencies              |
| `npm run build`                     | Checks the types                       |
| `npm test`                          | Runs the tests                         |
| `npm run synth`                     | Generates the CloudFormation templates |
| `npm run lint` and `npm run format` | Lint and formatting                    |

## First deployment

Never put the emails, account IDs or ARNs from these steps in the repository, because it is public.

### 1. Accounts

In the existing account, as the root user:

1. Turn on MFA for the root user.
2. Open **AWS Organizations** and create an organization.
3. Open **Cost Explorer** once. This turns it on, which can take a day.
4. In AWS Organizations, add an account named `Purseloop`. It needs an email address that no AWS account uses yet. Leave IAM access to billing allowed.

The new account has no root password. Leave it that way, so there is nothing to steal.

### 2. Sign-in from this computer

Still in the existing account:

1. Open **IAM Identity Center**, choose the region Ireland, and enable it for the organization.
2. Create a user for yourself and turn on MFA.
3. Create a permission set from the predefined `AdministratorAccess`.
4. Assign the user to the `Purseloop` account with that permission set.

Install the AWS CLI, then open a new window:

```powershell
winget install Amazon.AWSCLI
```

Create the profile. It asks for the start URL, which is in Identity Center. Choose the `Purseloop` account and the region `eu-west-1`.

```powershell
aws configure sso --profile purseloop
```

### 3. Deploy

Use the profile in this window. The second command must show the ID of the `Purseloop` account, not the existing one.

```powershell
$env:AWS_PROFILE = "purseloop"
```

```powershell
aws sts get-caller-identity
```

AWS allows one anomaly monitor for services in each account and may have created it already. Check first:

```powershell
aws ce get-anomaly-monitors
```

If the list has a monitor with `"MonitorDimension": "SERVICE"`, add `--parameters ExistingAnomalyMonitorArn=<its MonitorArn>` to the deploy of `GuardrailsStack` below.

```powershell
npm ci
```

```powershell
npx cdk bootstrap
```

```powershell
npx cdk deploy GuardrailsStack --parameters AlertEmail=<your email>
```

```powershell
npx cdk deploy DeployAccessStack
```

Later deploys remember the parameters. If the session expires, run `aws sso login --profile purseloop`.

### 4. Check

1. Click the confirmation link in the email from AWS Notifications. Without it, no message from the kill switch arrives.
2. Test the kill switch, with the `KillSwitchTopicArn` that the deploy printed. An email must say that there is nothing to stop.

   ```powershell
   aws sns publish --topic-arn <KillSwitchTopicArn> --message test
   ```

3. In the repository on GitHub, under **Settings > Environments**, create `production`. Under deployment branches, allow only `main`.

## After the kill switch stopped the app

Find and fix the cause first. A budget sends each alert once a month, so **the kill switch does not act a second time in the same month**. To allow the backend to run again:

```powershell
aws lambda delete-function-concurrency --function-name purseloop-backend
```
