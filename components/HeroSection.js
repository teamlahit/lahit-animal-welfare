'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Heart, Phone } from 'lucide-react';
import Image from 'next/image';
import Container from './ui/Container';
import Button from './ui/Button';
import { getClientJson } from '@/lib/client-fetch';
import { siteAssetUrl } from '@/lib/site-assets';

const heroSlides = [
  {
    src: '/images/rescue-hero-v2.webp',
    alt: 'A LAHIT volunteer caring for a rescued dog in Uttarakhand',
  },
  {
    src: '/images/rescue-hero-v3.webp',
    alt: 'Volunteers caring for rescued dogs in Uttarakhand',
  },
  {
    src: '/images/rescue-hero-v5.webp',
    alt: 'A veterinarian examining a rescued dog during a clinic check-up',
  },
  {
    src: '/images/rescue-hero-v6.webp',
    alt: 'Veterinary staff providing medical treatment to a rescued animal',
  },
];

function findNextSlideIndex(slides, current, failedSources) {
  for (let offset = 1; offset < slides.length; offset += 1) {
    const index = (current + offset) % slides.length;
    if (!failedSources.has(slides[index].src)) return index;
  }
  return -1;
}

function HeroImage({ slide, isBundledHero, current, onLoad, onError, onFallback, useBundledFallback = false, decorative = false }) {
  const [usingBundledFallback, setUsingBundledFallback] = useState(useBundledFallback);
  const alt = decorative ? '' : slide.alt;

  function handleLoad(event) {
    const image = event.currentTarget;
    if (typeof image.decode !== 'function') {
      onLoad?.();
      return;
    }
    image.decode().then(() => onLoad?.()).catch(() => onLoad?.());
  }

  if (isBundledHero) {
    const baseName = slide.src.split('/').at(-1).replace('.webp', '');
    const fallback960 = `/images/responsive/${baseName}-960.webp`;
    const fallback1600 = `/images/responsive/${baseName}-1600.webp`;

    function handleBundledError(event) {
      if (!usingBundledFallback) {
        const fallback = window.matchMedia('(max-width: 767px)').matches ? fallback960 : fallback1600;
        setUsingBundledFallback(true);
        onFallback?.(slide.src);
        event.currentTarget.removeAttribute('srcset');
        event.currentTarget.src = fallback;
        return;
      }
      onError?.();
    }

    return (
      <picture>
        <source
          media="(max-width: 767px)"
          srcSet={usingBundledFallback ? fallback960 : siteAssetUrl(slide.src, 960)}
        />
        <img
          src={usingBundledFallback ? fallback1600 : siteAssetUrl(slide.src, 1600)}
          alt={alt}
          fetchPriority={current ? 'high' : 'low'}
          decoding="async"
          onLoad={handleLoad}
          onError={handleBundledError}
          className="absolute inset-0 h-full w-full object-cover object-[72%_center] sm:object-[68%_center]"
        />
      </picture>
    );
  }

  return (
    <Image
      src={siteAssetUrl(slide.src)}
      alt={alt}
      fill
      fetchPriority={current ? 'high' : 'low'}
      loading="eager"
      unoptimized={!slide.src.startsWith('https://res.cloudinary.com/')}
      sizes="100vw"
      onLoad={handleLoad}
      onError={onError}
      className="object-cover object-[72%_center] sm:object-[68%_center]"
    />
  );
}

