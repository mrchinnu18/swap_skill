import { useState } from 'react';
import { Star } from 'lucide-react';

interface StarDisplayProps {
  average: number;
  count: number;
}

export function StarDisplay({ average, count }: StarDisplayProps) {
  if (count === 0) {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-[#8E96A5]">
        <Star className="h-3.5 w-3.5 text-white/20" />
        <span>NEW</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#FFD027] tabular-nums">
      <Star className="h-3.5 w-3.5 fill-[#FFD027] text-[#FFD027]" />
      <span>{average.toFixed(1)}</span>
      <span className="text-[#8E96A5]">({count})</span>
    </span>
  );
}

interface StarSelectorProps {
  value: number;
  onChange: (rating: number) => void;
}

export function StarSelector({ value, onChange }: StarSelectorProps) {
  const [hovered, setHovered] = useState<number>(0);
  const active = hovered || value;

  return (
    <div
      className="inline-flex items-center gap-1"
      role="radiogroup"
      aria-label="Select rating from 1 to 5 stars"
    >
      {[1, 2, 3, 4, 5].map((star) => {
        const isFilled = star <= active;
        return (
          <button
            key={star}
            type="button"
            role="radio"
            aria-checked={value === star}
            aria-label={`${star} ${star === 1 ? 'star' : 'stars'}`}
            onMouseEnter={() => setHovered(star)}
            onMouseLeave={() => setHovered(0)}
            onClick={() => onChange(star)}
            className="rounded-md p-1.5 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A36]"
          >
            <Star
              className={`h-7 w-7 transition-colors ${
                isFilled
                  ? 'fill-[#FFD027] text-[#FFD027]'
                  : 'text-white/20'
              }`}
            />
          </button>
        );
      })}
    </div>
  );
}
