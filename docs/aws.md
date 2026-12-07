# CityBranch API on AWS

GitHub Pages serves the site and its static data. For live requests that target AWS, the browser calls an API Gateway HTTP API, which runs the same Python routes as the Render server. DynamoDB stores shared daily and monthly quotas. CloudWatch collects request and function logs for 14 days and shows request counts, 4xx and 5xx responses, Lambda errors and throttles, duration percentiles, cold starts and DynamoDB throttling. The stack sends HTTP 5xx rate, handled application errors and p95 latency alarms to SNS.

The [December 7, 2026 AWS API benchmark](benchmarks/aws-api-2026-12-07.md) records client timings, CloudWatch metrics and Lambda cold starts.

The Pages build currently points at Render. Once you are ready to switch it, use the stack's `ApiUrl` as the origin for the Pages API calls in `dist/data-source.js`, `dist/future-works.js` and the three `dist/trip-venues-*.js` files that reference Render. The gateway allows cross-origin GET requests from Pages.

## One-time setup

These commands and CI default to `us-east-2`. Use a region your AWS account allows. Some AWS Free plan accounts are restricted to a single region. Deploy the bootstrap and API stacks in the same region. If you use a different region, replace `us-east-2` throughout the commands and set `AWS_REGION` to that same value in GitHub.

Run the bootstrap from the repository root with AWS administrator credentials. It creates a private S3 bucket, a GitHub OIDC deploy role, a permissions boundary for the Lambda execution role, and the OIDC provider when needed. Lambda packages under `citybranch-api/` expire after 30 days.

```sh
aws cloudformation deploy --region us-east-2 --stack-name citybranch-bootstrap \
  --template-file infra/bootstrap.yaml --capabilities CAPABILITY_IAM
```

