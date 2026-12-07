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


def test_deploy_role_trust_requires_exact_github_repo_branch_and_audience():
    bootstrap = _template("bootstrap.yaml")
    role = bootstrap["Resources"]["DeployRole"]["Properties"]
    defaults = {
        name: bootstrap["Parameters"][name]["Default"]
        for name in ("GitHubOwner", "GitHubRepo", "Branch")
    }
    assert defaults == {"GitHubOwner": "tangenhao2006", "GitHubRepo": "citybranch", "Branch": "main"}
    assert role["AssumeRolePolicyDocument"]["Statement"] == [{
        "Effect": "Allow",
        "Action": "sts:AssumeRoleWithWebIdentity",
        "Principal": {"Federated": {"If": [
            "CreateGitHubOidcProvider", {"Ref": "GitHubOidcProvider"}, {"Ref": "ExistingOidcProviderArn"},
        ]}},
        "Condition": {"StringEquals": {
            "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
            "token.actions.githubusercontent.com:sub": {
                "Sub": "repo:${GitHubOwner}/${GitHubRepo}:ref:refs/heads/${Branch}",
            },
        }},
    }]
