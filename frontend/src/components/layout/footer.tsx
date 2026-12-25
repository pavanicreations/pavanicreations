import Link from 'next/link';
import Image from 'next/image';
import { Mail, Clock } from 'lucide-react';
import { FaInstagram } from 'react-icons/fa';
import { BrandLogo } from '@/components/layout/brand-logo';
import { STORE_CONTACT } from '@/lib/store-contact';

const DEFAULT_INSTAGRAM_URL =
  'https://www.instagram.com/pavani_creations_?cnvx=bzg3cXMxanFtcTE3&utm_source=qr';

interface FooterProps {
  settings?: {
    store_email?: string;
    store_phone?: string;
    store_address?: string;
    instagram_url?: string;
    youtube_url?: string;
  };
}

export function Footer({ settings }: FooterProps) {
  const email = settings?.store_email || STORE_CONTACT.email;
  const instagramUrl = DEFAULT_INSTAGRAM_URL;

  return (
    <footer className="border-t border-gold/20 bg-ivory text-charcoal">
      <div className="mx-auto max-w-[90rem] px-4 py-14 sm:px-6 lg:px-10 lg:py-16">
        <div className="grid gap-12 lg:grid-cols-[1.2fr_1fr_1fr_1fr] lg:gap-10">
          <div>
            <BrandLogo variant="footer" />
            <p className="mt-4 max-w-xs font-serif text-2xl leading-snug text-charcoal">
              An atelier for handwoven sarees.
            </p>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">
              Quiet luxury from Hyderabad — silk, handloom, and festive weaves chosen with care.
            </p>
            <a
              href={instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Instagram"
              className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-gold-dark transition-colors hover:text-ink"
            >
              <FaInstagram className="h-4 w-4" />
              @pavani_creations_
            </a>
          </div>

          <div>
            <h4 className="text-[0.7rem] font-medium uppercase tracking-[0.2em] text-gold-dark">
              Explore
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm text-muted">
              <li><Link href="/" className="transition-colors hover:text-ink">Home</Link></li>
              <li><Link href="/collections" className="transition-colors hover:text-ink">Collections</Link></li>
              <li><Link href="/#new-arrivals" className="transition-colors hover:text-ink">New Arrivals</Link></li>
              <li><Link href="/about" className="transition-colors hover:text-ink">About Us</Link></li>
              <li><Link href="/contact" className="transition-colors hover:text-ink">Contact</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-[0.7rem] font-medium uppercase tracking-[0.2em] text-gold-dark">
              Help
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm text-muted">
              <li><Link href="/shipping-policy" className="transition-colors hover:text-ink">Shipping</Link></li>
              <li><Link href="/refund-policy" className="transition-colors hover:text-ink">Returns</Link></li>
              <li><Link href="/terms" className="transition-colors hover:text-ink">Terms</Link></li>
              <li><Link href="/privacy-policy" className="transition-colors hover:text-ink">Privacy</Link></li>
              <li><Link href="/data-deletion" className="transition-colors hover:text-ink">Data deletion</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-[0.7rem] font-medium uppercase tracking-[0.2em] text-gold-dark">
              Reach us
            </h4>
            <ul className="mt-4 space-y-3 text-sm text-muted">
              <li className="flex items-center gap-2">
                <Mail className="h-4 w-4 shrink-0 text-gold-dark" />
                {email}
              </li>
              <li className="flex items-start gap-2">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-gold-dark" />
                <span>{STORE_CONTACT.hours}</span>
              </li>
              <li>
                <Link href="/my-orders" className="font-medium text-gold-dark transition-colors hover:text-ink">
                  Track my order →
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-14 flex flex-col items-start justify-between gap-4 border-t border-gold/20 pt-6 text-xs text-muted sm:flex-row sm:items-center">
          <p>&copy; {new Date().getFullYear()} Pavani Creations</p>
          <div className="inline-flex items-center gap-1.5">
            <span>Built by</span>
            <a
              href="https://www.awaylabs.in"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-medium text-gold-dark transition-colors hover:text-ink"
            >
              Awaylabs
              <span className="flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white">
                <Image
                  src="/awaylabs-logo.png"
                  alt=""
                  width={19}
                  height={19}
                  className="h-[1.05rem] w-[1.05rem] object-contain"
                  aria-hidden
                />
              </span>
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