export default function HeroSection() {
  const [stats, setStats] = useState({ animalsRescued: 0, volunteers: 0 });
  const [slides, setSlides] = useState(heroSlides);
  const [current, setCurrent] = useState(0);
  const [outgoingSlide, setOutgoingSlide] = useState(null);
  const [failedSources, setFailedSources] = useState(() => new Set());
  const [fallbackSources, setFallbackSources] = useState(() => new Set());
  const currentRef = useRef(0);
  const pendingAdvanceRef = useRef(false);
  const loadedSourcesRef = useRef(new Set());
  const failedSourcesRef = useRef(new Set());

  const nextIndex = useMemo(
    () => findNextSlideIndex(slides, current, failedSources),
    [slides, current, failedSources],
  );
  const nextSlide = nextIndex >= 0 ? slides[nextIndex] : null;
  const slide = slides[current];

  const advanceIfReady = useCallback(() => {
    const activeIndex = currentRef.current;
    const targetIndex = findNextSlideIndex(slides, activeIndex, failedSourcesRef.current);
    if (targetIndex < 0 || !loadedSourcesRef.current.has(slides[targetIndex].src)) return false;

    pendingAdvanceRef.current = false;
    currentRef.current = targetIndex;
    setOutgoingSlide(slides[activeIndex]);
    setCurrent(targetIndex);
    return true;
  }, [slides]);

  useEffect(() => {
    getClientJson('/api/stats')
      .then((data) => { if (data.success) setStats(data.data); })
      .catch(() => {});

    getClientJson('/api/media/homepage')
      .then((data) => {
        if (data.success && (data.data.heroConfigured || data.data.hero.length > 0)) {
          currentRef.current = 0;
          pendingAdvanceRef.current = false;
          setOutgoingSlide(null);
          setSlides(data.data.hero.map((item) => ({
            src: item.url,
            alt: item.alt || 'LAHIT animal rescue',
          })));
          setCurrent(0);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (slides.length < 2) return undefined;
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mql.matches) return;
    const id = window.setTimeout(() => {
      pendingAdvanceRef.current = true;
      advanceIfReady();
    }, 6000);
    return () => window.clearTimeout(id);
  }, [advanceIfReady, current, slides.length]);

  function markLoaded(src) {
    loadedSourcesRef.current.add(src);
    if (pendingAdvanceRef.current) advanceIfReady();
  }

  function markFailed(src) {
    failedSourcesRef.current.add(src);
    setFailedSources((failed) => {
      if (failed.has(src)) return failed;
      const next = new Set(failed);
      next.add(src);
      return next;
    });
    if (slides[currentRef.current]?.src === src) pendingAdvanceRef.current = true;
    if (pendingAdvanceRef.current) advanceIfReady();
  }

  function markBundledFallback(src) {
    setFallbackSources((fallbacks) => {
      if (fallbacks.has(src)) return fallbacks;
      const next = new Set(fallbacks);
      next.add(src);
      return next;
    });
  }

  const isBundledHero = (src) => /^\/images\/rescue-hero-v[2356]\.webp$/.test(src || '');
  const heroStats = [
    { value: `${Number(stats.animalsRescued || 0).toLocaleString()}+`, label: 'lives rescued' },
    { value: `${Number(stats.volunteers || 0).toLocaleString()}+`, label: 'active volunteers' },
  ];
  const visualSlides = [];
  if (slide && !failedSources.has(slide.src)) visualSlides.push({ slide, role: 'active' });
  if (outgoingSlide && outgoingSlide.src !== slide?.src && !failedSources.has(outgoingSlide.src)) {
    visualSlides.push({ slide: outgoingSlide, role: 'outgoing' });
  }
  if (
    nextSlide &&
    nextSlide.src !== slide?.src &&
    nextSlide.src !== outgoingSlide?.src &&
    !failedSources.has(nextSlide.src)
  ) {
    visualSlides.push({ slide: nextSlide, role: 'preload' });
  }

  return (
    <section id="home" className="relative h-[100dvh] min-h-0 max-h-[100dvh] overflow-hidden bg-primary text-white">
      <div className="absolute inset-0">
        {visualSlides.map(({ slide: visualSlide, role }) => (
          <motion.div
            key={visualSlide.src}
            className={`absolute inset-0 ${role === 'preload' ? 'pointer-events-none' : ''}`}
            style={{ zIndex: role === 'active' ? 2 : role === 'outgoing' ? 1 : 0 }}
            initial={false}
            animate={{ opacity: role === 'preload' || role === 'outgoing' ? 0 : 1 }}
            transition={{ duration: role === 'preload' ? 0 : 0.45, ease: 'easeOut' }}
            onAnimationComplete={role === 'outgoing' ? () => {
              setOutgoingSlide((previous) => previous?.src === visualSlide.src ? null : previous);
            } : undefined}
            aria-hidden={role !== 'active'}
          >
            <HeroImage
              slide={visualSlide}
              isBundledHero={isBundledHero(visualSlide.src)}
              current={role === 'active'}
              useBundledFallback={fallbackSources.has(visualSlide.src)}
              onLoad={() => markLoaded(visualSlide.src)}
              onFallback={markBundledFallback}
              onError={() => markFailed(visualSlide.src)}
              decorative={role !== 'active'}
            />
          </motion.div>
        ))}
      </div>
      <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(4,28,19,0.48)_0%,rgba(4,28,19,0.435)_38%,rgba(4,28,19,0.12)_72%,rgba(4,28,19,0.06)_100%)]" />
      <div className="absolute inset-0 bg-[linear-gradient(0deg,rgba(4,28,19,0.45)_0%,transparent_40%)]" />
      <div className="absolute inset-0 opacity-[0.06] [background-image:radial-gradient(#fff_0.7px,transparent_0.7px)] [background-size:7px_7px]" />
      <div className="hero-grid pointer-events-none absolute inset-0" />

      <Container className="hero-viewport-container relative z-10 flex h-full min-h-0 flex-col pt-28 pb-24 sm:pt-36 lg:pt-44 lg:pb-5">
        <div className="hero-main-content my-auto max-w-4xl py-8 sm:pb-16 lg:pb-24">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55 }}
            className="eyebrow mb-5 text-accent sm:mb-7"
          >
            Animal rescue » Uttarakhand
          </motion.div>

          <motion.h1
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.2, delay: 0.08 }}
            aria-label="Every life deserves a rescue."
            className="display-title hero-display-title max-w-4xl uppercase text-[3.15rem] min-[380px]:text-[3.55rem] sm:text-[5.7rem]"
          >
            {['Every life', 'deserves', 'a rescue.'].map((line, index) => (
              <span key={line} className="hero-title-line">
                <motion.span
                  initial={{ y: '110%', opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ duration: 0.75, delay: 0.16 + index * 0.11, ease: [0.22, 1, 0.36, 1] }}
                  className={index === 1 ? 'block text-accent' : 'block'}
                  aria-hidden="true"
                >
                  {line}
                </motion.span>
              </span>
            ))}
          </motion.h1>

          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.25 }}
            className="mt-6 flex max-w-3xl flex-col gap-5 border-t border-white/25 pt-5 sm:mt-8 sm:gap-7 sm:pt-7 lg:flex-row lg:items-end lg:justify-between"
          >
            <p className="max-w-xl text-sm leading-relaxed text-white/78 sm:text-lg">
              LAHIT brings emergency rescue, treatment, feeding and adoption together—so animals in distress get a real second chance.
            </p>
            <div className="grid shrink-0 grid-cols-2 gap-2 sm:flex sm:gap-3">
              <Button href="#emergency" variant="accent" size="lg" icon={Phone}>
                <span className="sm:hidden">Report</span><span className="hidden sm:inline">Report a rescue</span>
              </Button>
              <Button href="#donate" variant="accent" size="lg" icon={Heart}>
                Donate now
              </Button>
            </div>
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.45 }}
          className="hero-impact-stats mt-12 border-t border-white/20 pt-5 sm:mt-16 sm:pt-6 lg:absolute lg:inset-x-10 lg:bottom-5 lg:mt-0"
        >
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <span className="eyebrow text-[0.64rem] text-white/55">Our impact</span>
          <div className="grid grid-cols-2 gap-5 sm:min-w-[24rem] sm:gap-8">
              {heroStats.map((stat) => (
                <div key={stat.label} className="flex items-baseline gap-2 border-l border-white/20 pl-4 first:border-l-0 first:pl-0">
                  <p className="text-xl font-black tracking-[-0.06em] text-accent sm:text-3xl">{stat.value}</p>
                  <p className="text-[0.56rem] font-semibold uppercase leading-tight tracking-[0.08em] text-white/55 sm:max-w-20 sm:text-xs">{stat.label}</p>
                </div>
              ))}
            </div>
          </div>
        </motion.div>
      </Container>
    </section>
  );
}
