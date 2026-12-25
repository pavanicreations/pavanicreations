'use client';

import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { HeroSection } from '@/components/home/hero-section';
import { HeroImagePreload } from '@/components/home/hero-image-preload';
import { TrustBar } from '@/components/home/trust-bar';
import { SectionHeading } from '@/components/home/section-heading';
import { CategoryCard } from '@/components/home/category-card';
import { OurStorySection } from '@/components/home/our-story-section';
import { NewsletterBanner } from '@/components/home/newsletter-banner';
import { PavaniShowcaseRow } from '@/components/home/pavani-showcase-row';
import { HomeShowcasePreload } from '@/components/home/home-showcase-preload';
import { HomeInstagramPreload } from '@/components/home/home-instagram-preload';
import { InstagramReelsSlider } from '@/components/home/instagram-reels-slider';
import { ProductCard } from '@/components/products/product-card';
import { ProductRoutesPrefetch } from '@/components/storefront/product-routes-prefetch';
import { StoreSettingsSync } from '@/components/store-settings-provider';
import { StoreFooter } from '@/components/layout/store-footer';
import { homeService } from '@/services/store.service';
import type { HeroBanner, Category, Product, PublicSettings, ShowcaseItem } from '@/types';

interface HomePageClientProps {
  initialHome: {
    banners: HeroBanner[];
    categories: Category[];
    products: Product[];
    settings: PublicSettings;
    instagramReels: Array<{
      id: string;
      videoUrl: string;
      instagramUrl: string;
      sortOrder: number;
    }>;
    showcaseItems: ShowcaseItem[];
  };
}

