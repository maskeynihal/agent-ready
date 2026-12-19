// Starts one DynamoDB Local for the whole test run and hands its endpoint to tests.
// In CI (or if you already run `docker compose up dynamodb`), set DYNAMODB_ENDPOINT
// and no container is started.
import { GenericContainer, type StartedTestContainer } from "testcontainers";
import type { TestProject } from "vitest/node";

import "./helpers.js"; // brings in the ProvidedContext type for "dynamoEndpoint"

let container: StartedTestContainer | undefined;

export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  let endpoint = process.env["DYNAMODB_ENDPOINT"];
  if (!endpoint) {
    container = await new GenericContainer("amazon/dynamodb-local:latest")
      .withCommand(["-jar", "DynamoDBLocal.jar", "-inMemory", "-sharedDb"])
      .withExposedPorts(8000)
      .start();
    endpoint = `http://${container.getHost()}:${String(container.getMappedPort(8000))}`;
  }
  project.provide("dynamoEndpoint", endpoint);
  return async () => {
    await container?.stop();
  };
}
