import type { RegistryItemMeta } from "@/registry/types";

export const meta = {
  name: "form",
  title: "Form",
  description:
    "A small, dependency-free form layer: validators, Standard Schema support (Zod, Valibot, ArkType), async validation, validation modes, useForm with field-level subscriptions, and Form / FormField / error summary components. Use React Hook Form or TanStack Form for field arrays or very large forms.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Form",
      description:
        "Form (real <form>, noValidate, double-submit guard, focus first invalid), FormField (connects a Field + input to form state), FormErrorSummary, FormMessage, FormSubmit, FormSubmitButton, useFormStatus, useFormValue.",
      file: "form.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: ["utils", "compose", "use-field", "form/use-form", "form/validators"],
      slots: [
        { name: "form", dataSlot: "form", description: "The <form>" },
        { name: "summary", dataSlot: "form-error-summary", description: "Error summary" },
        {
          name: "summaryLink",
          dataSlot: "form-error-summary-link",
          description: "Link to a field",
        },
        { name: "message", dataSlot: "form-message", description: "Form-level error" },
        { name: "submit", dataSlot: "form-submit", description: "FormSubmitButton" },
      ],
    },
    {
      name: "use-form",
      title: "useForm",
      description:
        "Form store: values, errors, touched, dirty, validating, submit state, server error mapping, reset; validation modes (default onBlurThenChange); debounced, abortable async validation with stale-result protection and timeouts; per-field subscriptions.",
      file: "use-form.ts",
      dependencies: ["react"],
      registryDependencies: ["form/validators"],
    },
    {
      name: "validators",
      title: "Validators",
      description:
        "required, minLength, maxLength, pattern, email, min, max, matchesField; sync / async validator types; a locally typed Standard Schema interface with helpers. No dependencies.",
      file: "validators.ts",
      dependencies: [],
      registryDependencies: [],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
