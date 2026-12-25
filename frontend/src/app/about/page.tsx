import { Footer } from '@/components/layout/footer';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'About Us' };

export default function AboutPage() {
  return (
    <>
      <div className="border-b border-gold/15 bg-ivory">
        <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
          <p className="text-[0.7rem] font-medium uppercase tracking-[0.24em] text-gold-dark">
            About Us
          </p>
          <h1 className="mt-3 font-serif text-4xl leading-tight text-charcoal sm:text-5xl">
            Pavani Creations is a Hyderabad atelier for handwoven sarees
          </h1>
          <div className="mt-10 space-y-6 text-base leading-relaxed text-muted">
            <p>
              We started with a simple rule: only keep what we would drape on ourselves. That means
              fewer SKUs, slower buying trips, and more time spent with weavers who still work the
              loom by hand.
            </p>
            <p>
              Banarasi silks, Kanjivaram depth, soft cottons for everyday wear — each piece is
              checked for fall, finish, and feel before it reaches our floor. We are not a
              marketplace; we are a curated room.
            </p>
            <p>
              When you shop with us, you get personal guidance on occasion, fabric care, and
              styling — whether you visit in Hyderabad or order from afar.
            </p>
          </div>
        </div>
      </div>
      <Footer />
    </>
  );
}
