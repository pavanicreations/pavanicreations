'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import type { Category } from '@/types';
import { resolveStorefrontImageUrl } from '@/lib/image';
import { cn } from '@/lib/utils';

interface CategoryCardProps {
  category: Category;
  featured?: boolean;
  /** 1-based position, shown as a small "01" index. */
  index?: number;
}

export function CategoryCard({ category, featured = false, index }: CategoryCardProps) {
  const router = useRouter();
  const href = `/category/${category.slug}`;

  const warmRoute = () => {
    router.prefetch(href);
  };

  const imageUrl = category.imageUrl ? resolveStorefrontImageUrl(category.imageUrl) : null;
  const productCount = category._count?.products;
  const tagline = category.description?.trim();

  return (
    <Link
      href={href}
      prefetch
      className="group relative block h-full"
      onMouseEnter={warmRoute}
      onFocus={warmRoute}
      onTouchStart={warmRoute}
    >
      <div
        className={cn(
          'relative h-full overflow-hidden bg-beige',
          'border-[6px] border-gold transition-all duration-500',
          'shadow-[0_10px_30px_-18px_rgba(17,17,17,0.45)]',
          'group-hover:-translate-y-1 group-hover:border-gold-dark group-hover:shadow-[0_24px_50px_-24px_rgba(17,17,17,0.55)]',
          featured ? 'aspect-[4/5] sm:aspect-auto sm:min-h-[30rem]' : 'aspect-[3/4]',
        )}
      >
        {imageUrl ? (
          <Image
            src={imageUrl}
            alt={category.name}
            fill
            sizes={
              featured
                ? '(max-width: 640px) 100vw, (max-width: 1024px) 100vw, 50vw'
                : '(max-width: 640px) 50vw, 25vw'
            }
            className="object-cover object-center transition-transform duration-[1200ms] ease-out group-hover:scale-[1.06]"
            loading="lazy"
            quality={90}
          />
        ) : (
          <div className="flex h-full items-center justify-center bg-gradient-to-br from-beige via-ivory to-gold/20">
            <span className="font-serif text-6xl text-gold-dark/25">{category.name.charAt(0)}</span>
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/0" />
        <div className="absolute inset-0 bg-gold-dark/0 transition-colors duration-500 group-hover:bg-gold-dark/10" />

        <div className="absolute inset-x-0 top-0 flex items-start justify-between p-3 sm:p-4">
          {index != null ? (
            <span className="font-serif text-sm tracking-[0.2em] text-white/85 sm:text-base">
              {String(index).padStart(2, '0')}
            </span>
          ) : (
            <span />
          )}
          {productCount != null && productCount > 0 ? (
            <span className="bg-white/90 px-2.5 py-1 text-[0.6rem] font-semibold uppercase tracking-[0.14em] text-ink backdrop-blur-sm">
              {productCount} {productCount === 1 ? 'piece' : 'pieces'}
            </span>
          ) : null}
        </div>

        <div className={cn('absolute inset-x-0 bottom-0', featured ? 'p-5 sm:p-8' : 'p-3.5 sm:p-5')}>
          {tagline && tagline.length > 1 ? (
            <span className="mb-1.5 flex items-center gap-2 text-[0.6rem] font-semibold uppercase tracking-[0.22em] text-gold-light sm:text-[0.65rem]">
              <span className="h-px w-5 bg-gold-light/80" aria-hidden />
              {tagline}
            </span>
          ) : null}
          <h3
            className={cn(
              'font-serif leading-[1.1] text-white',
              featured ? 'text-3xl sm:text-5xl' : 'text-lg sm:text-2xl',
            )}
          >
            {category.name}
          </h3>
          <span
            className={cn(
              'mt-3 inline-flex items-center gap-2 border-b border-gold-light/70 pb-0.5 font-medium uppercase tracking-[0.18em] text-white',
              'transition-all duration-300 group-hover:gap-3 group-hover:border-white',
              featured ? 'text-xs' : 'text-[0.6rem] sm:text-[0.65rem]',
            )}
          >
            Explore
            <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </span>
        </div>
      </div>
    </Link>
  );
}
