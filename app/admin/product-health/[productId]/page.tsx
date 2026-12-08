import ProductHealthDetail from "@/components/admin/ProductHealthDetail";

// Resolve the product ID from route parameters and render the product health detail page.
export default async function ProductHealthDetailPage({
  params,
}: {
  params: Promise<{ productId: string }>;
}) {
  const { productId } = await params;
  return <ProductHealthDetail productId={productId} />;
}
