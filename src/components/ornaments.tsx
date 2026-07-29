import { cn } from '@/lib/utils'

/** A small eight-point Islamic star / rub el hizb style mark. */
export function StarMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn('h-5 w-5', className)} aria-hidden="true">
      <path
        d="M12 1.5l2.6 2.6h3.7v3.7L21 12l-2.7 2.6v3.7h-3.7L12 22.5 9.4 18.3H5.7v-3.7L3 12l2.7-2.6V5.4h3.7L12 1.5z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <path
        d="M12 6.5l1.4 1.4h2v2L16.8 12l-1.4 1.1v2h-2L12 17.5l-1.4-1.4h-2v-2L7.2 12l1.4-1.1v-2h2L12 6.5z"
        fill="currentColor"
        opacity="0.25"
      />
    </svg>
  )
}

/** Decorative horizontal divider with a centered ornament. */
export function OrnamentDivider({ className }: { className?: string }) {
  return (
    <div className={cn('flex items-center justify-center gap-3 text-gold', className)}>
      <span className="h-px flex-1 bg-gradient-to-l from-transparent via-gold/50 to-transparent" />
      <StarMark className="h-4 w-4 shrink-0" />
      <span className="h-px flex-1 bg-gradient-to-r from-transparent via-gold/50 to-transparent" />
    </div>
  )
}

/** Ornate arch frame used as a decorative header backdrop. */
export function ArchPattern({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 400 120"
      preserveAspectRatio="none"
      className={cn('h-full w-full', className)}
      aria-hidden="true"
    >
      <defs>
        <pattern id="mihrab" width="40" height="40" patternUnits="userSpaceOnUse">
          <path
            d="M20 2l6 6-6 6-6-6 6-6zM20 26l6 6-6 6-6-6 6-6zM2 14l6 6-6 6M38 14l-6 6 6 6"
            fill="none"
            stroke="currentColor"
            strokeWidth="0.7"
            opacity="0.5"
          />
        </pattern>
      </defs>
      <rect width="400" height="120" fill="url(#mihrab)" />
    </svg>
  )
}

/** Ayah number rendered inside a decorative rosette. */
export function AyahMarker({ number }: { number: number }) {
  return (
    <span className="relative mx-1 inline-flex items-center justify-center align-middle">
      <svg viewBox="0 0 40 40" className="h-8 w-8 text-gold" aria-hidden="true">
        <path
          d="M20 2l4.5 3.1 5.4-.7 1.6 5.2 4.6 3-2 5.1 2 5.1-4.6 3-1.6 5.2-5.4-.7L20 38l-4.5-3.1-5.4.7-1.6-5.2-4.6-3 2-5.1-2-5.1 4.6-3 1.6-5.2 5.4.7L20 2z"
          fill="currentColor"
          opacity="0.15"
        />
        <path
          d="M20 2l4.5 3.1 5.4-.7 1.6 5.2 4.6 3-2 5.1 2 5.1-4.6 3-1.6 5.2-5.4-.7L20 38l-4.5-3.1-5.4.7-1.6-5.2-4.6-3 2-5.1-2-5.1 4.6-3 1.6-5.2 5.4.7L20 2z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-sans text-[0.7rem] font-semibold text-gold-foreground dark:text-gold">
        {toArabicDigits(number)}
      </span>
    </span>
  )
}

export function toArabicDigits(n: number | string): string {
  const arabicIndic = '٠١٢٣٤٥٦٧٨٩'
  const easternArabic = '۰۱۲۳۴۵۶۷۸۹'

  return String(n)
    .replace(/[٠-٩]/g, (digit) => String(arabicIndic.indexOf(digit)))
    .replace(/[۰-۹]/g, (digit) => String(easternArabic.indexOf(digit)))
}
