import CredentialsProviderModule from 'next-auth/providers/credentials';
import bcrypt from 'bcryptjs';
import connectDB from '@/lib/mongodb';
import User from '@/models/User';

const CredentialsProvider = CredentialsProviderModule.default ?? CredentialsProviderModule;

export const authOptions = {
  providers: [
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        const email = credentials?.email?.toLowerCase().trim();
        const password = credentials?.password;
        if (!email || !password) return null;

        await connectDB();
        const user = await User.findOne({ email }).select('+password');
        if (!user?.password || user.isActive === false || !(await bcrypt.compare(password, user.password))) {
          return null;
        }

        return {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          role: user.role,
          accountSessionVersion: user.mobileSessionVersion ?? 0,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.accountSessionVersion = user.accountSessionVersion;
        return token;
      }

      if (typeof token.id !== 'string' || !/^[a-f0-9]{24}$/i.test(token.id)) return null;
      await connectDB();
      const currentUser = await User.findById(token.id).select('role isActive mobileSessionVersion').lean();
      if (!currentUser || currentUser.isActive === false || currentUser.role !== token.role ||
          (currentUser.mobileSessionVersion ?? 0) !== (token.accountSessionVersion ?? 0)) {
        return null;
      }

      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id;
        session.user.role = token.role;
      }
      return session;
    },
  },
  pages: { signIn: '/login', error: '/login' },
  session: { strategy: 'jwt' },
};
