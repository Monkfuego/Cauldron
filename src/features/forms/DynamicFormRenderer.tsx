import React, { useMemo, useState } from "react";
import type { DynamicFormField, DynamicFormSchema } from "@/types";
import { Button, Input, Select, Textarea } from "@/components/ui/Primitives";

interface DynamicFormRendererProps {
  schema: DynamicFormSchema;
  initialValues?: Record<string, unknown>;
  onSubmit: (data: {
    submittedBy: string;
    responses: Record<string, unknown>;
    unansweredKeys: string[];
  }) => Promise<void> | void;
  submitLabel?: string;
}

export function isFieldVisible(
  field: DynamicFormField,
  values: Record<string, unknown>
): boolean {
  if (!field.condition) return true;
  const { field_key, operator, value } = field.condition;
  const current = values[field_key];
  const str = Array.isArray(current) ? current.join(",") : String(current ?? "");
  if (operator === "not_equals") return str !== value;
  if (operator === "contains") return str.includes(value);
  return Array.isArray(current) ? current.includes(value) : str === value;
}

export function validateDynamicForm(
  schema: DynamicFormSchema,
  values: Record<string, unknown>
): { errors: Record<string, string>; unansweredKeys: string[] } {
  const errors: Record<string, string> = {};
  const unansweredKeys: string[] = [];

  for (const field of schema.fields) {
    if (!isFieldVisible(field, values)) continue;
    const val = values[field.key];
    const isEmpty =
      val === undefined ||
      val === null ||
      val === "" ||
      (Array.isArray(val) && val.length === 0) ||
      (field.type === "checkbox" && val === false);

    if (isEmpty) {
      unansweredKeys.push(field.key);
      if (field.required) {
        errors[field.key] = `${field.label} is required`;
      }
      continue;
    }

    if (field.type === "email" && typeof val === "string") {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim())) {
        errors[field.key] = "Please enter a valid email address";
      }
    }
    if (field.type === "url" && typeof val === "string") {
      try {
        new URL(val.trim());
      } catch {
        errors[field.key] = "Please enter a valid URL (including https://)";
      }
    }
  }

  return { errors, unansweredKeys };
}

export const DynamicFormRenderer: React.FC<DynamicFormRendererProps> = ({
  schema,
  initialValues = {},
  onSubmit,
  submitLabel = "Submit Client Response",
}) => {
  const [submittedBy, setSubmittedBy] = useState("Client");
  const [values, setValues] = useState<Record<string, unknown>>(initialValues);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const visibleFields = useMemo(
    () => schema.fields.filter((f) => isFieldVisible(f, values)),
    [schema.fields, values]
  );

  const setValue = (key: string, val: unknown) => {
    setValues((prev) => ({ ...prev, [key]: val }));
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const { errors: validationErrors, unansweredKeys } = validateDynamicForm(schema, values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({
        submittedBy: submittedBy.trim() || "Client",
        responses: values,
        unansweredKeys,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="pb-3 border-b border-[var(--border)]">
        <h3 className="text-sm font-semibold text-[var(--text)]">{schema.title}</h3>
        {schema.description && (
          <p className="text-xs text-[var(--text-muted)] mt-0.5">{schema.description}</p>
        )}
      </div>

      <div>
        <label className="block text-xs font-medium mb-1">Respondent Name</label>
        <Input
          value={submittedBy}
          onChange={(e) => setSubmittedBy(e.target.value)}
          placeholder="Client name or email"
        />
      </div>

      {visibleFields.map((field) => {
        const val = values[field.key];
        const err = errors[field.key];

        return (
          <div key={field.key} className="space-y-1">
            <label className="block text-xs font-medium text-[var(--text)]">
              {field.label}
              {field.required && <span className="text-red-500 ml-1">*</span>}
            </label>
            {field.help_text && (
              <p className="text-[11px] text-[var(--text-muted)]">{field.help_text}</p>
            )}

            {field.type === "textarea" && (
              <Textarea
                rows={3}
                value={String(val ?? "")}
                placeholder={field.placeholder}
                onChange={(e) => setValue(field.key, e.target.value)}
              />
            )}

            {(field.type === "text" ||
              field.type === "email" ||
              field.type === "url" ||
              field.type === "number" ||
              field.type === "date") && (
              <Input
                type={field.type}
                value={String(val ?? "")}
                placeholder={field.placeholder}
                onChange={(e) =>
                  setValue(
                    field.key,
                    field.type === "number" ? (e.target.value === "" ? "" : Number(e.target.value)) : e.target.value
                  )
                }
              />
            )}

            {field.type === "select" && (
              <Select value={String(val ?? "")} onChange={(e) => setValue(field.key, e.target.value)}>
                <option value="">Select an option...</option>
                {(field.options ?? []).map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </Select>
            )}

            {field.type === "radio" && (
              <div className="space-y-1.5 pt-1">
                {(field.options ?? []).map((opt) => (
                  <label key={opt} className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="radio"
                      name={field.key}
                      checked={val === opt}
                      onChange={() => setValue(field.key, opt)}
                    />
                    <span>{opt}</span>
                  </label>
                ))}
              </div>
            )}

            {field.type === "multiselect" && (
              <div className="flex flex-wrap gap-2 pt-1">
                {(field.options ?? []).map((opt) => {
                  const arr = Array.isArray(val) ? (val as string[]) : [];
                  const checked = arr.includes(opt);
                  return (
                    <label
                      key={opt}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded border border-[var(--border)] bg-[var(--bg)] text-xs cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setValue(
                            field.key,
                            checked ? arr.filter((x) => x !== opt) : [...arr, opt]
                          )
                        }
                      />
                      <span>{opt}</span>
                    </label>
                  );
                })}
              </div>
            )}

            {field.type === "checkbox" && (
              <label className="flex items-center gap-2 text-xs cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={Boolean(val)}
                  onChange={(e) => setValue(field.key, e.target.checked)}
                />
                <span>{field.placeholder || "Yes / Confirmed"}</span>
              </label>
            )}

            {field.type === "file" && (
              <Input
                type="file"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  setValue(field.key, file ? file.name : "");
                }}
              />
            )}

            {err && <p className="text-[11px] text-red-500">{err}</p>}
          </div>
        );
      })}

      <div className="pt-2 flex justify-end">
        <Button type="submit" disabled={submitting}>
          {submitting ? "Saving..." : submitLabel}
        </Button>
      </div>
    </form>
  );
};
