import { Apple, ArrowRight, Download, ShieldCheck, Smartphone } from 'lucide-react';
import Image from 'next/image';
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
      <Container size="xl" className="pb-14 pt-28 sm:pb-20 sm:pt-36">
        <div className="grid gap-8 lg:grid-cols-[1.25fr_0.75fr] lg:items-stretch lg:gap-12">
          <div className="flex flex-col justify-center">
            <h1 className="text-balance text-4xl font-black leading-none tracking-[-0.05em] sm:text-6xl">Get LAHIT Connect</h1>
            <p className="mt-4 max-w-xl text-pretty text-base leading-relaxed text-primary/80 sm:text-lg">Report an animal in need, explore adoption, and stay in touch with the LAHIT rescue team.</p>

            <div className="mt-7 grid gap-3 sm:grid-cols-2">
              <section className="flex flex-col rounded-3xl border border-primary/10 bg-white p-5 sm:p-6" aria-labelledby="android-title">
                <Smartphone className="mb-4 h-6 w-6" aria-hidden="true" />
                <h2 id="android-title" className="text-2xl font-black tracking-tight">Android</h2>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-primary/75">Android 7.0 or later. Version {android.version} · {android.sizeMiB} MiB.</p>
                <a href={android.url} className="mt-4 flex min-h-12 items-center justify-between gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-bold text-white hover:bg-[#164a36] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">
                  Download signed APK <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                </a>
              </section>
              <section className="flex flex-col rounded-3xl border border-primary/10 bg-white p-5 sm:p-6" aria-labelledby="iphone-title">
                <Apple className="mb-4 h-6 w-6" aria-hidden="true" />
                <h2 id="iphone-title" className="text-2xl font-black tracking-tight">iPhone</h2>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-primary/75">Use LAHIT’s rescue, adoption, and volunteer services in your browser. The iPhone app is pending release.</p>
                <Link href="/" className="mt-4 flex min-h-12 items-center justify-between gap-2 rounded-xl border border-primary/20 px-4 py-3 text-sm font-bold hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">
                  Use LAHIT on the web <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </Link>
              </section>
            </div>

            <details className="mt-4 rounded-2xl border border-primary/15 bg-white/70 p-4 text-sm">
              <summary className="flex min-h-7 cursor-pointer list-none items-center gap-2 font-bold [&::-webkit-details-marker]:hidden">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" /> Install safely and verify the file
              </summary>
              <p className="mt-3 leading-relaxed text-primary/80">Open the downloaded APK. Android may ask you to allow your browser to install it. Keep Play Protect enabled. If Android identifies the file as harmful, stop the installation and <Link href="/security/" className="font-bold underline underline-offset-2">contact LAHIT</Link>.</p>
              <p className="mt-3 font-bold">SHA-256 checksum · build {android.build}</p>
              <code className="mt-1 block break-all rounded-lg bg-primary/5 p-2 text-xs">{android.sha256}</code>
              <Link href="/privacy/" className="mt-3 inline-flex min-h-10 items-center font-bold underline underline-offset-2">App privacy policy</Link>
            </details>
          </div>

          <div className="relative isolate hidden min-h-[32rem] items-center justify-center overflow-hidden rounded-[2rem] bg-[#0a271d] p-7 sm:flex lg:min-h-full">
            <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_left,#315f43,transparent_65%)]" />
            <Image src="/images/responsive/lahit-connect-screen.webp" alt="LAHIT Connect home screen with the rescue report action and links for adoption, volunteering, and donations" width={560} height={1244} sizes="280px" className="h-auto w-full max-w-[16.5rem] rounded-[1.7rem] border-[5px] border-[#304d40] shadow-2xl" unoptimized />
          </div>
        </div>
      </Container>
      <Footer />
    </main>
  );
}
