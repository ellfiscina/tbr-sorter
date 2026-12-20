import BookCover from './book-cover';

interface StackedCoverProps {
  cover?: string | null;
  inSeries?: boolean;
  // The cover's size in px; the second book adds a few px up and right.
  width: number;
  height: number;
  iconSize: number;
  rounded?: string;
}

// A book cover. A book that is part of a series shows a second book peeking
// out behind it, so the list needs no extra icon.
const StackedCover = ({ cover, inSeries, width, height, iconSize, rounded = 'rounded-md' }: StackedCoverProps) => {
  const peek = Math.max(4, Math.round(width / 10));

  return (
    <div
      className="relative flex-shrink-0"
      style={{ width: width + peek, height: height + peek, paddingTop: peek }}
      aria-hidden="true"
    >
      {inSeries && (
        <div
          className={`absolute top-0 ${rounded} bg-blush border border-primary/20`}
          style={{ left: peek, width, height }}
        />
      )}
      <div
        className={`relative ${rounded} flex items-center justify-center overflow-hidden shadow-sm bg-primary`}
        style={{ width, height }}
      >
        <BookCover cover={cover} width={width} height={height} iconSize={iconSize} />
      </div>
    </div>
  );
};

export default StackedCover;
