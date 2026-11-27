'use client';

interface AccessibleTakaProps {
  amount: number;
  className?: string;
  showDecimals?: boolean;
}

/**
 * Screen Reader & VoiceOver Accessible Taka Currency Renderer
 * Satisfies WCAG 2.2 SC 1.3.1 (Info and Relationships) and SC 4.1.2 (Name, Role, Value).
 * Hides raw Unicode '৳' from screen readers and announces localized "X টাকা".
 */
export default function AccessibleTaka({
  amount,
  className = '',
  showDecimals = false,
}: AccessibleTakaProps) {
  const isNegative = amount < 0;
  const absVal = Math.abs(amount);
  const formatted = showDecimals
    ? absVal.toFixed(2)
    : Math.round(absVal).toLocaleString('en-US');

  return (
    <span className={`inline-flex items-baseline font-mono-num ${className}`}>
      <span aria-hidden="true">{isNegative ? '-৳' : '৳'}</span>
      <span className="sr-only">
        {isNegative ? 'বকেয়া ' : ''}
        {formatted} টাকা
      </span>
      <span aria-hidden="true">{formatted}</span>
    </span>
  );
}
