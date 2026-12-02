import { useRef, useState } from "react";
import { useForm as useRhfForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AtSign, Globe, X } from "lucide-react";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  Fieldset,
  fieldMeta,
} from "@/registry/ui/field";
import {
  Input,
  InputAction,
  InputAddon,
  InputGroup,
  OTPInput,
  PasswordInput,
  inputMeta,
  type InputSize,
} from "@/registry/ui/input";
import {
  Form,
  FormErrorSummary,
  FormField,
  FormMessage,
  FormSubmit,
  email,
  formMeta,
  matchesField,
  minLength,
  required,
  useForm,
  useFormValue,
  type AsyncValidator,
  type ValidationMode,
} from "@/registry/ui/form";
import { Button } from "@/registry/ui/button";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { RenderProbe } from "@/playground/components/RenderProbe";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { Switch } from "@/playground/components/Switch";
import { usePlaygroundSettings } from "@/playground/lib/settings";
import { BASE_LATENCY_MS, SLOW_NETWORK_MS } from "@/playground/lib/mock";
import { PasswordDemo, SearchDemo, TextareaDemo, VariantsDemo } from "./forms/TextInputsDemos";
import { MaskedDemo, NumberDemo, OTPDemo, TagsDemo } from "./forms/SpecialInputsDemos";
import {
  AnimatedRadioDemo,
  CheckboxCardDemo,
  CheckboxDemo,
  CheckboxGroupDemo,
  DrawCheckboxDemo,
  MediaRadioDemo,
  RadioCardDemo,
  RadioGroupDemo,
  SegmentedRadioDemo,
} from "./forms/ChoiceDemos";
import {
  AsyncSwitchDemo,
  SwitchDemo,
  SwitchVariantsDemo,
  ToggleGroupDemo,
  ToggleGroupVariantsDemo,
} from "./forms/SwitchToggleDemos";
import {
  AsyncSelectDemo,
  NativeSelectDemo,
  SelectDemo,
  SelectPlacementDemo,
  SelectVariantsDemo,
  VirtualSelectDemo,
} from "./forms/SelectDemos";
import {
  PriceRangeSliderDemo,
  SliderDemo,
  SpringSliderDemo,
  SteppedSliderDemo,
  VolumeSliderDemo,
} from "./forms/SliderDemos";
import { FileUploadDemo, FileUploadVariantsDemo, UploaderDemo } from "./forms/FileUploadDemos";
import { formsMetas } from "./forms/forms-metas";
import { SectionHeader } from "./SectionHeader";

const sizeOptions: readonly SegmentedOption<InputSize>[] = [
  { value: "sm", label: "sm" },
  { value: "md", label: "md" },
  { value: "lg", label: "lg" },
];

/* ---------------------------------------------------------------------------------------------- */

function FieldLayoutsDemo() {
  const meta = fieldMeta.variants[0];
  const [horizontal, setHorizontal] = useState(false);
  const [optional, setOptional] = useState(false);
  return (
    <PreviewFrame
      title={meta?.title ?? "Field"}
      description={meta?.description}
      meta={meta?.file}
      previewClassName="block"
      controls={
        <>
          <Switch label="horizontal" checked={horizontal} onChange={setHorizontal} />
          <Switch label="“(optional)” mode" checked={optional} onChange={setOptional} />
        </>
      }
    >
      <FieldGroup className="max-w-2xl">
        <Field
          required
          orientation={horizontal ? "horizontal" : "vertical"}
          requiredIndicator={optional ? "optional" : "asterisk"}
        >
          <FieldLabel>Full name</FieldLabel>
          <Input autoComplete="name" />
          <FieldDescription>As it appears on your ID.</FieldDescription>
        </Field>
        <Field
          orientation={horizontal ? "horizontal" : "vertical"}
          requiredIndicator={optional ? "optional" : "asterisk"}
        >
          <FieldLabel>Company</FieldLabel>
          <Input autoComplete="organization" />
        </Field>
        <Field
          error="Enter a valid email address."
          orientation={horizontal ? "horizontal" : "vertical"}
          requiredIndicator={optional ? "optional" : "asterisk"}
          required
        >
          <FieldLabel>Email</FieldLabel>
          <Input type="email" defaultValue="ada@" />
          <FieldError />
        </Field>
        <Fieldset>
          <FieldLegend>Address</FieldLegend>
          <Field orientation={horizontal ? "horizontal" : "vertical"}>
            <FieldLabel>Street</FieldLabel>
            <Input autoComplete="street-address" />
          </Field>
          <Field orientation={horizontal ? "horizontal" : "vertical"}>
            <FieldLabel>City</FieldLabel>
            <Input autoComplete="address-level2" />
          </Field>
        </Fieldset>
      </FieldGroup>
    </PreviewFrame>
  );
}

