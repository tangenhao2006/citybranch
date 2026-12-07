import re
from pathlib import Path

import pytest

yaml = pytest.importorskip("yaml")


INFRA = Path(__file__).resolve().parents[1] / "infra"
RESOURCE_ACTION_PREFIXES = {
    "AWS::Budgets::Budget": "budgets",
    "AWS::CloudWatch::Alarm": "cloudwatch",
    "AWS::CloudWatch::Dashboard": "cloudwatch",
    "AWS::DynamoDB::Table": "dynamodb",
    "AWS::IAM::Role": "iam",
    "AWS::Logs::LogGroup": "logs",
    "AWS::Logs::MetricFilter": "logs",
    "AWS::SNS::Subscription": "sns",
    "AWS::SNS::Topic": "sns",
    "AWS::SNS::TopicPolicy": "sns",
    "AWS::Serverless::Function": "lambda",
    "AWS::Serverless::HttpApi": "apigateway",
}


class CloudFormationLoader(yaml.SafeLoader):
    pass


def _intrinsic(loader, tag, node):
    if isinstance(node, yaml.SequenceNode):
        value = loader.construct_sequence(node)
    elif isinstance(node, yaml.MappingNode):
        value = loader.construct_mapping(node)
    else:
        value = loader.construct_scalar(node)
    return {tag: value}


CloudFormationLoader.add_multi_constructor("!", _intrinsic)


def _template(name):
    return yaml.load((INFRA / name).read_text(encoding="utf-8"), Loader=CloudFormationLoader)


def _deploy_role_policy_statements():
    bootstrap = _template("bootstrap.yaml")
    role = bootstrap["Resources"]["DeployRole"]["Properties"]
    return [
        statement
        for policy in role["Policies"]
        for statement in policy["PolicyDocument"]["Statement"]
    ]


def test_deploy_email_secrets_are_only_available_to_the_cloudformation_deploy_step():
    workflow = (INFRA.parent / ".github" / "workflows" / "ci.yml").read_text(encoding="utf-8")
    deploy_job = yaml.safe_load(workflow)["jobs"]["deploy-aws"]
    (deploy_step,) = [
        step for step in deploy_job["steps"] if "aws cloudformation deploy" in step.get("run", "")
    ]

    for name in ("AWS_BUDGET_EMAIL", "AWS_ALARM_EMAIL"):
        secret = "${{ secrets." + name + " }}"
        assert deploy_step.get("env", {}).get(name) == secret
        assert workflow.count(secret) == 1
        assert name not in deploy_job.get("env", {})
        for step in deploy_job["steps"]:
            if step is not deploy_step:
                assert name not in step.get("env", {})

    assert not re.search(r"\bvars\.AWS_\w*EMAIL\b", workflow)


def test_deploy_role_policy_covers_api_template_resource_types():
    prefixes = set()
    for statement in _deploy_role_policy_statements():
        if statement["Effect"] == "Allow":
            actions = statement["Action"]
            if isinstance(actions, str):
                actions = [actions]
            prefixes.update(action.split(":", 1)[0] for action in actions)

    for resource in _template("template.yaml")["Resources"].values():
        resource_type = resource["Type"]
        assert resource_type in RESOURCE_ACTION_PREFIXES, resource_type
        assert RESOURCE_ACTION_PREFIXES[resource_type] in prefixes, resource_type


def test_deploy_role_allows_cloudformation_cli_and_role_lifecycle():
    statements = {statement["Sid"]: statement for statement in _deploy_role_policy_statements()}
    assert {
        "cloudformation:GetTemplateSummary",
        "cloudformation:CreateChangeSet",
        "cloudformation:ExecuteChangeSet",
        "cloudformation:DescribeChangeSet",
        "cloudformation:DescribeStacks",
        "cloudformation:DescribeStackEvents",
        "cloudformation:DeleteStack",
    } <= set(statements["ApiStackChangeSets"]["Action"])
    assert "iam:ListRoleTags" in statements["ManageApiExecutionRole"]["Action"]
    assert statements["PassApiExecutionRole"]["Action"] == "iam:PassRole"
    assert statements["PassApiExecutionRole"]["Condition"]["StringEquals"] == {
        "iam:PassedToService": "lambda.amazonaws.com",
    }


