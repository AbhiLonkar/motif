# Form library integrations (docs snippets)

Motif controls work with any form library without adapters. These are **optional
examples**. Neither React Hook Form nor TanStack Form is a dependency of the registry.
Full working versions (tested) live in the playground:
`src/playground/sections/forms/examples/` (`CheckoutRhfExample.tsx`, `TanstackFormExample.tsx`).

## React Hook Form + Zod

Use `register` where the control renders a native element (Input, Textarea, PasswordInput,
MaskedInput, NativeSelect, Checkbox, each RadioGroup item, Switch for user toggles).
Use `Controller` for custom widgets (Select, ToggleGroup, Slider, CheckboxGroup, FileUpload,
and Switch if you call `setValue` / `reset`).

```tsx
const schema = z.object({
  email: z.string().email("Enter a valid email address."),
  country: z.string().min(1, "Choose a country."),
  region: z.string().min(1, "Choose a region."),
  shipping: z.enum(["standard", "express"]),
  price: z.tuple([z.number(), z.number()]),
});

const {
  register,
  control,
  handleSubmit,
  formState: { errors },
} = useForm({
  resolver: zodResolver(schema),
  defaultValues: { email: "", country: "", region: "", shipping: "standard", price: [0, 300] },
});

<form noValidate onSubmit={handleSubmit(onSubmit)}>
  {/* register: native input */}
  <Field error={errors.email?.message}>
    <FieldLabel>Email</FieldLabel>
    <Input type="email" {...register("email")} />
    <FieldError />
  </Field>

  {/* register: native <select> */}
  <Field error={errors.country?.message}>
    <FieldLabel>Country</FieldLabel>
    <NativeSelect {...register("country")} placeholder="Choose…" required>
      <option value="US">United States</option>
    </NativeSelect>
    <FieldError />
  </Field>

  {/* Controller: custom combobox */}
  <Controller
    control={control}
    name="region"
    render={({ field, fieldState }) => (
      <Field error={fieldState.error?.message}>
        <FieldLabel>Region</FieldLabel>
        <Select
          name={field.name}
          value={field.value || null}
          onValueChange={(value) => field.onChange(value ?? "")}
          items={regions}
          triggerProps={{ ref: field.ref, onBlur: field.onBlur }}
        />
        <FieldError />
      </Field>
    )}
  />

  {/* register on each native radio */}
  <RadioGroup>
    <RadioGroupItem value="standard" label="Standard" {...register("shipping")} />
    <RadioGroupItem value="express" label="Express" {...register("shipping")} />
  </RadioGroup>

  {/* Controller: slider value is number[] */}
  <Controller
    control={control}
    name="price"
    render={({ field }) => (
      <Slider value={field.value} onValueChange={field.onChange} min={0} max={300} />
    )}
  />
</form>;
```

Put errors on `<Field error>` so the label, `aria-invalid`, `aria-errormessage` and
`aria-describedby` stay wired. Map server errors with `setError(name, { message })`.

## TanStack Form

Every control binds through its controlled props:

```tsx
const form = useForm({ defaultValues: { name: "", plan: "Team", seats: 5, newsletter: false } });

<form.Field name="name" validators={{ onBlur: ({ value }) => (value ? undefined : "Required") }}>
  {(field) => (
    <Field error={field.state.meta.errors[0]}>
      <FieldLabel>Name</FieldLabel>
      <Input
        name={field.name}
        value={field.state.value}
        onBlur={field.handleBlur}
        onChange={(event) => field.handleChange(event.target.value)}
      />
      <FieldError />
    </Field>
  )}
</form.Field>

<form.Field name="seats">
  {(field) => (
    <Slider
      value={field.state.value}
      onValueChange={(value) => field.handleChange(typeof value === "number" ? value : (value[0] ?? 1))}
    />
  )}
</form.Field>

<form.Field name="newsletter">
  {(field) => (
    <Switch label="Newsletter" checked={field.state.value} onCheckedChange={field.handleChange} />
  )}
</form.Field>
```
