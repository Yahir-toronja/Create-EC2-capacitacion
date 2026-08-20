# Proyecto 2 - Infraestructura AWS

Proyecto de infraestructura como código para preparar una instancia EC2 que
alojará, más adelante, dos contenedores Docker de una aplicación Next.js. Este
repositorio no contiene la aplicación ni ejecuta contenedores.

## Arquitectura

El stack `Proyecto2InfraestructuraStack` crea:

- Una VPC con dos subredes públicas, Internet Gateway y sin NAT Gateway.
- Una instancia EC2 `t3.micro`, x86_64, con Ubuntu Server 24.04 LTS e IP pública.
- Un Security Group que permite únicamente entrada TCP en los puertos 3000 y
  3001. El puerto 22 no se abre.
- Un IAM Role para la instancia con permisos de sólo lectura sobre el
  repositorio ECR importado y acceso mediante AWS Systems Manager Session
  Manager.
- User Data que instala y habilita Docker, instala AWS CLI v2 y asegura que el
  agente de Systems Manager esté activo.

El repositorio ECR se importa por nombre. CloudFormation no lo crea ni lo
elimina. Tampoco se ejecuta `docker run` durante el despliegue.

## Requisitos previos

- Node.js y npm.
- AWS CLI configurado con credenciales autorizadas para desplegar CDK.
- Session Manager plugin para AWS CLI si se usará `aws ssm start-session`
  (también se puede iniciar la sesión desde la consola de AWS).
- AWS CDK bootstrap ejecutado en la cuenta y región elegidas.
- Un repositorio ECR existente en esa misma cuenta y región.
- Permisos locales de AWS para crear VPC, EC2, IAM y recursos relacionados.

CDK toma la cuenta y región de `CDK_DEFAULT_ACCOUNT` y
`CDK_DEFAULT_REGION`, que la CLI obtiene del perfil de AWS activo. Para usar un
perfil concreto, agregue `--profile nombre-del-perfil` a los comandos CDK.

## Instalación y validación

```bash
npm install
```

Instala AWS CDK, TypeScript y las demás dependencias locales del proyecto.

```bash
npm run build
```

Compila el código TypeScript estricto en el directorio ignorado `dist/`.

```bash
cdk synth
```

Genera y valida localmente la plantilla de CloudFormation en `cdk.out/`. No
crea recursos en AWS.

## Bootstrap y despliegue

El bootstrap se realiza una sola vez por combinación de cuenta y región:

```bash
cdk bootstrap
```

Despliegue indicando el nombre del repositorio ECR existente:

```bash
cdk deploy -c ecrRepository=proyecto-2-capacitacion
```

El valor configurado en `cdk.json` es `proyecto-2-capacitacion`; `-c` permite
sobrescribirlo sin modificar código. Antes de confirmar el despliegue, CDK
muestra el conjunto de cambios y los permisos IAM que creará.

## Outputs

Al terminar, CDK muestra:

- `Ec2InstanceId`: ID de la instancia EC2.
- `Ec2PublicIp`: dirección IPv4 pública de la instancia.
- `EcrRepositoryUri`: URI completa del repositorio ECR importado.

También pueden consultarse después con:

```bash
aws cloudformation describe-stacks \
  --stack-name Proyecto2InfraestructuraStack \
  --query "Stacks[0].Outputs" \
  --output table
```

## Verificación mediante Session Manager

Espere unos minutos después del despliegue para que termine el User Data y el
agente se registre. Inicie una sesión usando el valor de `Ec2InstanceId`:

```bash
aws ssm start-session --target <Ec2InstanceId>
```

Dentro de la instancia, compruebe Docker:

```bash
docker --version
sudo docker ps
```

Compruebe que la identidad procede del Instance Role, sin claves estáticas:

```bash
aws sts get-caller-identity
```

Autentique Docker contra el registro. Sustituya región, cuenta y URI con los
valores reales del despliegue:

```bash
aws ecr get-login-password --region <region> \
  | sudo docker login --username AWS --password-stdin \
    <account-id>.dkr.ecr.<region>.amazonaws.com
```

Para validar el permiso sobre una imagen existente sin ejecutar un contenedor,
consulte su manifiesto; sustituya el nombre y la etiqueta:

```bash
aws ecr batch-get-image \
  --repository-name proyecto-2-capacitacion \
  --image-ids imageTag=<etiqueta-existente>
```

No ejecute todavía contenedores de staging o producción. Esa operación
pertenece al workflow de despliegue de la aplicación.

## Costos y eliminación

La VPC no incluye NAT Gateway. La instancia EC2 y su volumen EBS sí generan
costos mientras existan. Para eliminar los recursos creados por este stack:

```bash
cdk destroy -c ecrRepository=proyecto-2-capacitacion
```

El repositorio ECR existente no se elimina porque sólo fue importado.
