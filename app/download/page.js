import { Apple, ArrowRight, BookOpen, Download, HeartHandshake, House, Smartphone } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import Footer from '@/components/Footer';
import Navbar from '@/components/Navbar';
import Container from '@/components/ui/Container';
import productionAndroid from '@/lib/android-release.json';
import stagingAndroid from '@/lib/android-release.staging.json';
import styles from './download.module.css';

export const metadata = {
  title: 'Download LAHIT Connect',
  description: 'Get the official LAHIT Connect Android app or use LAHIT online on iPhone.',
  alternates: { canonical: '/download/' },
};

const previews = [
  { id: 'home', label: 'Home', icon: House, alt: 'LAHIT Connect home with the rescue shortcut and recent stories' },
  { id: 'stories', label: 'Stories', icon: BookOpen, alt: 'A published LAHIT story open in the app reader' },
  { id: 'rescue', label: 'Rescue', icon: HeartHandshake, alt: 'The rescue report form for an animal in need' },
];

function AppShowcase() {
  return (
    <fieldset className={styles.showcase}>
      <legend className={styles.srOnly}>Explore LAHIT Connect</legend>
      <div className={styles.phone}>
        <div className={styles.screen}>
          {previews.map(({ id, alt }, index) => (
            <Image
              key={id}
              src={`/images/download/${id}.webp`}
              alt={alt}
              fill
              sizes="(max-width: 420px) 52vw, 230px"
              className={styles.preview}
              preload={index === 0}
              unoptimized
            />
          ))}
        </div>
      </div>
      <div className={styles.switcher}>
        {previews.map(({ id, label, icon: Icon }, index) => (
          <label key={id} className={styles.choice}>
            <input type="radio" name="app-preview" value={id} defaultChecked={index === 0} />
            <span><Icon size={15} aria-hidden="true" />{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export default function DownloadPage() {
  const isStaging = process.env.LAHIT_MOBILE_STAGING === '1';
  const android = isStaging ? stagingAndroid : productionAndroid;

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
              <p>{isStaging
                ? `Staging version ${android.version} · Build ${android.build}`
                : 'Open the downloaded file to install or update LAHIT Connect.'}</p>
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
          <AppShowcase />
        </section>
      </Container>
      <Footer />
    </main>
  );
}
