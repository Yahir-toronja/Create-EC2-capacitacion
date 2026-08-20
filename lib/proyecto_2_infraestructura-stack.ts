import * as cdk from "aws-cdk-lib";
import * as ec2 from "aws-cdk-lib/aws-ec2";
import * as ecr from "aws-cdk-lib/aws-ecr";
import * as iam from "aws-cdk-lib/aws-iam";
import { Construct } from "constructs";

const DEFAULT_ECR_REPOSITORY_NAME = "proyecto-2-capacitacion";
const UBUNTU_24_04_AMI_PARAMETER =
  "/aws/service/canonical/ubuntu/server/noble/stable/current/amd64/hvm/ebs-gp3/ami-id";

export class Proyecto2InfraestructuraStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    const repositoryContext = this.node.tryGetContext("ecrRepository") as
      | unknown
      | undefined;
    const repositoryName =
      repositoryContext === undefined
        ? DEFAULT_ECR_REPOSITORY_NAME
        : repositoryContext;

    if (typeof repositoryName !== "string" || repositoryName.trim() === "") {
      throw new Error(
        'El contexto "ecrRepository" debe ser un nombre de repositorio ECR válido.',
      );
    }

    // VPC
    const vpc = new ec2.Vpc(this, "ApplicationVpc", {
      maxAzs: 2,
      natGateways: 0,
      subnetConfiguration: [
        {
          cidrMask: 24,
          name: "Public",
          subnetType: ec2.SubnetType.PUBLIC,
        },
      ],
    });

    // Security Group
    const securityGroup = new ec2.SecurityGroup(
      this,
      "ApplicationSecurityGroup",
      {
        vpc,
        allowAllOutbound: true,
        description:
          "Permite acceso web a los contenedores de produccion y staging",
      },
    );

    securityGroup.addIngressRule(
      ec2.Peer.anyIpv4(),
      ec2.Port.tcp(3000),
      "Aplicacion de produccion",
    );
    securityGroup.addIngressRule(
      ec2.Peer.anyIpv4(),
      ec2.Port.tcp(3001),
      "Aplicacion de staging",
    );

    // ECR (repositorio existente; este stack no lo crea)
    const repository = ecr.Repository.fromRepositoryName(
      this,
      "ApplicationRepository",
      repositoryName,
    );

    // IAM Role
    const instanceRole = new iam.Role(this, "Ec2InstanceRole", {
      assumedBy: new iam.ServicePrincipal("ec2.amazonaws.com"),
      description:
        "Permite a la instancia descargar imagenes de ECR y usar Session Manager",
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName(
          "AmazonSSMManagedInstanceCore",
        ),
      ],
    });

    repository.grantPull(instanceRole);

    // EC2
    const instance = new ec2.Instance(this, "ApplicationServer", {
      vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PUBLIC },
      associatePublicIpAddress: true,
      instanceType: ec2.InstanceType.of(
        ec2.InstanceClass.T3,
        ec2.InstanceSize.MICRO,
      ),
      machineImage: ec2.MachineImage.fromSsmParameter(
        UBUNTU_24_04_AMI_PARAMETER,
        { os: ec2.OperatingSystemType.LINUX },
      ),
      securityGroup,
      role: instanceRole,
      requireImdsv2: true,
    });

    cdk.Tags.of(instance).add("Name", "proyecto-2-application-server");

    // User Data
    instance.addUserData(
      "set -euxo pipefail",
      "export DEBIAN_FRONTEND=noninteractive",
      "apt-get update -y",
      "apt-get install -y docker.io curl unzip",
      "systemctl enable --now docker",
      "usermod -aG docker ubuntu",
      "if ! command -v aws >/dev/null 2>&1; then",
      '  aws_install_dir="$(mktemp -d)"',
      '  curl --fail --silent --show-error --location "https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip" --output "$aws_install_dir/awscliv2.zip"',
      '  unzip -q "$aws_install_dir/awscliv2.zip" -d "$aws_install_dir"',
      '  "$aws_install_dir/aws/install"',
      '  rm -rf "$aws_install_dir"',
      "fi",
      "if ! snap list amazon-ssm-agent >/dev/null 2>&1; then",
      "  snap install amazon-ssm-agent --classic",
      "fi",
      "systemctl enable --now snap.amazon-ssm-agent.amazon-ssm-agent.service",
    );

    // Outputs
    new cdk.CfnOutput(this, "Ec2InstanceId", {
      value: instance.instanceId,
      description: "ID de la instancia EC2",
    });

    new cdk.CfnOutput(this, "Ec2PublicIp", {
      value: instance.instancePublicIp,
      description: "Direccion IPv4 publica de la instancia EC2",
    });

    new cdk.CfnOutput(this, "EcrRepositoryUri", {
      value: repository.repositoryUri,
      description: "URI del repositorio ECR existente",
    });
  }
}
