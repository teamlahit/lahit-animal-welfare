import { Apple, ArrowRight, Download, Smartphone } from 'lucide-react';
import Link from 'next/link';
import Footer from '@/components/Footer';
import Navbar from '@/components/Navbar';
import Container from '@/components/ui/Container';
import android from '@/lib/android-release.json';

export const metadata = {
  title: 'Download LAHIT Connect',
  description: 'Get the official LAHIT Connect Android app or use LAHIT online on iPhone.',
  alternates: { canonical: '/download/' },
};

export default function DownloadPage() {
  return (
    <main className="public-page bg-[#f3f6ee] text-primary">
      <Navbar />
      <Container size="md" className="pb-16 pt-28 sm:pb-24 sm:pt-36">
        <header className="text-center">
          <h1 className="text-balance text-4xl font-black leading-none tracking-[-0.05em] sm:text-5xl">Get LAHIT Connect</h1>
          <p className="mx-auto mt-4 max-w-sm text-pretty text-base leading-relaxed text-primary/80">Report an animal in need, find a pet to adopt, or volunteer with LAHIT.</p>
        </header>

        <div className="mt-8 grid gap-3 sm:grid-cols-2 sm:gap-4">
          <section className="flex flex-col rounded-3xl border border-primary/10 bg-white p-5 sm:p-6" aria-labelledby="android-title">
            <div className="flex items-center gap-3">
              <Smartphone className="h-6 w-6" aria-hidden="true" />
              <h2 id="android-title" className="text-xl font-black tracking-tight">Android</h2>
            </div>
            <p className="mt-3 flex-1 text-sm leading-relaxed text-primary/80">Open the downloaded file and follow the prompts to install.</p>
            <a href={android.url} className="mt-4 flex min-h-12 items-center justify-between gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-bold text-white hover:bg-[#164a36] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">
              Download for Android <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            </a>
          </section>
          <section className="flex flex-col rounded-3xl border border-primary/10 bg-white p-5 sm:p-6" aria-labelledby="iphone-title">
            <div className="flex items-center gap-3">
              <Apple className="h-6 w-6" aria-hidden="true" />
              <h2 id="iphone-title" className="text-xl font-black tracking-tight">iPhone</h2>
            </div>
            <p className="mt-3 flex-1 text-sm leading-relaxed text-primary/80">Use LAHIT in your browser on iPhone.</p>
            <Link href="/" className="mt-4 flex min-h-12 items-center justify-between gap-2 rounded-xl border border-primary/20 px-4 py-3 text-sm font-bold hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">
              Continue to the website <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>
          </section>
        </div>
      </Container>
      <Footer />
    </main>
  );
}
