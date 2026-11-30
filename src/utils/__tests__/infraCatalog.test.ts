import { describe, expect, it } from "vitest";
import {
  DOCKER_TEMPLATES,
  K8S_TEMPLATES,
  MESSAGE_QUEUES_CATALOG,
} from "@/services/infra/infraCatalog";
import {
  CLOUD_PROVIDER_COMPARISON,
  CLOUD_PROVIDER_SPECS,
} from "@/services/integrations/cloudProviders";
import { NODE_PALETTE } from "@/services/architecture/workflowBoardEngine";

describe("Infra Catalog (Docker, Kubernetes, Message Queues) & Expanded Palette", () => {
  it("provides Docker, K8s, and Message Queue templates", () => {
    expect(DOCKER_TEMPLATES.length).toBeGreaterThanOrEqual(2);
    expect(K8S_TEMPLATES.length).toBeGreaterThanOrEqual(1);
    expect(MESSAGE_QUEUES_CATALOG.length).toBeGreaterThanOrEqual(4);
  });

  it("includes Docker, Kubernetes, and Message Queues in the Workflow Board palette", () => {
    const techs = NODE_PALETTE.map((n) => n.tech);
    expect(techs.some((t) => t.includes("Docker"))).toBe(true);
    expect(techs.some((t) => t.includes("Kubernetes"))).toBe(true);
    expect(techs.some((t) => t.includes("Kafka"))).toBe(true);
    expect(techs.some((t) => t.includes("RabbitMQ"))).toBe(true);
    expect(techs.some((t) => t.includes("AWS Lambda"))).toBe(true);
  });

  it("includes AWS, GCP, and Oracle OCI in cloud specs and comparison matrix", () => {
    const ids = CLOUD_PROVIDER_SPECS.map((c) => c.id);
    expect(ids).toContain("aws");
    expect(ids).toContain("gcp");
    expect(ids).toContain("oracle");
    expect(CLOUD_PROVIDER_COMPARISON.length).toBeGreaterThanOrEqual(6);
  });
});
