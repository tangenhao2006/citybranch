# CityBranch API on AWS

GitHub Pages serves the site and its static data. For live requests that target AWS, the browser calls an API Gateway HTTP API, which runs the same Python routes as the Render server. DynamoDB stores shared daily and monthly quotas. CloudWatch collects request and function logs for 14 days and shows request counts, 4xx and 5xx responses, Lambda errors and throttles, duration percentiles, cold starts and DynamoDB throttling. The stack sends HTTP 5xx rate, handled application errors and p95 latency alarms to SNS.

The Pages build currently points at Render. Once you are ready to switch it, use the stack's `ApiUrl` as the origin for the Pages API calls in `dist/data-source.js`, `dist/future-works.js` and the three `dist/trip-venues-*.js` files that reference Render. The gateway allows cross-origin GET requests from Pages.

## One-time setup

1. Choose an existing private S3 artifact bucket in `ca-central-1` for Lambda packages. Packages use the `citybranch-api/` prefix.
2. Set up GitHub's IAM OIDC provider with issuer `https://token.actions.githubusercontent.com` and audience `sts.amazonaws.com`. Create a deploy role whose trust policy allows `sts:AssumeRoleWithWebIdentity` from that provider. Restrict its `StringEquals` conditions to these claims, using your repository's owner and name if you deploy a fork. [GitHub OIDC setup](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws)

   ```json
   {
     "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
     "token.actions.githubusercontent.com:sub": "repo:tangenhao2006/citybranch:ref:refs/heads/main"
   }
   ```

   Grant access to read and write the artifact prefix, create and execute change sets for the `citybranch-api` stack with the SAM transform, and provision the resources in [the template](../infra/template.yaml). This includes managing and passing the Lambda execution role and configuring CloudWatch Logs delivery for the HTTP API. The Lambda execution role itself can only write its log streams and read or update items in its quota table.
3. In **Settings → Secrets and variables → Actions → Variables**, set `AWS_ARTIFACT_BUCKET`, `AWS_BUDGET_EMAIL` and optionally `AWS_ALARM_EMAIL`. Set `AWS_DEPLOY_ROLE_ARN` to enable deployment after tests and template validation on pushes to `main`. If you set the alarm email, confirm the SNS subscription from your inbox.

## Deploy and smoke test

CI uses the same AWS CLI v2 commands as this manual deployment. The CLI needs credentials with the deploy permissions above. Set the artifact bucket and budget recipient in your shell before running these commands.

```sh
python3 scripts/build_lambda.py
aws cloudformation package --region ca-central-1 \
  --template-file infra/template.yaml --s3-bucket "$AWS_ARTIFACT_BUCKET" \
  --s3-prefix citybranch-api --output-template-file infra/.packaged.yaml
aws cloudformation deploy --region ca-central-1 --stack-name citybranch-api \
  --template-file infra/.packaged.yaml --capabilities CAPABILITY_IAM CAPABILITY_AUTO_EXPAND \
  --no-fail-on-empty-changeset --parameter-overrides "DeployedCommit=$(git rev-parse HEAD)" \
  "BudgetEmail=$AWS_BUDGET_EMAIL" "AlarmEmail=${AWS_ALARM_EMAIL:-}"
```

Set `MonthlyBudgetUsd` in the deployment overrides to change the default USD 10 monthly account budget. Read the API and dashboard links from the stack outputs. The status endpoint returns the first 12 characters of the deployed SHA.

```sh
api_url=$(aws cloudformation describe-stacks --region ca-central-1 --stack-name citybranch-api \
  --query "Stacks[0].Outputs[?OutputKey=='ApiUrl'].OutputValue | [0]" --output text)
curl -fsS -i -H 'Origin: https://tangenhao2006.github.io' "$api_url/api/status"
```

## Fallbacks and costs

Google Routes and AMap driving fall back to OSRM or planner estimates. Mainland transit uses the crowd model when AMap is off. Live alerts that require ODPT or Île-de-France Mobilités keys return `off`. Public sources such as LA Metro alerts, weather and the Toei timetable remain available, subject to upstream availability. Live Paris rail returns `unavailable` on Lambda. The regional timetable is too large to make a reliable dependency of the API build, and its service calendar can expire between releases. GitHub Pages publishes static Paris data and Render continues to refresh its live timetable.

The API targets 5 requests per second with bursts of 10. Reserved Lambda concurrency is optional. The default `ReservedConcurrency=0` omits the cap. Set a positive integer in the deployment overrides only when the account has sufficient unreserved concurrency. At low traffic, expect a few USD per month or less, depending on usage and free tier eligibility. For example, 100,000 invocations averaging half a second at 512 MB use 25,000 GB-seconds, plus request, logging and monitoring charges. DynamoDB writes occur only when CityBranch reserves a keyed upstream call. The default USD 10 budget emails when actual account spend exceeds the threshold. Throttles bound throughput and the budget provides an alert. AWS continues billing for usage. [CloudWatch pricing](https://aws.amazon.com/cloudwatch/pricing/), [AWS Budgets pricing](https://aws.amazon.com/aws-cost-management/aws-budgets/pricing/), [AWS Pricing Calculator](https://calculator.aws/)

CloudFormation manages Lambda's `Environment.Variables` map. The next stack deployment replaces keys added directly in the Lambda console.

## Teardown

Clear `AWS_DEPLOY_ROLE_ARN` to disable future CI deployments, then delete the stack. This deletes the API, counters, logs, budget and monitoring resources. The existing artifact bucket and its uploaded packages stay in S3.

```sh
aws cloudformation delete-stack --region ca-central-1 --stack-name citybranch-api
```
