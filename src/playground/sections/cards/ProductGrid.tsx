import { ShoppingCart } from "lucide-react";
import { Button } from "@/registry/ui/button";
import {
  Card,
  CardDescription,
  CardError,
  CardFooter,
  CardHeader,
  CardLink,
  CardMedia,
  CardSkeleton,
  CardTitle,
} from "@/registry/ui/card";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import {
  BROKEN_IMAGE_URL,
  placeholderImage,
  useMockRequest,
  useSimulatedImageSrc,
} from "@/playground/lib/mock";

interface Product {
  id: string;
  name: string;
  description?: string;
  price: number;
  image: string;
}

const PRODUCTS: Product[] = [
  {
    id: "lamp",
    name: "Arc desk lamp",
    description: "Dimmable warm light with a weighted brass base.",
    price: 89,
    image: placeholderImage(0, 640, 400),
  },
  {
    id: "notebook",
    name: "Linen notebook",
    description: "A5, 192 dotted pages, lay-flat binding.",
    price: 12,
    image: placeholderImage(1, 640, 400),
  },
  {
    id: "mug",
    name: "Stoneware mug",
    description: "Image URL is broken on purpose, so the fallback shows.",
    price: 18,
    image: BROKEN_IMAGE_URL,
  },
  {
    id: "chair",
    name: "Oak side chair with a deliberately long product name that wraps",
    // Missing description on purpose.
    price: 240,
    image: placeholderImage(3, 640, 400),
  },
  {
    id: "plant",
    name: "Boston fern",
    description: "Indoor plant, medium light, pet friendly.",
    price: 24,
    image: placeholderImage(4, 640, 400),
  },
  {
    id: "rug",
    name: "Wool rug",
    description: "Hand-woven, 160 × 230 cm.",
    price: 310,
    image: placeholderImage(5, 640, 400),
  },
];

const SKELETON_COUNT = 6;
const price = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

function ProductCard({ product }: { product: Product }) {
  const src = useSimulatedImageSrc(product.image);
  return (
    <Card className="h-full">
      {src === undefined ? (
        // Slow network: the image isn't requested yet, so show a placeholder (custom children).
        <CardMedia ratio={16 / 10}>
          <div
            aria-hidden
            className="size-full animate-pulse bg-muted-foreground/15 motion-reduce:animate-none"
          />
        </CardMedia>
      ) : (
        <CardMedia src={src} alt={product.name} ratio={16 / 10} />
      )}
      <CardHeader>
        <CardTitle className="text-base">
          {/* Demo only: don't navigate away from the playground. */}
          <CardLink href={`#product-${product.id}`} onClick={(event) => event.preventDefault()}>
            {product.name}
          </CardLink>
        </CardTitle>
        {product.description && <CardDescription>{product.description}</CardDescription>}
      </CardHeader>
      <CardFooter className="mt-auto justify-between">
        <span className="font-semibold tabular-nums">{price.format(product.price)}</span>
        <Button
          size="sm"
          variant="outline"
          className="relative z-10"
          leftIcon={<ShoppingCart aria-hidden />}
        >
          Add
        </Button>
      </CardFooter>
    </Card>
  );
}

export function ProductGrid() {
  const { status, data, retry } = useMockRequest(() => PRODUCTS);
  const products = data ?? [];
  const message =
    status === "loading"
      ? "Loading products"
      : status === "error"
        ? "Products failed to load"
        : `${products.length} products loaded`;

  return (
    <PreviewFrame
      title="Real data"
      description="Six product link cards loaded through useMockRequest. Toggle Slow network / Fail requests in the header: skeletons while loading, an error with retry, a broken image, and a product without a description."
      meta="useMockRequest + useSimulatedImageSrc"
      previewClassName="block"
    >
      <p role="status" className="sr-only">
        {message}
      </p>
      {status === "error" ? (
        <Card className="mx-auto w-full max-w-md">
          <CardError title="Couldn't load products" onRetry={retry}>
            The request failed (simulated). Turn off “Fail requests” and retry.
          </CardError>
        </Card>
      ) : (
        <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {status === "loading"
            ? Array.from({ length: SKELETON_COUNT }, (_, i) => (
                <Card
                  key={i}
                  loading
                  loadingLabel=""
                  skeleton={<CardSkeleton lines={0} footer />}
                  className="h-full"
                />
              ))
            : products.map((product) => <ProductCard key={product.id} product={product} />)}
        </div>
      )}
    </PreviewFrame>
  );
}
