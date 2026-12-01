import { ArrowRight, Download, Plus, RefreshCw, Rocket, Sparkles, Trash2 } from "lucide-react";
import {
  AsyncButton,
  BorderBeamButton,
  Button,
  GlowButton,
  MagneticButton,
  NeubrutalismButton,
  PressButton,
  RippleButton,
  ShimmerButton,
  SlideIconButton,
  buttonMeta,
  type ButtonSize,
  type ButtonVariant,
} from "@/registry/ui/button";
import type { RegistryVariant } from "@/registry/types";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { VariantDemo } from "@/playground/components/VariantDemo";
import { ButtonCustomization } from "./ButtonCustomization";
import { SectionHeader } from "./SectionHeader";

const FAKE_LATENCY_MS = 1400;

/** Simulated network call for the async demo. */
function fakeRequest(fail: boolean) {
  return new Promise<string>((resolve, reject) => {
    setTimeout(() => (fail ? reject(new Error("Network error")) : resolve("ok")), FAKE_LATENCY_MS);
  });
}

function variantMeta(name: string): RegistryVariant {
  const found = buttonMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`meta.ts has no button variant named "${name}"`);
  return found;
}

const VARIANTS: ButtonVariant[] = [
  "default",
  "secondary",
  "outline",
  "ghost",
  "destructive",
  "link",
];
const TEXT_SIZES = ["sm", "md", "lg"] as const;
const ALL_SIZES: readonly ButtonSize[] = ["sm", "md", "lg", "icon"];

