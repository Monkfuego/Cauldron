import React from "react";
import { GitBranch } from "lucide-react";
import { StackTemplateGrid } from "@/features/stacks/StackTemplateGrid";

export const CicdIacPage: React.FC = () => (
  <StackTemplateGrid
    title="CI/CD & Terraform Infrastructure as Code"
    subtitle="GitHub Actions CI/CD workflows and multi-cloud Terraform IaC modules (AWS, GCP, OCI)"
    icon={<GitBranch className="w-4 h-4 text-[var(--primary)]" />}
    group="cicd_iac"
    cliChecks={[{ label: "Terraform CLI", key: "terraform" }]}
  />
);
