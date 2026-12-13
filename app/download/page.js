import { Apple, ArrowRight, Download, Smartphone } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import Footer from '@/components/Footer';
import Navbar from '@/components/Navbar';
import Container from '@/components/ui/Container';
import android from '@/lib/android-release.json';
import styles from './download.module.css';

export const metadata = {
  title: 'Download LAHIT Connect',
  description: 'Get the official LAHIT Connect Android app or use LAHIT online on iPhone.',
  alternates: { canonical: '/download/' },
};

export default function DownloadPage() {
  return (
    <main className="public-page bg-[#f3f6ee] text-primary">
      <Navbar />
      <Container size="lg" className="pb-12 pt-24 sm:pb-20 sm:pt-32">
        <section className={styles.launch} aria-labelledby="download-title">
          <div className={styles.content}>
            <h1 id="download-title" className={styles.title}>Get LAHIT <span>Connect</span></h1>
            <p className={styles.intro}>Report an animal in need, find a pet to adopt, or volunteer with LAHIT.</p>
            <div className={styles.android}>
              <a href={android.url} className={styles.download}>
                <Smartphone size={21} aria-hidden="true" />
                <span>Download for Android</span>
                <Download size={21} aria-hidden="true" />
              </a>
              <p>Open the downloaded file to install or update LAHIT Connect.</p>
            </div>
            <Link href="/" className={styles.iphone}>
              <Apple size={21} aria-hidden="true" />
              <span>
                <strong>iPhone</strong>
                <span>Use LAHIT in your browser</span>
              </span>
              <ArrowRight size={20} aria-hidden="true" />
            </Link>
          </div>
          <div className={styles.art}>
            <Image
              src="/images/responsive/rescue-hero-v2-960.webp"
              alt="A volunteer comforting a dog on a hillside"
              fill
              sizes="(max-width: 767px) 100vw, 600px"
              className={styles.photo}
              preload
              unoptimized
            />
          </div>
        </section>
      </Container>
      <Footer />
    </main>
  );
}
