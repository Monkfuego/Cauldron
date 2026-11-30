import React from "react";
import { Smartphone } from "lucide-react";
import { StackTemplateGrid } from "@/features/stacks/StackTemplateGrid";

export const MobileDesktopPage: React.FC = () => (
  <StackTemplateGrid
    title="Mobile & Desktop Apps"
    subtitle="React Native (Expo), Flutter cross-platform apps, and Tauri 2 desktop starters with CLI readiness"
    icon={<Smartphone className="w-4 h-4 text-[var(--primary)]" />}
    group="mobile_desktop"
    cliChecks={[
      { label: "Flutter CLI", key: "flutter" },
      { label: "Android ADB", key: "adb" },
    ]}
  />
);
