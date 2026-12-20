import { Layers } from 'lucide-react';

// A small mark after a title for books that are part of a series.
const SeriesMark = ({ className = 'w-3.5 h-3.5' }: { className?: string }) => (
  <span className="inline-flex shrink-0 text-gray-400" title="Part of a series">
    <Layers className={className} aria-hidden="true" />
    <span className="sr-only">Part of a series</span>
  </span>
);

export default SeriesMark;
