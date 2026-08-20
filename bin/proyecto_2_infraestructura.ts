#!/usr/bin/env node
import * as cdk from "aws-cdk-lib";
import { Proyecto2InfraestructuraStack } from "../lib/proyecto_2_infraestructura-stack";

const app = new cdk.App();

new Proyecto2InfraestructuraStack(app, "Proyecto2InfraestructuraStack", {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION,
  },
});
