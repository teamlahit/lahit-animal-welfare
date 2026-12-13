import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import Container from '@/components/ui/Container';
import { PUBLIC_CONTACT_EMAIL } from '@/lib/site';

export const metadata = {
  title: 'Security and vulnerability reporting',
  description: 'Verify a LAHIT Connect download and report security concerns privately.',
  alternates: { canonical: '/security/' },
};

export default function SecurityPage() {
  return (
    <main className="public-page bg-[#f3f6ee] text-primary">
      <Navbar />
      <Container size="md" className="pb-16 pt-28 sm:pt-36">
        <h1 className="text-4xl font-black tracking-tight sm:text-5xl">Security</h1>
        <div className="mt-7 space-y-7 rounded-3xl border border-primary/10 bg-white p-6 leading-relaxed sm:p-9">
          <section className="space-y-2">
            <h2 className="text-xl font-black">Verify the app</h2>
            <p>Start at the <Link href="/download/" className="font-bold underline underline-offset-2">official download page</Link>. It lists the Android version and SHA-256 checksum. Keep Play Protect enabled. If you see a harmful-app warning or the checksum differs, pause and let us know.</p>
          </section>
          <section className="space-y-2">
            <h2 className="text-xl font-black">Report a vulnerability privately</h2>
            <p>Email <a href={`mailto:${PUBLIC_CONTACT_EMAIL}?subject=LAHIT%20security%20report`} className="break-all font-bold underline underline-offset-2">{PUBLIC_CONTACT_EMAIL}</a> with the affected page or app version, a description, and steps we can reproduce with a test account. Remove credentials, reset codes, and personal rescue details from attachments.</p>
            <p>Keep testing limited to accounts and data you control. Avoid disrupting services or accessing other people’s records. Give the team time to investigate before sharing details publicly.</p>
          </section>
          <section className="space-y-2">
            <h2 className="text-xl font-black">Personal information</h2>
            <p>For data access, correction, deletion, or a privacy concern, use the contact details in our <Link href="/privacy/" className="font-bold underline underline-offset-2">privacy policy</Link>.</p>
          </section>
        </div>
      </Container>
      <Footer />
    </main>
  );
}
