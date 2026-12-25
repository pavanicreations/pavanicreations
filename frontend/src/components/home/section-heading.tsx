interface SectionHeadingProps {
  title: string;
  subtitle?: string;
  align?: 'center' | 'left';
  eyebrow?: string;
}

export function SectionHeading({
  title,
  subtitle,
  align = 'left',
  eyebrow,
}: SectionHeadingProps) {
  return (
    <div className={align === 'center' ? 'mx-auto max-w-2xl text-center' : 'max-w-2xl text-left'}>
      {eyebrow ? (
        <p className="text-[0.7rem] font-medium uppercase tracking-[0.24em] text-gold-dark">
          {eyebrow}
        </p>
      ) : null}
      <h2
        className={`font-serif text-3xl leading-tight text-charcoal sm:text-4xl ${
          eyebrow ? 'mt-2' : ''
        }`}
      >
        {title}
      </h2>
      {subtitle ? <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">{subtitle}</p> : null}
    </div>
  );
}
