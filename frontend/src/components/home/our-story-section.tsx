import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { resolveStorefrontImageUrl, shouldUnoptimizeStorefrontImage } from '@/lib/image';

export function OurStorySection({ imageUrl }: { imageUrl?: string }) {
  const src = resolveStorefrontImageUrl(imageUrl);

  return (
    <section
      className="relative overflow-hidden bg-ink py-20 text-white sm:py-28"
      aria-labelledby="our-story"
    >
      <div className="absolute inset-0 opacity-30 pattern-mandala" aria-hidden />
      <div className="relative mx-auto grid max-w-[90rem] items-center gap-12 px-4 sm:px-6 lg:grid-cols-[1.15fr_0.85fr] lg:gap-16 lg:px-10">
        <div>
          <p className="text-[0.7rem] font-medium uppercase tracking-[0.24em] text-gold-light">
            Our Story
          </p>
          <h2 id="our-story" className="mt-3 font-serif text-4xl leading-tight sm:text-5xl">
            We curate weaves,
            <br />
            not catalogues
          </h2>
          <p className="mt-6 max-w-xl text-base leading-relaxed text-white/70">
            Pavani Creations began as a Hyderabad family love for handloom. Today we still choose
            each saree the slow way — fibre, finish, fall — so what leaves our atelier feels personal,
            not mass-made.
          </p>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-white/70">
            Banarasi richness, Kanjivaram depth, soft everyday cottons: every piece is meant to be
            worn often, remembered longer.
          </p>
          <Link
            href="/about"
            className="mt-10 inline-flex items-center gap-2 border border-gold/50 px-6 py-3 text-sm font-medium text-gold-light transition-colors hover:border-gold hover:bg-gold/10"
          >
            Read our craft story
            <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="relative mx-auto aspect-[4/5] w-full max-w-md overflow-hidden bg-gold/10 sm:max-h-[26rem] sm:max-w-lg lg:mx-0 lg:h-[26rem] lg:max-w-none lg:aspect-auto">
          {src ? (
            <Image
              src={src}
              alt="Handloom weaving heritage"
              fill
              sizes="(max-width: 1024px) 100vw, 36vw"
              className="object-cover object-center"
              unoptimized={shouldUnoptimizeStorefrontImage(src)}
            />
          ) : (
            <div className="flex h-full items-center justify-center font-serif text-6xl text-gold/30">
              P
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