def test_deploy_role_requires_the_runtime_boundary():
    statements = _deploy_role_policy_statements()
    boundary = {"Ref": "ApiExecutionBoundary"}
    restricted_actions = {
        "iam:CreateRole",
        "iam:PutRolePolicy",
        "iam:PutRolePermissionsBoundary",
        "iam:UpdateAssumeRolePolicy",
    }
    granted = set()
    for statement in statements:
        if statement["Effect"] == "Allow":
            actions = statement["Action"]
            if isinstance(actions, str):
                actions = [actions]
            restricted_grants = restricted_actions.intersection(actions)
            if restricted_grants:
                assert statement["Condition"]["StringEquals"]["iam:PermissionsBoundary"] == boundary
                granted.update(restricted_grants)
    assert granted == restricted_actions

    denies = {statement["Sid"]: statement for statement in statements if statement["Effect"] == "Deny"}
    assert denies["DenyBoundaryRemoval"]["Action"] == "iam:DeleteRolePermissionsBoundary"
    assert denies["DenyOtherBoundaries"]["Action"] == "iam:PutRolePermissionsBoundary"
    assert denies["DenyOtherBoundaries"]["Condition"]["StringNotEquals"] == {
        "iam:PermissionsBoundary": boundary,
    }

    api = _template("template.yaml")
    assert api["Parameters"]["PermissionsBoundaryArn"]["Default"] == ""
    assert api["Resources"]["ApiRole"]["Properties"]["PermissionsBoundary"] == {
        "If": ["HasPermissionsBoundary", {"Ref": "PermissionsBoundaryArn"}, {"Ref": "AWS::NoValue"}],
    }
    bootstrap = _template("bootstrap.yaml")
    assert bootstrap["Outputs"]["PermissionsBoundaryArn"]["Value"] == boundary
    runtime_boundary = bootstrap["Resources"]["ApiExecutionBoundary"]
    assert runtime_boundary["Type"] == "AWS::IAM::ManagedPolicy"
    assert runtime_boundary["Properties"]["PolicyDocument"]["Statement"] == [
        {
            "Effect": "Allow",
            "Action": ["logs:CreateLogStream", "logs:PutLogEvents"],
            "Resource": {"Sub": "arn:${AWS::Partition}:logs:${AWS::Region}:${AWS::AccountId}:"
                                "log-group:/aws/lambda/citybranch-api-api:log-stream:*"},
        },
        {
            "Effect": "Allow",
            "Action": ["dynamodb:GetItem", "dynamodb:UpdateItem"],
            "Resource": {"Sub": "arn:${AWS::Partition}:dynamodb:${AWS::Region}:${AWS::AccountId}:"
                                "table/citybranch-api-*"},
        },
    ]


def test_deploy_role_policy_follows_the_bootstrap_region():
    statements = {statement["Sid"]: statement for statement in _deploy_role_policy_statements()}
    for statement in statements.values():
        resources = statement["Resource"]
        if not isinstance(resources, list):
            resources = [resources]
        for resource in resources:
            arn = resource.get("Sub", "") if isinstance(resource, dict) else resource
            assert not re.search(r"\b[a-z]{2}(?:-[a-z]+)+-\d+\b", arn), arn
            if arn.startswith("arn:") and statement["Sid"] not in {
                "ManageApiExecutionRole", "PassApiExecutionRole",
                "CreateApiGatewayServiceLinkedRole", "ApiDashboard", "ApiBudget",
                "ConfigureBoundedApiExecutionRole", "DenyBoundaryRemoval", "DenyOtherBoundaries",
            }:
                assert ":${AWS::Region}:" in arn, arn

    assert statements["HttpApiLogDelivery"]["Condition"]["StringEquals"] == {
        "aws:RequestedRegion": {"Ref": "AWS::Region"},
    }

    api = _template("template.yaml")["Resources"]
    dashboard = api["Dashboard"]["Properties"]["DashboardName"]["Sub"]
    budget = api["MonthlyBudget"]["Properties"]["Budget"]["BudgetName"]["Sub"]
    assert statements["ApiDashboard"]["Resource"]["Sub"] == (
        "arn:${AWS::Partition}:cloudwatch::${AWS::AccountId}:dashboard/"
        + dashboard.replace("${AWS::StackName}", "citybranch-api")
    )
    assert statements["ApiBudget"]["Resource"]["Sub"] == (
        "arn:${AWS::Partition}:budgets::${AWS::AccountId}:budget/"
        + budget.replace("${AWS::StackName}", "citybranch-api")
    )


def _resolve_oidc_subject(subject, conditions, parameters):
    def resolve(expression):
        match expression:
            case {"Ref": name}:
                return parameters[name]
            case {"Sub": template}:
                return re.sub(r"\$\{([^}]+)\}", lambda match: parameters[match[1]], template)
            case {"If": [condition, when_true, when_false]}:
                return resolve(when_true if resolve(conditions[condition]) else when_false)
            case {"And": operands}:
                return all(resolve(operand) for operand in operands)
            case {"Not": [operand]}:
                return not resolve(operand)
            case {"Equals": [left, right]}:
                return resolve(left) == resolve(right)
            case str():
                return expression
            case _:
                raise AssertionError(f"Unsupported OIDC subject expression: {expression!r}")

    return resolve(subject)


@pytest.mark.parametrize(
    ("overrides", "expected_subject"),
    [
        pytest.param(
            {},
            "repo:tangenhao2006@309195618/citybranch@1481464266:ref:refs/heads/main",
            id="immutable-defaults",
        ),
        pytest.param(
            {"GitHubOwnerId": "", "GitHubRepoId": ""},
            "repo:tangenhao2006/citybranch:ref:refs/heads/main",
            id="legacy-with-empty-ids",
        ),
    ],
)
def test_deploy_role_trust_requires_exact_github_repo_branch_and_audience(overrides, expected_subject):
    bootstrap = _template("bootstrap.yaml")
    role = bootstrap["Resources"]["DeployRole"]["Properties"]
    defaults = {
        name: parameter["Default"] for name, parameter in bootstrap["Parameters"].items()
    }
    statements = role["AssumeRolePolicyDocument"]["Statement"]
    string_equals = statements[0]["Condition"]["StringEquals"]
    subject_key = "token.actions.githubusercontent.com:sub"
    string_equals[subject_key] = _resolve_oidc_subject(
        string_equals[subject_key], bootstrap["Conditions"], defaults | overrides
    )
    assert statements == [{
        "Effect": "Allow",
        "Action": "sts:AssumeRoleWithWebIdentity",
        "Principal": {"Federated": {"If": [
            "CreateGitHubOidcProvider", {"Ref": "GitHubOidcProvider"}, {"Ref": "ExistingOidcProviderArn"},
        ]}},
        "Condition": {"StringEquals": {
            "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
            subject_key: expected_subject,
        }},
    }]
