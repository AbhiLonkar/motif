import {
  BarsLoader,
  DotsLoader,
  OrbitLoader,
  PulseRingLoader,
  SpinnerLoader,
  loaderMeta,
} from "@/registry/ui/loader";
import {
  BaseLoaderDemo,
  CircularProgressDemo,
  ProgressBarDemo,
  SimpleLoaderDemo,
} from "./loaders/LoaderVariantDemos";
import { LoadingOverlayDemo } from "./loaders/LoadingOverlayDemo";
import { SimulateRequestDemo } from "./loaders/SimulateRequestDemo";
import { TopBarDemo } from "./loaders/TopBarDemo";
import { SectionHeader } from "./SectionHeader";

export function LoadersSection() {
  return (
    <section id="loaders" aria-labelledby="loaders-title" className="scroll-mt-32 space-y-6">
      <SectionHeader
        id="loaders-title"
        title={loaderMeta.title}
        description={loaderMeta.description}
        count={loaderMeta.variants.length}
      />
      <BaseLoaderDemo />
      <SimpleLoaderDemo name="spinner" Loader={SpinnerLoader} />
      <SimpleLoaderDemo name="dots" Loader={DotsLoader} />
      <SimpleLoaderDemo name="bars" Loader={BarsLoader} />
      <SimpleLoaderDemo name="orbit" Loader={OrbitLoader} />
      <SimpleLoaderDemo name="pulse-ring" Loader={PulseRingLoader} />
      <ProgressBarDemo />
      <CircularProgressDemo />
      <SimulateRequestDemo />
      <TopBarDemo />
      <LoadingOverlayDemo />
    </section>
  );
}
