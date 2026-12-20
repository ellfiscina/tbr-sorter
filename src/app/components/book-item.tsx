'use client';

import { useEffect, useRef } from "react";

import { GripVertical, Trash2 } from "lucide-react";
import { useDrag, useDrop } from "react-dnd";
import { getEmptyImage } from "react-dnd-html5-backend";

import { useBookDetails } from "@/contexts/book-details-context";
import { useNotification } from "@/contexts/notification-context";
import { removeBook } from "@/lib/actions";
import { colors } from "@/lib/theme";
import { Book } from "@/lib/types";

import BookCover from "./book-cover";
import { BookDragItem } from "./book-drag-layer";
import SeriesMark from "./series-mark";

import type { Identifier } from 'dnd-core';

interface BookItemProps {
  book: Book;
  index: number;
  totalBooks: number;
  moveBook: (dragIndex: number, hoverIndex: number) => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  // False while the list is sorted for display: dragging would save that order.
  canDrag: boolean;
}

const BookItem = ({ book, index, totalBooks, moveBook, onDragStart, onDragEnd, canDrag } : BookItemProps) => {
  const ref = useRef<HTMLDivElement>(null);
  const dragRef = useRef<HTMLDivElement>(null);

  const { showNotification } = useNotification();
  const { openDetails } = useBookDetails();

  const handleDeleteBook = (id: string) => {
    removeBook(id);
    showNotification('Book removed', 'success');
  }

  const [{ handlerId }, drop] = useDrop<
  BookDragItem,
  void,
  { handlerId: Identifier | null }
>({
  accept: 'book',

  collect(monitor) {
    return {
      handlerId: monitor.getHandlerId(),
    };
  },

  hover(item, monitor) {
    if (!ref.current) {
      return;
    }

    const dragIndex = item.index;
    const hoverIndex = index;

    if (dragIndex === hoverIndex) {
      return;
    }

    // Where the row really sits, ignoring the slide it may still be playing
    // (see useSlideOnReorder): measuring mid-slide swaps the wrong rows when
    // the finger moves fast.
    const hoverBoundingRect = ref.current.getBoundingClientRect();
    const slideOffset = new DOMMatrixReadOnly(getComputedStyle(ref.current).transform).m42;
    const hoverTop = hoverBoundingRect.top - slideOffset;
    const hoverMiddleY = hoverBoundingRect.height / 2;

    const clientOffset = monitor.getClientOffset();
    if (!clientOffset) return;

    const hoverClientY = clientOffset.y - hoverTop;

    if (dragIndex < hoverIndex && hoverClientY < hoverMiddleY) {
      return;
    }

    if (dragIndex > hoverIndex && hoverClientY > hoverMiddleY) {
      return;
    }

    moveBook(dragIndex, hoverIndex);
    item.index = hoverIndex;
  },
});

  const [{ isDragging }, drag, preview] = useDrag({
    type: 'book',
    canDrag,
    item: (): BookDragItem => {
      onDragStart();
      // A short buzz on phones that support it (not iPhones), to signal that
      // the hold turned into a drag.
      navigator.vibrate?.(15);
      const rect = ref.current?.getBoundingClientRect();
      return {
        id: book.id,
        index,
        book,
        rect: {
          left: rect?.left ?? 0,
          top: rect?.top ?? 0,
          width: rect?.width ?? 0,
          height: rect?.height ?? 0,
        },
      };
    },
    end: () => onDragEnd(),
    // By id: the row keeps showing as the placeholder while it moves through
    // the list.
    isDragging: (monitor) => monitor.getItem()?.id === book.id,
    collect: (monitor) => ({
      isDragging: monitor.isDragging(),
    }),
  });

  // The lifted card (BookDragLayer) replaces the browser's ghost image.
  useEffect(() => {
    preview(getEmptyImage(), { captureDraggingState: true });
  }, [preview]);

  drop(ref);
  drag(dragRef);

  return (
    <div
      ref={ref}
      data-handler-id={handlerId}
      data-book-id={book.id}
      style={{ touchAction: isDragging ? 'none' : 'pan-y' }}
      className={`rounded-2xl mb-3 flex items-center p-4 transition-[box-shadow,background-color] focus-within:ring-2 focus-within:ring-primary ${
        isDragging
          ? // Placeholder: where the book will land. Content kept (invisible) for the height.
            'bg-accent/10 outline-2 outline-dashed outline-accent shadow-none [&>*]:invisible'
          : 'bg-white shadow-md hover:shadow-lg'
      }`}
      role="listitem"
      aria-label={`${book.title} by ${book.author}, position ${index + 1} of ${totalBooks}`}
    >
      {/* Hidden, not removed, while sorted: react-dnd stays attached to this
          element, and a re-created handle would no longer drag. */}
      <div
        ref={dragRef}
        className={`mr-3 p-3 md:p-1.5 rounded-xl bg-blush/25 cursor-grab active:cursor-grabbing active:scale-90 active:bg-blush/60 transition-transform touch-none ${canDrag ? '' : 'hidden'}`}
        aria-label="Drag to reorder"
        aria-hidden={!canDrag}
        role="img"
      >
        <GripVertical
          className="w-5 h-5"
          aria-hidden="true"
          style={{ color: index > 0 ? colors.primary.main : colors.coral.main }}
        />
      </div>

      <button
        type="button"
        onClick={() => openDetails(book.id)}
        className="cursor-pointer flex flex-1 min-w-0 items-center text-left rounded-lg focus:outline-none"
        aria-label={`Show details for ${book.title} by ${book.author}${book.in_series ? ', part of a series' : ''}`}
      >
        <div
          className="w-12 h-16 rounded-lg mr-3 flex items-center justify-center flex-shrink-0 overflow-hidden shadow-sm bg-primary"
          aria-hidden="true"
        >
          <BookCover cover={book.cover} width={48} height={64} iconSize={6} />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-gray-900 truncate">{book.title}</span>
            {book.in_series && <SeriesMark />}
          </div>
          <div className="text-sm text-gray-500 truncate">{book.author}</div>
        </div>
      </button>

      <button
        onClick={() => handleDeleteBook(book.id)}
        className="ml-3 p-2 -mr-1 rounded-full hover:bg-red-50 active:bg-red-100 transition-colors focus:outline-none focus:ring-2 focus:ring-secondary"
        aria-label={`Delete ${book.title} by ${book.author} from reading list`}
      >
        <Trash2 className="w-5 h-5 text-secondary" aria-hidden="true" />
      </button>
    </div>
  );
}

export default BookItem;