export function HomePageClient({ initialHome }: HomePageClientProps) {
  const { data: home } = useQuery({
    queryKey: ['storefront-homepage'],
    queryFn: () => homeService.getHomepage(),
    initialData: initialHome,
    staleTime: 60 * 1000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });

  const {
    banners,
    categories,
    products,
    settings,
    instagramReels = [],
    showcaseItems = [],
  } = home;

  const reelItems = instagramReels.map((reel) => ({
    id: reel.id,
    videoUrl: reel.videoUrl,
    instagramUrl: reel.instagramUrl,
  }));

  return (
    <>
      <HomeShowcasePreload items={showcaseItems} />
      <HomeInstagramPreload reels={instagramReels} />
      <HeroImagePreload
        banners={banners}
        categories={categories}
        products={products}
        ourStoryImageUrl={settings.our_story_image_url}
      />
      <HeroSection banners={banners} />
      <StoreSettingsSync settings={settings} />
      <ProductRoutesPrefetch slugs={products.slice(0, 24).map((p) => p.slug)} />
      <TrustBar />

      <section
        className="relative overflow-hidden bg-gradient-to-b from-cream via-ivory to-cream py-20 sm:py-28"
        aria-labelledby="collections-heading"
      >
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold/50 to-transparent"
          aria-hidden
        />
        <div className="mx-auto max-w-[90rem] px-4 sm:px-6 lg:px-10">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-[0.7rem] font-semibold uppercase tracking-[0.32em] text-gold-dark">Collections</p>
            <h2 id="collections-heading" className="mt-3 font-serif text-4xl leading-tight text-charcoal sm:text-5xl">
              Shop by Collection
            </h2>
            <div className="mx-auto mt-5 flex items-center justify-center gap-3" aria-hidden>
              <span className="h-px w-12 bg-gradient-to-r from-transparent to-gold sm:w-20" />
              <span className="h-2 w-2 rotate-45 border border-gold" />
              <span className="h-px w-12 bg-gradient-to-l from-transparent to-gold sm:w-20" />
            </div>
            <p className="mt-5 text-sm leading-relaxed text-muted sm:text-base">
              Silk, handloom, and festive drapes — arranged the way we style them in store.
            </p>
          </div>

          <div className="mx-auto mt-12 grid max-w-[84rem] grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5 lg:gap-5">
            {categories.slice(0, 5).map((category, index) => (
              <CategoryCard key={category.id} category={category} index={index + 1} />
            ))}
          </div>

          <div className="mt-12 flex justify-center">
            <Link
              href="/collections"
              prefetch
              className="group inline-flex items-center gap-2 border border-ink px-7 py-3 text-xs font-semibold uppercase tracking-[0.2em] text-ink transition-colors duration-300 hover:bg-ink hover:text-white"
            >
              View all collections
              <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </Link>
          </div>
        </div>
      </section>

      {showcaseItems.length > 0 ? (
        <section
          id="showcase"
          className="scroll-mt-28 border-y border-gold/15 bg-ivory py-16 sm:scroll-mt-32 sm:py-20"
          aria-labelledby="showcase-heading"
        >
          <div className="mx-auto max-w-[90rem] px-4 sm:px-6 lg:px-10">
            <SectionHeading
              eyebrow="On the mannequin"
              title="Showcase"
              subtitle="Real drapes from our floor — tap a look to shop the saree."
            />
            <div className="mt-10 -mx-4 overflow-x-auto overscroll-x-contain scroll-smooth px-4 pb-2 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
              <PavaniShowcaseRow items={showcaseItems} />
            </div>
          </div>
        </section>
      ) : null}

      <section
        id="new-arrivals"
        className="scroll-mt-28 bg-cream py-20 sm:scroll-mt-32 sm:py-24"
        aria-labelledby="new-arrivals-heading"
      >
        <div className="mx-auto max-w-[90rem] px-4 sm:px-6 lg:px-10">
          <SectionHeading
            eyebrow="Latest"
            title="New Arrivals"
            subtitle="Newest arrivals — limited edits that won’t sit forever."
          />
          <div className="mt-12 grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4 lg:gap-x-6">
            {products.slice(0, 8).map((product, i) => (
              <ProductCard key={product.id} product={product} variant="compact" priority={i < 2} />
            ))}
          </div>
          {products.length > 0 && (
            <div className="mt-14 flex justify-start">
              <Link
                href="/collections"
                prefetch
                className="inline-flex min-h-12 items-center justify-center gap-2 border border-ink bg-ink px-8 text-sm font-medium text-white transition-colors hover:border-gold-dark hover:bg-gold-dark"
              >
                View all
                <ArrowUpRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
          )}
          {products.length === 0 && (
            <p className="py-12 text-muted">New weaves are being dressed for the floor.</p>
          )}
        </div>
      </section>

      <OurStorySection imageUrl={settings.our_story_image_url} />

      <section className="relative overflow-hidden bg-cream py-20 sm:py-24">
        <div className="mx-auto max-w-[90rem] px-4 sm:px-6 lg:px-10">
          <div className="grid items-start gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
            <div>
              <p className="text-[0.7rem] font-medium uppercase tracking-[0.24em] text-gold-dark">
                Behind the drape
              </p>
              <h2 className="mt-3 font-serif text-3xl text-charcoal sm:text-4xl">
                Follow us
              </h2>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-muted sm:text-base">
                Styling notes, loom-room reels, and first looks at drops before they hit the site.
              </p>
              <a
                href="https://www.instagram.com/pavani_creations_?cnvx=bzg3cXMxanFtcTE3&utm_source=qr"
                target="_blank"
                rel="noopener noreferrer"
                className="mt-8 inline-flex items-center gap-2 bg-gold-dark px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-ink"
              >
                @pavani_creations_
                <ArrowUpRight className="h-4 w-4" />
              </a>
            </div>
            <div>
              {reelItems.length > 0 ? (
                <InstagramReelsSlider reels={reelItems} className="text-left" />
              ) : (
                <div className="flex min-h-[14rem] items-center justify-center border border-dashed border-gold/30 bg-ivory text-sm text-muted">
                  Reels appear here once published in admin.
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <NewsletterBanner />
      <StoreFooter />
    </>
  );
}