function StatesGrid() {
  const columns = ["sm", "md", "lg", "icon", "disabled", "loading"] as const;
  return (
    <PreviewFrame
      title="States"
      description="Every base variant × size, plus disabled and loading. Tab through to check focus rings."
      meta="button.tsx"
      previewClassName="block p-0 sm:p-2"
    >
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-x-3 border-spacing-y-3 text-left">
          <thead>
            <tr>
              <th scope="col" className="sr-only">
                Variant
              </th>
              {columns.map((c) => (
                <th key={c} scope="col" className="text-xs font-medium text-muted-foreground">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {VARIANTS.map((variant) => (
              <tr key={variant}>
                <th
                  scope="row"
                  className="pr-2 text-xs font-medium whitespace-nowrap text-muted-foreground"
                >
                  {variant}
                </th>
                {TEXT_SIZES.map((size) => (
                  <td key={size}>
                    <Button variant={variant} size={size}>
                      Button
                    </Button>
                  </td>
                ))}
                <td>
                  <Button variant={variant} size="icon" aria-label="Add item">
                    <Plus />
                  </Button>
                </td>
                <td>
                  <Button variant={variant} disabled>
                    Disabled
                  </Button>
                </td>
                <td>
                  <Button variant={variant} loading>
                    Saving
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </PreviewFrame>
  );
}

export function ButtonsSection() {
  return (
    <section id="buttons" aria-labelledby="buttons-title" className="scroll-mt-32 space-y-6">
      <SectionHeader
        id="buttons-title"
        title={buttonMeta.title}
        description={buttonMeta.description}
        count={buttonMeta.variants.length}
      />

      <VariantDemo
        meta={variantMeta("default")}
        customizeLabel="className='h-12 rounded-full px-8' classNames={{ content: 'tracking-wide' }}"
        customize={
          <Button
            className="h-12 rounded-full px-8"
            classNames={{ content: "tracking-wide" }}
            leftIcon={<Download aria-hidden />}
          >
            Custom shape
          </Button>
        }
        variantPicker
        sizes={ALL_SIZES}
        loading
        flags={{ icons: "Icons" }}
      >
        {({ variant, size, disabled, loading, flags }) =>
          size === "icon" ? (
            <Button
              variant={variant}
              size="icon"
              aria-label="Download"
              disabled={disabled}
              loading={loading}
              loadingText="Downloading"
            >
              <Download />
            </Button>
          ) : (
            <Button
              variant={variant}
              size={size}
              disabled={disabled}
              loading={loading}
              loadingText="Downloading"
              leftIcon={flags.icons ? <Download aria-hidden /> : undefined}
              rightIcon={flags.icons ? <ArrowRight aria-hidden /> : undefined}
            >
              Download report
            </Button>
          )
        }
      </VariantDemo>

      <StatesGrid />

      <VariantDemo
        meta={variantMeta("async")}
        customizeLabel='errorVariant="outline" successLabel="Published" className="rounded-full"'
        customize={
          <AsyncButton
            className="rounded-full"
            errorVariant="outline"
            successLabel="Published"
            onClick={() => fakeRequest(false)}
          >
            Publish
          </AsyncButton>
        }
        variantPicker
        sizes={TEXT_SIZES}
        flags={{ fail: "Fail next", labels: "Custom labels" }}
      >
        {({ variant, size, disabled, flags }) => (
          <>
            <AsyncButton
              variant={variant}
              size={size}
              disabled={disabled}
              pendingLabel={flags.labels ? "Saving…" : undefined}
              successLabel={flags.labels ? "Saved" : undefined}
              errorLabel={flags.labels ? "Retry save" : undefined}
              onClick={() => fakeRequest(flags.fail ?? false)}
            >
              Save changes
            </AsyncButton>
            <AsyncButton
              variant="outline"
              size="icon"
              aria-label="Sync"
              disabled={disabled}
              onClick={() => fakeRequest(flags.fail ?? false)}
            >
              <RefreshCw />
            </AsyncButton>
          </>
        )}
      </VariantDemo>

      <VariantDemo
        meta={variantMeta("shimmer")}
        customizeLabel="[--shimmer-width:25%] classNames={{ content: 'uppercase tracking-widest' }}"
        customize={
          <ShimmerButton
            loop
            className="[--shimmer-width:25%]"
            classNames={{ content: "uppercase tracking-widest" }}
          >
            Custom
          </ShimmerButton>
        }
        sizes={TEXT_SIZES}
        loading
        flags={{ loop: "Loop" }}
      >
        {({ size, disabled, loading, flags }) => (
          <ShimmerButton
            size={size}
            disabled={disabled}
            loading={loading}
            loadingText="Starting"
            loop={flags.loop}
          >
            Get started
          </ShimmerButton>
        )}
      </VariantDemo>

      <VariantDemo
        meta={variantMeta("magnetic")}
        variantPicker
        sizes={TEXT_SIZES}
        loading
        customizeLabel="strength={0.8} variant='outline' className='rounded-full'"
        customize={
          <MagneticButton strength={0.8} variant="outline" className="rounded-full">
            Strong pull
          </MagneticButton>
        }
      >
        {({ variant, size, disabled, loading }) => (
          <MagneticButton variant={variant} size={size} disabled={disabled} loading={loading}>
            Hover me
          </MagneticButton>
        )}
      </VariantDemo>

      <VariantDemo
        meta={variantMeta("neubrutalism")}
        sizes={TEXT_SIZES}
        loading
        customizeLabel="[--brutal-offset:7px] [--brutal-shadow:var(--color-primary)]"
        customize={
          <NeubrutalismButton className="bg-background text-foreground [--brutal-offset:7px] [--brutal-shadow:var(--color-primary)]">
            Big shadow
          </NeubrutalismButton>
        }
      >
        {({ size, disabled, loading }) => (
          <NeubrutalismButton size={size} disabled={disabled} loading={loading}>
            Ship it
          </NeubrutalismButton>
        )}
      </VariantDemo>

      <VariantDemo
        meta={variantMeta("ripple")}
        variantPicker
        sizes={TEXT_SIZES}
        loading
        customizeLabel="variant='outline' [--ripple-color:var(--color-primary)] [--ripple-opacity:0.4]"
        customize={
          <RippleButton
            variant="outline"
            className="[--ripple-color:var(--color-primary)] [--ripple-opacity:0.4]"
          >
            Primary ripple
          </RippleButton>
        }
      >
        {({ variant, size, disabled, loading }) => (
          <RippleButton variant={variant} size={size} disabled={disabled} loading={loading}>
            Click rapidly
          </RippleButton>
        )}
      </VariantDemo>

      <VariantDemo
        meta={variantMeta("border-beam")}
        sizes={TEXT_SIZES}
        loading
        customizeLabel="rounded-full [--beam-width:2px] [--beam-color:var(--color-destructive)]"
        customize={
          <BorderBeamButton className="rounded-full [--beam-color:var(--color-destructive)] [--beam-width:2px]">
            Live now
          </BorderBeamButton>
        }
      >
        {({ size, disabled, loading }) => (
          <BorderBeamButton
            size={size}
            disabled={disabled}
            loading={loading}
            leftIcon={<Sparkles aria-hidden className="text-primary" />}
          >
            Upgrade to Pro
          </BorderBeamButton>
        )}
      </VariantDemo>

      <VariantDemo
        meta={variantMeta("press")}
        variantPicker
        sizes={TEXT_SIZES}
        loading
        customizeLabel="pressScale={0.88} [--press-shadow-color:var(--color-primary)]"
        customize={
          <PressButton pressScale={0.88} className="[--press-shadow-color:var(--color-primary)]">
            Deep press
          </PressButton>
        }
      >
        {({ variant, size, disabled, loading }) => (
          <PressButton variant={variant} size={size} disabled={disabled} loading={loading}>
            Press me
          </PressButton>
        )}
      </VariantDemo>

      <VariantDemo
        meta={variantMeta("slide-icon")}
        variantPicker
        sizes={TEXT_SIZES}
        loading
        customizeLabel="icon={<Rocket />} classNames={{ icon: 'text-primary' }}"
        customize={
          <SlideIconButton
            variant="secondary"
            icon={<Rocket />}
            classNames={{ icon: "text-primary" }}
          >
            Launch
          </SlideIconButton>
        }
      >
        {({ variant, size, disabled, loading }) => (
          <SlideIconButton variant={variant} size={size} disabled={disabled} loading={loading}>
            Continue
          </SlideIconButton>
        )}
      </VariantDemo>

      <VariantDemo
        meta={variantMeta("glow")}
        sizes={TEXT_SIZES}
        loading
        customizeLabel="bg-destructive [--glow-color:var(--color-destructive)]"
        customize={
          <GlowButton className="bg-destructive text-destructive-foreground [--glow-color:var(--color-destructive)]">
            Delete forever
          </GlowButton>
        }
      >
        {({ size, disabled, loading }) => (
          <GlowButton size={size} disabled={disabled} loading={loading}>
            Join the waitlist
          </GlowButton>
        )}
      </VariantDemo>

      <ButtonCustomization />

      <PreviewFrame
        title="Destructive in context"
        description="Sanity check: animated behaviour composes with any base variant."
      >
        <RippleButton variant="destructive">
          <Trash2 aria-hidden />
          Delete project
        </RippleButton>
        <PressButton variant="outline">Cancel</PressButton>
      </PreviewFrame>
    </section>
  );
}
