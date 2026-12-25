'use client';

import { useEffect, useRef, useState } from 'react';
import { Gift, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { storefrontService } from '@/services/store.service';

const PHONE_REGEX = /^[6-9]\d{9}$/;

export function NewsletterBanner() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [joined, setJoined] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    nameInputRef.current?.focus();
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = name.trim();
    if (cleanedName.length < 2) {
      toast.error('Enter your name');
      return;
    }

    const cleaned = phone.replace(/\D/g, '').slice(-10);
    if (!PHONE_REGEX.test(cleaned)) {
      toast.error('Enter a valid 10-digit mobile number');
      return;
    }

    setSubmitting(true);
    try {
      await storefrontService.joinVip({ name: cleanedName, phone: cleaned });
      setName('');
      setPhone('');
      setJoined(true);
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not join right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="bg-gold-dark py-14 sm:py-16" aria-label="Offers signup">
      <div className="mx-auto flex max-w-[90rem] flex-col gap-8 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-10">
        <div className="max-w-xl text-white">
          <p className="flex items-center gap-2 text-[0.7rem] font-medium uppercase tracking-[0.22em] text-gold-light">
            <Gift className="h-4 w-4" strokeWidth={1.5} />
            Offers
          </p>
          <h2 className="mt-3 font-serif text-3xl leading-tight sm:text-4xl">
            First look at fresh weaves
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-white/80 sm:text-base">
            Leave your name and mobile — we&apos;ll message early access, trunk-show dates, and
            atelier-only offers.
          </p>
        </div>

        {joined ? (
          <div className="flex items-center gap-2 border border-white/20 bg-white/10 px-5 py-4 text-white">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-gold-light" strokeWidth={1.5} />
            <p className="text-sm font-medium sm:text-base">You&apos;re on the private list.</p>
          </div>
        ) : !open ? (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="h-12 shrink-0 bg-ink px-8 text-sm font-medium text-white transition-colors hover:bg-charcoal"
          >
            Join now
          </button>
        ) : (
          <form
            className="flex w-full max-w-md flex-col gap-2 sm:flex-row sm:items-stretch sm:gap-0"
            onSubmit={handleSubmit}
          >
            <input
              ref={nameInputRef}
              type="text"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, 100))}
              placeholder="Your name"
              className="h-12 w-full border-0 bg-white px-4 text-sm text-charcoal outline-none placeholder:text-muted sm:w-36"
              aria-label="Your name"
              disabled={submitting}
            />
            <input
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              maxLength={10}
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
              placeholder="Mobile"
              className="h-12 w-full border-0 bg-white px-4 text-sm text-charcoal outline-none placeholder:text-muted sm:w-40"
              aria-label="Mobile number"
              disabled={submitting}
            />
            <button
              type="submit"
              disabled={submitting}
              className="h-12 shrink-0 bg-ink px-5 text-sm font-medium text-white transition-colors hover:bg-charcoal disabled:opacity-60"
            >
              {submitting ? 'Saving…' : 'Save my spot'}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