type State = "default" | "disabled" | "readOnly" | "invalid" | "valid" | "validating" | "required";
const STATES: readonly State[] = [
  "default",
  "disabled",
  "readOnly",
  "invalid",
  "valid",
  "validating",
  "required",
];

function InputStatesDemo() {
  const meta = inputMeta.variants.find((v) => v.name === "default");
  const [size, setSize] = useState<InputSize>("md");
  return (
    <PreviewFrame
      title={meta?.title ?? "Input"}
      description={`${meta?.description ?? ""} Autofill check: let the browser autofill the email in dark mode; the field keeps our colours.`}
      meta={meta?.file}
      previewClassName="block space-y-6"
      controls={<Segmented label="size" value={size} options={sizeOptions} onChange={setSize} />}
      customizeLabel="className rounded-full + [--input-font-size:1rem]"
      customize={
        <Input
          aria-label="Custom"
          className="rounded-full [--input-font-size:1rem]"
          placeholder="Rounded"
        />
      }
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {STATES.map((state) => (
          <Field
            key={state}
            disabled={state === "disabled"}
            readOnly={state === "readOnly"}
            required={state === "required"}
            validating={state === "validating"}
            valid={state === "valid"}
            error={state === "invalid" ? "This value isn't valid." : undefined}
          >
            <FieldLabel>{state}</FieldLabel>
            <Input
              size={size}
              defaultValue={state === "default" || state === "required" ? "" : "ada@example.com"}
              placeholder="you@example.com"
              type="email"
            />
            <FieldError />
          </Field>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field>
          <FieldLabel>Website</FieldLabel>
          <InputGroup size={size}>
            <InputAddon>
              <Globe aria-hidden />
              https://
            </InputAddon>
            <Input type="url" placeholder="example.com" />
          </InputGroup>
          <FieldDescription>Click the addon: focus goes to the input.</FieldDescription>
        </Field>
        <ClearableDemo size={size} />
      </div>
    </PreviewFrame>
  );
}

function ClearableDemo({ size }: { size: InputSize }) {
  const [value, setValue] = useState("motif");
  const ref = useRef<HTMLInputElement>(null);
  return (
    <Field>
      <FieldLabel>Username</FieldLabel>
      <InputGroup size={size}>
        <InputAddon>
          <AtSign aria-hidden />
        </InputAddon>
        <Input
          ref={ref}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoComplete="username"
        />
        {value && (
          <InputAction
            aria-label="Clear username"
            onClick={() => {
              setValue("");
              ref.current?.focus();
            }}
          >
            <X aria-hidden />
          </InputAction>
        )}
      </InputGroup>
    </Field>
  );
}

/* ---------------------------------------------------------------------------------------------- */

const TAKEN = ["ada@example.com", "grace@example.com", "taken@example.com"];

/** Mock "is this email taken?" request honouring the Slow network / Fail toggles. */
function useEmailTaken(): AsyncValidator {
  const { slowNetwork, failNetwork } = usePlaygroundSettings();
  return (value, { signal }) =>
    new Promise((resolve, reject) => {
      const timer = window.setTimeout(
        () => {
          if (failNetwork) reject(new TypeError("Failed to fetch (simulated)"));
          else
            resolve(
              TAKEN.includes(String(value).toLowerCase())
                ? "That email is already registered."
                : undefined,
            );
        },
        BASE_LATENCY_MS + (slowNetwork ? SLOW_NETWORK_MS : 0),
      );
      signal.addEventListener("abort", () => {
        window.clearTimeout(timer);
        reject(new DOMException("Aborted", "AbortError"));
      });
    });
}

const modeOptions: readonly SegmentedOption<ValidationMode>[] = [
  { value: "onBlurThenChange", label: "blur→change" },
  { value: "onBlur", label: "onBlur" },
  { value: "onChange", label: "onChange" },
  { value: "onSubmit", label: "onSubmit" },
];

type Signup = { name: string; email: string; password: string; confirm: string };

function ValidationLab() {
  const [mode, setMode] = useState<ValidationMode>("onBlurThenChange");
  const [summary, setSummary] = useState(true);
  const [serverError, setServerError] = useState(false);
  const [step, setStep] = useState<"details" | "otp" | "done">("details");
  return (
    <PreviewFrame
      title="Validation lab"
      description={`${formMeta.description} Signup with an async "email taken" check (try ada@example.com; Slow network / Fail toggles apply), password + confirm, then an OTP step (code 123456). Each field has a render counter: typing in one must not move the others.`}
      previewClassName="block"
      controls={
        <>
          <Segmented label="mode" value={mode} options={modeOptions} onChange={setMode} />
          <Switch label="Error summary" checked={summary} onChange={setSummary} />
          <Switch label="Simulate server error" checked={serverError} onChange={setServerError} />
        </>
      }
    >
      {step === "details" && (
        <SignupForm
          key={mode}
          mode={mode}
          summary={summary}
          serverError={serverError}
          onDone={() => setStep("otp")}
        />
      )}
      {step === "otp" && (
        <OtpStep onDone={() => setStep("done")} onBack={() => setStep("details")} />
      )}
      {step === "done" && (
        <div className="space-y-3" role="status">
          <p className="text-lg font-semibold">Account created.</p>
          <Button variant="outline" onClick={() => setStep("details")}>
            Start again
          </Button>
        </div>
      )}
    </PreviewFrame>
  );
}

function SignupForm({
  mode,
  summary,
  serverError,
  onDone,
}: {
  mode: ValidationMode;
  summary: boolean;
  serverError: boolean;
  onDone: () => void;
}) {
  const isTaken = useEmailTaken();
  const form = useForm<Signup>({
    defaultValues: { name: "", email: "", password: "", confirm: "" },
    mode,
    warnOnUnsavedChanges: true,
    onSubmit: async () => {
      await new Promise((r) => setTimeout(r, BASE_LATENCY_MS * 2));
      if (serverError) {
        return {
          fieldErrors: { email: "Our server says this email is blocked." },
          formError: "Signup failed. Fix the highlighted fields.",
        };
      }
      onDone();
    },
  });
  return (
    <Form form={form} className="max-w-md">
      {summary && <FormErrorSummary />}
      <FormMessage />
      <RenderProbe label="name">
        <FormField name="name" validate={[required("Enter your name."), minLength(2)]}>
          <Field required>
            <FieldLabel>Name</FieldLabel>
            <Input autoComplete="name" />
            <FieldError />
          </Field>
        </FormField>
      </RenderProbe>
      <RenderProbe label="email">
        <FormField
          name="email"
          validate={[required("Enter your email."), email()]}
          validateAsync={isTaken}
          showValid
        >
          <Field required>
            <FieldLabel>Email</FieldLabel>
            <Input type="email" />
            <FieldDescription>
              We&rsquo;ll check it isn&rsquo;t already registered.
            </FieldDescription>
            <FieldError />
          </Field>
        </FormField>
      </RenderProbe>
      <RenderProbe label="password">
        <FormField name="password" validate={[required("Choose a password."), minLength(8)]}>
          <Field required>
            <FieldLabel>Password</FieldLabel>
            <PasswordInput autoComplete="new-password" strength />
            <FieldError />
          </Field>
        </FormField>
      </RenderProbe>
      <RenderProbe label="confirm">
        <FormField
          name="confirm"
          validate={[
            required("Repeat the password."),
            matchesField("password", "Passwords don't match."),
          ]}
          deps={["password"]}
        >
          <Field required>
            <FieldLabel>Confirm password</FieldLabel>
            <PasswordInput autoComplete="new-password" />
            <FieldError />
          </Field>
        </FormField>
      </RenderProbe>
      <div className="flex items-center gap-3">
        <FormSubmit>
          {({ isSubmitting }) => (
            <Button type="submit" loading={isSubmitting} loadingText="Creating account">
              Create account
            </Button>
          )}
        </FormSubmit>
        <DirtyBadge />
      </div>
    </Form>
  );
}

function DirtyBadge() {
  const name = useFormValue<string>("name");
  return (
    <span className="text-xs text-muted-foreground">
      {name ? `Hi, ${name}` : "Unsaved changes warn before leaving"}
    </span>
  );
}

function OtpStep({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [attempts, setAttempts] = useState(0);
  return (
    <div className="max-w-md space-y-4">
      <Field error={error ?? undefined}>
        <FieldLabel>Verification code</FieldLabel>
        <FieldDescription>We sent a 6-digit code (it&rsquo;s 123456).</FieldDescription>
        <OTPInput
          shakeKey={attempts}
          onComplete={(code) => {
            if (code === "123456") onDone();
            else {
              setError("That code isn't right. Try again.");
              setAttempts((n) => n + 1);
            }
          }}
          onValueChange={() => setError(null)}
        />
        <FieldError />
      </Field>
      <Button variant="ghost" size="sm" onClick={onBack}>
        Back
      </Button>
    </div>
  );
}

/* ---------------------------------------------------------------------------------------------- */

function PlainFormDataDemo() {
  const [result, setResult] = useState("");
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        setResult(JSON.stringify(Object.fromEntries(new FormData(e.currentTarget))));
      }}
    >
      <Field required>
        <FieldLabel>Email</FieldLabel>
        <Input name="email" type="email" />
      </Field>
      <Field>
        <FieldLabel>Password</FieldLabel>
        <PasswordInput name="password" />
      </Field>
      <Button type="submit" size="sm">
        Submit (native)
      </Button>
      <output className="font-mono text-xs break-all text-muted-foreground">
        {result || "FormData appears here"}
      </output>
    </form>
  );
}

function MotifFormDemo() {
  const [result, setResult] = useState("");
  const form = useForm({
    defaultValues: { email: "", password: "" },
    onSubmit: (values) => setResult(JSON.stringify(values)),
  });
  return (
    <Form form={form} className="gap-3">
      <FormField name="email" validate={[required(), email()]}>
        <Field required>
          <FieldLabel>Email</FieldLabel>
          <Input type="email" />
          <FieldError />
        </Field>
      </FormField>
      <FormField name="password" validate={minLength(8)}>
        <Field>
          <FieldLabel>Password</FieldLabel>
          <PasswordInput />
          <FieldError />
        </Field>
      </FormField>
      <Button type="submit" size="sm">
        Submit (useForm)
      </Button>
      <output className="font-mono text-xs break-all text-muted-foreground">
        {result || "Values appear here"}
      </output>
    </Form>
  );
}

const rhfSchema = z.object({
  email: z.string().email("Enter a valid email address."),
  password: z.string().min(8, "Use at least 8 characters."),
});

function RhfDemo() {
  const [result, setResult] = useState("");
  const { register, handleSubmit, formState } = useRhfForm<z.infer<typeof rhfSchema>>({
    resolver: zodResolver(rhfSchema),
    defaultValues: { email: "", password: "" },
  });
  return (
    <form
      className="grid gap-3"
      noValidate
      onSubmit={handleSubmit((v) => setResult(JSON.stringify(v)))}
    >
      <Field error={formState.errors.email?.message} required>
        <FieldLabel>Email</FieldLabel>
        <Input type="email" {...register("email")} />
        <FieldError />
      </Field>
      <Field error={formState.errors.password?.message}>
        <FieldLabel>Password</FieldLabel>
        <PasswordInput {...register("password")} />
        <FieldError />
      </Field>
      <Button type="submit" size="sm">
        Submit (RHF + Zod)
      </Button>
      <output className="font-mono text-xs break-all text-muted-foreground">
        {result || "Values appear here"}
      </output>
    </form>
  );
}

function IntegrationDemos() {
  return (
    <PreviewFrame
      title="Library-agnostic inputs"
      description="The same small form three ways: plain FormData (no state), Motif's useForm, and React Hook Form register() + Zod resolver. Same components, no adapters."
      previewClassName="grid gap-8 md:grid-cols-3"
    >
      <section aria-labelledby="int-plain" className="space-y-2">
        <h3 id="int-plain" className="text-sm font-semibold">
          1. Plain FormData
        </h3>
        <PlainFormDataDemo />
      </section>
      <section aria-labelledby="int-motif" className="space-y-2">
        <h3 id="int-motif" className="text-sm font-semibold">
          2. Motif useForm
        </h3>
        <MotifFormDemo />
      </section>
      <section aria-labelledby="int-rhf" className="space-y-2">
        <h3 id="int-rhf" className="text-sm font-semibold">
          3. React Hook Form + Zod
        </h3>
        <RhfDemo />
      </section>
    </PreviewFrame>
  );
}

/* ---------------------------------------------------------------------------------------------- */

export function FormsSection() {
  return (
    <section id="forms" aria-labelledby="forms-title" className="scroll-mt-32 space-y-6">
      <SectionHeader
        id="forms-title"
        title="Forms"
        description="Field primitives, text inputs, choice controls (checkbox, radio, switch, toggle group), selects, sliders and a small validation engine. Every input is a real <input>: uncontrolled with FormData, controlled, or with React Hook Form."
        count={formsMetas.reduce((n, m) => n + m.variants.length, 0)}
      />
      <aside className="rounded-xl border border-dashed border-border bg-muted/40 p-4 text-sm text-muted-foreground">
        <p className="font-semibold text-foreground">Manual checks</p>
        <ul className="mt-1 list-inside list-disc space-y-1">
          <li>
            IME: switch your OS keyboard to Japanese (Romaji→Kana) or Chinese Pinyin, then type into
            Search, Number, OTP, Tags and Masked inputs. Nothing should be filtered, formatted or
            submitted until you confirm the composition (Enter / Space).
          </li>
          <li>Autofill in dark mode: fields keep the theme colours (no yellow / blue boxes).</li>
          <li>iOS: focusing any input must not zoom (16px text below md).</li>
        </ul>
      </aside>
      <FieldLayoutsDemo />
      <InputStatesDemo />
      <TextareaDemo />
      <PasswordDemo />
      <SearchDemo />
      <NumberDemo />
      <OTPDemo />
      <TagsDemo />
      <MaskedDemo />
      <VariantsDemo />
      <CheckboxDemo />
      <DrawCheckboxDemo />
      <CheckboxGroupDemo />
      <CheckboxCardDemo />
      <RadioGroupDemo />
      <RadioCardDemo />
      <SegmentedRadioDemo />
      <MediaRadioDemo />
      <AnimatedRadioDemo />
      <SwitchDemo />
      <AsyncSwitchDemo />
      <SwitchVariantsDemo />
      <ToggleGroupDemo />
      <ToggleGroupVariantsDemo />
      <NativeSelectDemo />
      <SelectDemo />
      <SelectVariantsDemo />
      <VirtualSelectDemo />
      <AsyncSelectDemo />
      <SelectPlacementDemo />
      <SliderDemo />
      <PriceRangeSliderDemo />
      <SteppedSliderDemo />
      <VolumeSliderDemo />
      <SpringSliderDemo />
      <FileUploadDemo />
      <UploaderDemo />
      <FileUploadVariantsDemo />
      <ValidationLab />
      <IntegrationDemos />
    </section>
  );
}