The deploy role trusts the immutable OIDC subject for the `main` branch of `tangenhao2006/citybranch` by default. To check which subject format your repository uses and look up its IDs, run these commands for the repository that runs the deploy workflow. [GitHub OIDC subject claims](https://docs.github.com/en/actions/reference/security/oidc#immutable-subject-claims)

```sh
gh api repos/OWNER/REPO/actions/oidc/customization/sub
gh api repos/OWNER/REPO --jq '.owner.id, .id'
```

When `use_immutable_subject` is `true`, set `GitHubOwnerId` and `GitHubRepoId` to the IDs in `sub_claim_prefix` (`repo:OWNER@OWNER-ID/REPO@REPO-ID`) or use the owner ID and repository ID from the second command, in that order. For a repository that uses the legacy subject (`repo:OWNER/REPO`), explicitly pass `GitHubOwnerId= GitHubRepoId=` in `--parameter-overrides` to clear both defaults.

For a fork, pass its `GitHubOwner` and `GitHubRepo` along with its own IDs or empty values, according to its OIDC settings. Add `Branch=YOUR_BRANCH` to the same overrides if needed. CI deploys only from `main` unless you also update its branch filters. If the bootstrap stack already exists, rerun the bootstrap deploy command with the updated template before retrying CI.

If your AWS account already has the GitHub OIDC provider, use the following command with its ARN. The existing provider must allow the `sts.amazonaws.com` audience. [GitHub OIDC setup](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws)

```sh
aws cloudformation deploy --region us-east-2 --stack-name citybranch-bootstrap \
  --template-file infra/bootstrap.yaml --capabilities CAPABILITY_IAM \
  --parameter-overrides CreateOidcProvider=false \
    ExistingOidcProviderArn=arn:aws:iam::123456789012:oidc-provider/token.actions.githubusercontent.com
```

From your repository checkout, read the bootstrap outputs and set the GitHub Actions repository variables and email secrets. GitHub Actions masks secret values in this public repository's workflow logs. Enter the budget email at the `gh secret set` prompt. Set the optional alarm email if you want SNS notifications, then confirm the SNS subscription from your inbox after deploy.

```sh
AWS_ARTIFACT_BUCKET=$(aws cloudformation describe-stacks --region us-east-2 \
  --stack-name citybranch-bootstrap \
  --query "Stacks[0].Outputs[?OutputKey=='ArtifactBucketName'].OutputValue | [0]" --output text)
AWS_DEPLOY_ROLE_ARN=$(aws cloudformation describe-stacks --region us-east-2 \
  --stack-name citybranch-bootstrap \
  --query "Stacks[0].Outputs[?OutputKey=='DeployRoleArn'].OutputValue | [0]" --output text)
AWS_PERMISSIONS_BOUNDARY_ARN=$(aws cloudformation describe-stacks --region us-east-2 \
  --stack-name citybranch-bootstrap \
  --query "Stacks[0].Outputs[?OutputKey=='PermissionsBoundaryArn'].OutputValue | [0]" --output text)

gh variable set AWS_ARTIFACT_BUCKET --body "$AWS_ARTIFACT_BUCKET"
gh variable set AWS_REGION --body us-east-2
gh variable set AWS_PERMISSIONS_BOUNDARY_ARN --body "$AWS_PERMISSIONS_BOUNDARY_ARN"
gh secret set AWS_BUDGET_EMAIL
gh secret set AWS_ALARM_EMAIL # Optional
gh variable set AWS_DEPLOY_ROLE_ARN --body "$AWS_DEPLOY_ROLE_ARN"
```

The GitHub deploy role requires the bootstrap's boundary ARN. IAM denies creation of the API execution role if the boundary is missing or differs. If an existing API stack was deployed without the boundary, use administrator credentials for the first update that applies it so CloudFormation can also roll back to the previous configuration if needed. Keep IAM roles matching `citybranch-api-ApiRole-*` reserved for the bounded API execution role.

The deploy role can provision the resources in [the API template](../infra/template.yaml). API Gateway generates API IDs, so management permissions cover the regional HTTP API collection, its APIs, and their tag endpoints. CloudWatch Logs delivery, resource-policy, and log-group discovery actions use a wildcard resource limited to the bootstrap stack's region.

## Deploy and smoke test

You can run the first API deployment locally using these AWS CLI v2 commands and credentials that have the deploy permissions. Set the artifact bucket and budget recipient in your shell before running them. Use the bootstrap's `AWS_PERMISSIONS_BOUNDARY_ARN` when deploying with the GitHub deploy role. A standalone local deployment with other credentials can leave the boundary parameter empty. With the repository variables and required budget email secret in place, subsequent pushes to `main` deploy after tests and template validation pass.

Rolling back to a build whose S3 artifact has expired may require rebuilding and packaging that commit.

```sh
python3 scripts/build_lambda.py
aws cloudformation package --region us-east-2 \
  --template-file infra/template.yaml --s3-bucket "$AWS_ARTIFACT_BUCKET" \
  --s3-prefix citybranch-api --output-template-file infra/.packaged.yaml
aws cloudformation deploy --region us-east-2 --stack-name citybranch-api \
  --template-file infra/.packaged.yaml --capabilities CAPABILITY_IAM CAPABILITY_AUTO_EXPAND \
  --no-fail-on-empty-changeset --parameter-overrides "DeployedCommit=$(git rev-parse HEAD)" \
  "BudgetEmail=$AWS_BUDGET_EMAIL" "AlarmEmail=${AWS_ALARM_EMAIL:-}" \
  "PermissionsBoundaryArn=${AWS_PERMISSIONS_BOUNDARY_ARN:-}"
```

Set `MonthlyBudgetUsd` in the deployment overrides to change the default USD 10 monthly account budget. Read the API and dashboard links from the stack outputs. The status endpoint returns the first 12 characters of the deployed SHA.

```sh
api_url=$(aws cloudformation describe-stacks --region us-east-2 --stack-name citybranch-api \
  --query "Stacks[0].Outputs[?OutputKey=='ApiUrl'].OutputValue | [0]" --output text)
curl -fsS -i -H 'Origin: https://tangenhao2006.github.io' "$api_url/api/status"
```

## Fallbacks and costs

Google Routes and AMap driving fall back to OSRM or planner estimates. Mainland transit uses the crowd model when AMap is off. Live alerts that require ODPT or Île-de-France Mobilités keys return `off`. Public sources such as LA Metro alerts, weather and the Toei timetable remain available, subject to upstream availability. Live Paris rail returns `unavailable` on Lambda. The regional timetable is too large to make a reliable dependency of the API build, and its service calendar can expire between releases. GitHub Pages publishes static Paris data and Render continues to refresh its live timetable.

The API targets 5 requests per second with bursts of 10. Reserved Lambda concurrency is optional. The default `ReservedConcurrency=0` omits the cap. Set a positive integer in the deployment overrides only when the account has sufficient unreserved concurrency. At low traffic, expect a few USD per month or less, depending on usage and free tier eligibility. For example, 100,000 invocations averaging half a second at 512 MB use 25,000 GB-seconds, plus request, logging and monitoring charges. DynamoDB writes occur only when CityBranch reserves a keyed upstream call. The default USD 10 budget emails when actual account spend exceeds the threshold. Throttles bound throughput and the budget provides an alert. AWS continues billing for usage. [CloudWatch pricing](https://aws.amazon.com/cloudwatch/pricing/), [AWS Budgets pricing](https://aws.amazon.com/aws-cost-management/aws-budgets/pricing/), [AWS Pricing Calculator](https://calculator.aws/)

CloudFormation manages Lambda's `Environment.Variables` map. The next stack deployment replaces keys added directly in the Lambda console.

## Teardown

Run `gh variable delete AWS_DEPLOY_ROLE_ARN` to disable future CI deployments and wait for any in-progress deployment to finish. With administrator credentials, look up the artifact bucket, then delete the API stack and wait for deletion to complete. Empty the bucket before deleting the bootstrap stack. The bootstrap stack deletes the empty bucket, deploy role, permissions boundary, and any OIDC provider it created. If other roles use that provider, migrate them before deleting the bootstrap stack.

```sh
AWS_ARTIFACT_BUCKET=$(aws cloudformation describe-stacks --region us-east-2 \
  --stack-name citybranch-bootstrap \
  --query "Stacks[0].Outputs[?OutputKey=='ArtifactBucketName'].OutputValue | [0]" --output text)
aws cloudformation delete-stack --region us-east-2 --stack-name citybranch-api
aws cloudformation wait stack-delete-complete --region us-east-2 --stack-name citybranch-api
aws s3 rm "s3://$AWS_ARTIFACT_BUCKET" --recursive --region us-east-2
aws cloudformation delete-stack --region us-east-2 --stack-name citybranch-bootstrap
aws cloudformation wait stack-delete-complete --region us-east-2 --stack-name citybranch-bootstrap
```

Remove the remaining GitHub repository variables `AWS_ARTIFACT_BUCKET`, `AWS_PERMISSIONS_BOUNDARY_ARN`, and `AWS_REGION` with `gh variable delete NAME`. Remove the email secrets `AWS_BUDGET_EMAIL` and `AWS_ALARM_EMAIL` with `gh secret delete NAME` if set.
