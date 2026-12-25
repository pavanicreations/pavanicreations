'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import { ProductCardLink } from '@/components/products/product-card-link';
import { ProductLikeButton } from '@/components/products/product-like-button';
import { formatAmount, calculateDiscount, isProductFullyOutOfStock, cn } from '@/lib/utils';
import type { Product, ProductColor } from '@/types';

interface ProductCardProps {
  product: Product;
  variant?: 'default' | 'compact';
  /** LCP image — use for above-the-fold product cards */
  priority?: boolean;
}

export function ProductCard({ product, variant = 'default', priority = false }: ProductCardProps) {
  const colors = useMemo(
    () => (product.colors ?? []).filter((c) => c.isActive !== false),
    [product.colors],
  );
  const [activeColorId, setActiveColorId] = useState<string | null>(colors[0]?.id ?? null);

  const activeColor: ProductColor | undefined =
    colors.find((c) => c.id === activeColorId) ?? colors[0];

  const displayImage =
    activeColor?.images?.[0]?.url || product.defaultImage || undefined;

  const discount = calculateDiscount(product.mrp, product.effectivePrice);
  const productHref = `/product/${product.slug}`;

  const preloadImage = () => {
    if (displayImage) {
      const linkId = `preload-${product.id}-${activeColor?.id ?? 'default'}`;
      if (!document.getElementById(linkId)) {
        const link = document.createElement('link');
        link.id = linkId;
        link.rel = 'preload';
        link.as = 'image';
        link.href = displayImage;
        document.head.appendChild(link);
      }
    }
  };

  return (
    <div onMouseEnter={preloadImage}>
      <ProductCardLink href={productHref} className="group block">
        <article>
          <div className="relative aspect-[3/4] overflow-hidden bg-beige">
            {displayImage ? (
              <Image
                src={displayImage}
                alt={product.name}
                fill
                sizes={
                  variant === 'compact'
                    ? '(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw'
                    : '(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 16vw'
                }
                className="object-cover object-top transition-transform duration-700 group-hover:scale-105"
                priority={priority}
                loading={priority ? undefined : 'lazy'}
                quality={80}
              />
            ) : (
              <div className="flex h-full items-center justify-center text-muted">No Image</div>
            )}
            {discount > 0 && (
              <span className="absolute left-0 top-3 bg-ink px-2.5 py-1 text-[0.65rem] font-medium tracking-wide text-gold-light">
                −{discount}%
              </span>
            )}
            <div className="absolute right-2 top-2 z-10 sm:right-3 sm:top-3">
              <ProductLikeButton
                product={{
                  id: product.id,
                  slug: product.slug,
                  name: product.name,
                  defaultImage: product.defaultImage,
                  effectivePrice: product.effectivePrice,
                  mrp: product.mrp,
                  displaySoldCount: product.displaySoldCount,
                  isComingSoon: product.isComingSoon,
                  isOutOfStock: isProductFullyOutOfStock(product),
                }}
              />
            </div>
            {product.isComingSoon ? (
              <span className="absolute inset-x-0 bottom-0 bg-ink/80 py-2 text-center text-xs font-medium tracking-wide text-white">
                Arriving soon
              </span>
            ) : (
              isProductFullyOutOfStock(product) && (
                <span className="absolute inset-x-0 bottom-0 bg-ink/80 py-2 text-center text-xs font-medium tracking-wide text-white">
                  Sold out
                </span>
              )
            )}
          </div>
          <div className="border-t border-gold/20 pt-3">
            <h3 className="line-clamp-2 font-serif text-lg leading-snug text-charcoal transition-colors group-hover:text-gold-dark">
              {product.name}
            </h3>

            {colors.length > 0 ? (
              <div
                className="mt-2 flex flex-wrap items-center gap-2 py-0.5"
                onClick={(e) => e.preventDefault()}
                onKeyDown={(e) => e.stopPropagation()}
              >
                {colors.slice(0, 5).map((color) => {
                  const selected = (activeColor?.id ?? colors[0]?.id) === color.id;
                  const swatch = color.hexCode || '#c4b5a0';
                  return (
                    <button
                      key={color.id}
                      type="button"
                      title={color.name}
                      aria-label={`Color ${color.name}`}
                      aria-pressed={selected}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setActiveColorId(color.id);
                      }}
                      className={cn(
                        'h-4 w-4 shrink-0 rounded-full border border-black/15 transition-transform',
                        selected
                          ? 'scale-110 ring-2 ring-gold-dark ring-offset-2 ring-offset-cream'
                          : 'hover:scale-110',
                      )}
                      style={{ backgroundColor: swatch }}
                    />
                  );
                })}
                {colors.length > 5 ? (
                  <span className="text-[0.65rem] text-muted">+{colors.length - 5}</span>
                ) : null}
              </div>
            ) : null}

            {activeColor?.name ? (
              <p className="mt-1 text-[0.7rem] text-muted">{activeColor.name}</p>
            ) : null}

            <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="text-sm font-medium text-ink">
                ₹{formatAmount(product.effectivePrice)}
              </span>
              {product.mrp > product.effectivePrice && (
                <span className="text-xs text-muted line-through">
                  ₹{formatAmount(product.mrp)}
                </span>
              )}
            </div>
            {product.displaySoldCount > 0 && (
              <p className="mt-1.5 text-[0.7rem] text-muted">
                Chosen by {product.displaySoldCount} customers
              </p>
            )}
          </div>
        </article>
      </ProductCardLink>
    </div>
  );
}
