import Link from 'next/link';
import { ArrowLeft, PawPrint } from 'lucide-react';
import AdoptionEnquiryForm from '@/components/AdoptionEnquiryForm';
import Footer from '@/components/Footer';
import Navbar from '@/components/Navbar';
import PublicSiteGate from '@/components/PublicSiteGate';
import Container from '@/components/ui/Container';

export const metadata = {
  title: 'Adoption Enquiry',
  description: 'Tell LAHIT what kind of rescued animal you hope to welcome. The team will contact you if a suitable companion becomes available.',
  alternates: { canonical: '/adoption/enquiry/' },
};

export default function AdoptionEnquiryPage() {
  return (
    <PublicSiteGate>
      <main className="public-page min-h-screen bg-base-200">
        <Navbar />
        <section className="pb-16 pt-28 sm:pb-20 sm:pt-36">
          <Container>
            <div className="mx-auto max-w-3xl">
              <Link href="/#adoption" className="inline-flex min-h-10 items-center gap-2 text-sm font-bold text-primary/65 hover:text-primary">
                <ArrowLeft className="h-4 w-4" /> Back to adoption
              </Link>
              <div className="mb-7 mt-6 text-center">
                <span className="badge badge-secondary badge-outline badge-lg mb-4 gap-2"><PawPrint className="h-4 w-4" /> Adoption</span>
                <h1 className="text-3xl font-black tracking-[-0.05em] text-primary sm:text-4xl">Tell us who you hope to welcome</h1>
                <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-primary/65 sm:text-base">
                  If you don’t see a suitable companion listed, share your preferences and the LAHIT team will contact you if one becomes available.
                </p>
              </div>
              <AdoptionEnquiryForm />
            </div>
          </Container>
        </section>
        <Footer />
      </main>
    </PublicSiteGate>
  );
}
