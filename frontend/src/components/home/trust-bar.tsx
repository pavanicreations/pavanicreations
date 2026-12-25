const promises = [
  'Ship across India & abroad',
  'Hand-checked fabric quality',
  'Same-day dispatch in Hyderabad',
  'Personal styling help on WhatsApp',
];

export function TrustBar() {
  const loop = [...promises, ...promises];

  return (
    <section
      className="border-y border-gold/20 bg-ivory py-3.5"
      aria-label="Store promises"
    >
      <div className="announcement-marquee-container">
        <div className="announcement-marquee-content flex items-center gap-x-10 px-4">
          {loop.map((item, idx) => (
            <p
              key={`${item}-${idx}`}
              className="shrink-0 text-sm font-medium tracking-wide text-charcoal"
            >
              <span className="mr-3 text-gold-dark" aria-hidden>
                ◆
              </span>
              {item}
            </p>
          ))}
        </div>
      </div>
    </section>
  );
}
