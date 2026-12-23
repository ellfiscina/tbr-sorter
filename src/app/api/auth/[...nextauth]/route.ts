import NextAuth from "next-auth"
import GoogleProvider from "next-auth/providers/google";

import { upsertUser } from "@/lib/data";

import type { NextAuthOptions } from "next-auth"

// Who may sign in: a comma-separated list of Google addresses in
// ALLOWED_EMAILS. Left unset, any Google account can.
const allowedEmails = (process.env.ALLOWED_EMAILS ?? "")
  .split(",")
  .map((email) => email.trim().toLowerCase())
  .filter(Boolean);

export const authOptions: NextAuthOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
  ],
  callbacks: {
    async signIn({ profile }) {
      if (allowedEmails.length === 0) return true;
      // Google says whether it has checked the address; only checked ones count.
      const email = profile?.email?.toLowerCase();
      const verified = (profile as { email_verified?: boolean } | undefined)?.email_verified === true;
      return Boolean(email && verified && allowedEmails.includes(email));
    },
    async jwt({ token, account, profile }) {
      if (account && profile) {
        token.userId = await upsertUser(account, profile);
      }
      return token;
    },
    async session({ session, token }) {
      // Also checked here, so a session from before ALLOWED_EMAILS was set
      // stops working rather than lasting until it expires.
      const email = token.email?.toLowerCase();
      const allowed = allowedEmails.length === 0 || (email && allowedEmails.includes(email));
      if (session.user && token.userId && allowed) {
        session.user.id = token.userId as string;
      }
      return session;
    }
  },
}

const handler = NextAuth(authOptions);

export { handler as GET, handler as POST };