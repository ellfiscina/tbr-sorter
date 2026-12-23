import { auth } from "@/lib/auth";
import { fetchBooks, fillMissingDetails } from "@/lib/data";

import AddBookModal from "./components/add-book-modal";
import BookDetailsModal from "./components/book-details-modal";
import CallToAction from "./components/call-to-action";
import Header from "./components/header";
import LoginOverlay from "./components/login-overlay";
import Notification from "./components/notification";
import ReadingQueue from "./components/reading-queue";

export default async function Home() {
  const session = await auth();
  // A session without a user id is one that isn't allowed in (ALLOWED_EMAILS).
  const signedIn = Boolean(session?.user?.id);

  const books = signedIn ? await fetchBooks() : [];
  if (signedIn) await fillMissingDetails(books);

  return (
    <div
      className={`flex min-h-screen items-center justify-center bg-cream font-sans p-4 ${
        !signedIn ? "pointer-events-none select-none" : ""
      }`}
    >
      <div className="w-full max-w-2xl lg:max-w-5xl">
        <div className="bg-white rounded-[1.75rem] shadow-xl overflow-clip">
          <Header email={signedIn ? session?.user.email ?? "" : ""} />

          {books.length > 0 ? <ReadingQueue books={books} /> : <CallToAction />}
        </div>
      </div>

      <AddBookModal />
      <BookDetailsModal books={books} />
      <Notification />

      {!signedIn && <LoginOverlay />}
    </div>
  );
}
