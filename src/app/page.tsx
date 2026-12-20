import { auth } from "@/lib/auth";
import { fetchBooks, fillMissingDetails } from "@/lib/data";

import AddBookModal from "./components/add-book-modal";
import BookDetailsModal from "./components/book-details-modal";
import BookList from "./components/book-list";
import CallToAction from "./components/call-to-action";
import Header from "./components/header";
import LoginOverlay from "./components/login-overlay";
import Notification from "./components/notification";
import UpNext from "./components/up-next";

export default async function Home() {
  const session = await auth();

  const books = session ? await fetchBooks() : [];
  if (session) await fillMissingDetails(books);

  return (
    <div
      className={`flex min-h-screen items-center justify-center bg-cream font-sans p-4 ${
        !session ? "pointer-events-none select-none" : ""
      }`}
    >
      <div className="w-full max-w-2xl">
        <div className="bg-white rounded-[2rem] shadow-2xl overflow-hidden border-[6px] border-accent">
          <Header email={session?.user.email ?? ""} />

          {books.length > 0 ? (
            <UpNext nextBook={books[0]} books={books} />
          ) : (
            <CallToAction />
          )}

          {books.length > 1 && (
            <div className="p-6 pt-0">
              <BookList initialBooks={books.slice(1)} />
            </div>
          )}
        </div>
      </div>

      <AddBookModal />
      <BookDetailsModal books={books} />
      <Notification />

      {!session && <LoginOverlay />}
    </div>
  );
}
