'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react';
import type { HeroBanner } from '@/types';
import { resolveHeroImageUrl, shouldUnoptimizeStorefrontImage } from '@/lib/image';

interface HeroSectionProps {
  banners: HeroBanner[];
}

const TELUGU_RE = /[\u0C00-\u0C7F]/;
const DEFAULT_BRAND_COLOR = '#e3cd96';
const DEFAULT_TITLE_COLOR = '#ffffff';
const DEFAULT_SUBTITLE_COLOR = '#f7f3ea';
const LEGACY_MAROON = '#7a0012';
const themed = (color: string | undefined | null, fallback: string) =>
  !color || color.toLowerCase() === LEGACY_MAROON ? fallback : color;
const DEFAULT_BRAND = 'Pavani Creations';
const DEFAULT_SUBTITLE = 'Handwoven pieces for weddings, festivals, and everyday grace.';

function hasTelugu(text: string | null | undefined): boolean {
  return Boolean(text && TELUGU_RE.test(text));
}

export function HeroSection({ banners }: HeroSectionProps) {
  const activeBanners = banners.filter((banner) => banner.isActive);
  const slides = activeBanners.length > 0 ? activeBanners : banners;
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const banner = slides[activeIndex];
  const hasMultiple = slides.length > 1;

  const goTo = useCallback(
    (index: number) => {
      if (!slides.length) return;
      setActiveIndex((index + slides.length) % slides.length);
    },
    [slides.length],
  );

  useEffect(() => {
    if (activeIndex < slides.length) return;
    setActiveIndex(0);
  }, [activeIndex, slides.length]);

  useEffect(() => {
    if (!hasMultiple || paused) return;
    const timer = window.setInterval(() => {
      setActiveIndex((current) => (current + 1) % slides.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [hasMultiple, paused, slides.length]);

  return (
    <section
      className="relative min-h-[88svh] overflow-hidden bg-ink sm:min-h-[92svh]"
      aria-roledescription="carousel"
      aria-label="Featured collections"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      onTouchStart={(event) => {
        touchStartX.current = event.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(event) => {
        if (touchStartX.current == null) return;
        const endX = event.changedTouches[0]?.clientX ?? touchStartX.current;
        const delta = endX - touchStartX.current;
        touchStartX.current = null;
        if (Math.abs(delta) > 50) goTo(activeIndex + (delta < 0 ? 1 : -1));
      }}
    >
      {slides.map((slide, index) => {
        const desktopImage = resolveHeroImageUrl(slide.imageUrl);
        const mobileImage = resolveHeroImageUrl(slide.mobileImageUrl || slide.imageUrl);
        const visible = index === activeIndex;
        const isFirst = index === 0;
        return (
          <div
            key={slide.id}
            className={`absolute inset-0 transition-opacity duration-1000 ease-out ${
              visible ? 'opacity-100' : 'pointer-events-none opacity-0'
            }`}
            aria-hidden={!visible}
          >
            {mobileImage ? (
              <div
                className="absolute inset-0 bg-ink bg-cover bg-center sm:hidden"
                style={isFirst || visible ? { backgroundImage: `url(${mobileImage})` } : undefined}
              >
                <Image
                  src={mobileImage}
                  alt={slide.title || 'Pavani Creations'}
                  fill
                  priority={isFirst}
                  fetchPriority={isFirst ? 'high' : 'auto'}
                  loading={isFirst ? 'eager' : 'lazy'}
                  sizes="100vw"
                  className="object-cover object-center"
                  unoptimized={shouldUnoptimizeStorefrontImage(mobileImage)}
                />
              </div>
            ) : null}
            {desktopImage ? (
              <div
                className="absolute inset-0 hidden bg-ink bg-cover bg-center sm:block"
                style={isFirst || visible ? { backgroundImage: `url(${desktopImage})` } : undefined}
              >
                <Image
                  src={desktopImage}
                  alt={slide.title || 'Pavani Creations'}
                  fill
                  priority={isFirst}
                  fetchPriority={isFirst ? 'high' : 'auto'}
                  loading={isFirst ? 'eager' : 'lazy'}
                  sizes="100vw"
                  className="object-cover object-center"
                  unoptimized={shouldUnoptimizeStorefrontImage(desktopImage)}
                />
              </div>
            ) : null}
            <div
              className="absolute inset-0 bg-gradient-to-t from-black via-black/45 to-black/20"
              aria-hidden
            />
          </div>
        );
      })}

      <div className="relative mx-auto flex min-h-[88svh] max-w-[90rem] flex-col justify-end px-4 pb-16 pt-28 sm:min-h-[92svh] sm:px-6 sm:pb-20 lg:px-10 lg:pb-24">
        <motion.div
          key={banner?.id || 'fallback'}
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="max-w-3xl"
          aria-live="polite"
        >
          <p
            className={`text-[0.7rem] font-medium uppercase tracking-[0.28em] text-gold-light ${
              hasTelugu(banner?.brandText) ? 'font-telugu' : ''
            }`}
            style={{ color: themed(banner?.brandColor, DEFAULT_BRAND_COLOR) }}
            lang={hasTelugu(banner?.brandText) ? 'te' : undefined}
          >
            {banner?.brandText || DEFAULT_BRAND}
          </p>
          <h1
            className={`mt-4 font-serif text-[2.6rem] leading-[1.05] text-white sm:text-5xl lg:text-7xl ${
              hasTelugu(banner?.title) ? 'font-telugu font-semibold' : ''
            }`}
            style={{ color: banner?.titleColor || DEFAULT_TITLE_COLOR }}
            lang={hasTelugu(banner?.title) ? 'te' : undefined}
          >
            {banner?.title ? (
              banner.title
            ) : (
              <>
                Drape the
                <br />
                quiet luxury
              </>
            )}
          </h1>
          <p
            className={`mt-5 max-w-xl text-base leading-relaxed text-white/80 sm:text-lg ${
              hasTelugu(banner?.subtitle) ? 'font-telugu' : ''
            }`}
            style={{ color: themed(banner?.subtitleColor, DEFAULT_SUBTITLE_COLOR) }}
            lang={hasTelugu(banner?.subtitle) ? 'te' : undefined}
          >
            {banner?.subtitle || DEFAULT_SUBTITLE}
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-4">
            <Link
              href={banner?.linkUrl || '/collections'}
              className="inline-flex items-center gap-2 bg-gold-dark px-7 py-3.5 text-sm font-medium text-white transition-colors hover:bg-gold"
            >
              Shop Collections
              <ArrowUpRight className="h-4 w-4" />
            </Link>
            <Link
              href="/#new-arrivals"
              className="inline-flex items-center gap-2 border border-white/35 px-6 py-3.5 text-sm font-medium text-white transition-colors hover:border-white hover:bg-white/10"
            >
              New Arrivals
            </Link>
          </div>
        </motion.div>
      </div>

      {hasMultiple ? (
        <>
          <button
            type="button"
            onClick={() => goTo(activeIndex - 1)}
            className="absolute left-3 top-1/2 z-20 hidden -translate-y-1/2 border border-white/25 bg-black/30 p-2.5 text-white backdrop-blur-sm transition hover:bg-black/55 sm:block lg:left-5"
            aria-label="Previous hero banner"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => goTo(activeIndex + 1)}
            className="absolute right-3 top-1/2 z-20 hidden -translate-y-1/2 border border-white/25 bg-black/30 p-2.5 text-white backdrop-blur-sm transition hover:bg-black/55 sm:block lg:right-5"
            aria-label="Next hero banner"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
          <div className="absolute bottom-5 right-4 z-20 flex items-center gap-2 sm:bottom-8 sm:right-10">
            {slides.map((slide, index) => (
              <button
                key={slide.id}
                type="button"
                onClick={() => goTo(index)}
                className={`h-px transition-all ${
                  index === activeIndex ? 'w-10 bg-gold' : 'w-5 bg-white/45 hover:bg-white/80'
                }`}
                aria-label={`Show banner ${index + 1}`}
                aria-current={index === activeIndex}
              />
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
}
