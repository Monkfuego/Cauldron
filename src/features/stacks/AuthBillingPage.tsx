import React from "react";
import { Shield } from "lucide-react";
import { StackTemplateGrid } from "@/features/stacks/StackTemplateGrid";

export const AuthBillingPage: React.FC = () => (
  <StackTemplateGrid
    title="Auth, Payments & Transactional Email"
    subtitle="Production NextAuth / Clerk auth, Razorpay (INR), Stripe webhooks, and Resend email templates"
    icon={<Shield className="w-4 h-4 text-[var(--primary)]" />}
    group="auth_billing"
  />
);
