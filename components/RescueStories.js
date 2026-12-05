'use client';

import { useRef, useState, useEffect } from 'react';
import { motion, useInView } from 'framer-motion';
import { MapPin, Calendar, ArrowRight, Loader2, BookOpen } from 'lucide-react';
import Container from './ui/Container';
import Card from './ui/Card';
import Button from './ui/Button';
import Image from 'next/image';
import Link from 'next/link';
import { getClientJson } from '@/lib/client-fetch';
import { getRescueStoryExcerpt } from '@/lib/rescue-story-content';

function RescueCard({ story, index, featured = false }) {
  const isFeatured = featured;
  const [imgError, setImgError] = useState({ before: false, after: false });

  return (
    <motion.div
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-50px' }}
      transition={{ duration: 0.5, delay: index * 0.1 }}
    >
      <Card hover={false} className={`rescue-story-card h-full overflow-hidden group ${isFeatured ? 'lg:grid lg:grid-cols-[1.05fr_0.95fr]' : ''}`} padding="none">
        {/* Before/After Images */}
        <div className={`grid grid-cols-2 gap-2 bg-primary/[0.025] p-3 sm:p-4 ${isFeatured ? 'lg:gap-3 lg:p-5' : ''}`}>
          <div className={`relative aspect-square overflow-hidden rounded-xl ${isFeatured ? 'lg:aspect-[4/3]' : ''}`}>
            <div className="absolute top-2 left-2 z-10 rounded-full bg-primary/80 px-2 py-1 text-[0.6rem] font-black uppercase tracking-[0.1em] text-white backdrop-blur-sm">
              Before
            </div>
            {!imgError.before && story.beforeImage ? (
              <Image
                src={story.beforeImage}
                alt={`${story.name} before rescue`}
                fill
                sizes={isFeatured ? '(max-width: 1023px) 48vw, 42vw' : '(max-width: 639px) 48vw, (max-width: 1023px) 25vw, 28vw'}
                className="rescue-story-image object-cover"
                onError={() => setImgError(prev => ({ ...prev, before: true }))}
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-base-200 text-primary/40">
                <span className="text-xs font-semibold">Image unavailable</span>
              </div>
            )}
          </div>
          <div className={`relative aspect-square overflow-hidden rounded-xl ${isFeatured ? 'lg:aspect-[4/3]' : ''}`}>
            <div className="absolute top-2 left-2 z-10 rounded-full bg-primary px-2 py-1 text-[0.6rem] font-black uppercase tracking-[0.1em] text-white backdrop-blur-sm">
              After
            </div>
            {!imgError.after && story.afterImage ? (
              <Image
                src={story.afterImage}
                alt={`${story.name} after recovery`}
                fill
                sizes={isFeatured ? '(max-width: 1023px) 48vw, 42vw' : '(max-width: 639px) 48vw, (max-width: 1023px) 25vw, 28vw'}
                className="rescue-story-image object-cover"
                onError={() => setImgError(prev => ({ ...prev, after: true }))}
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-base-200 text-primary/40">
                <span className="text-xs font-semibold">Image unavailable</span>
              </div>
            )}
          </div>
        </div>

        {/* Content */}
        <div className={`${isFeatured ? 'lg:flex lg:flex-col lg:justify-center lg:p-8' : ''} p-5 sm:p-6`}>
          <span className="mb-3 inline-flex w-fit items-center rounded-full bg-secondary/10 px-3 py-1 text-[0.65rem] font-bold uppercase tracking-[0.12em] text-secondary">Rescue story</span>
          <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-primary/60 sm:text-sm">
            <span className="flex items-center gap-1">
              <MapPin className="h-4 w-4 shrink-0" />
              {story.location}
            </span>
            <span className="flex items-center gap-1">
              <Calendar className="h-4 w-4 shrink-0" />
              {story.date}
            </span>
          </div>

          <h3 className={`${isFeatured ? 'text-2xl sm:text-3xl lg:text-4xl' : 'text-xl sm:text-2xl'} mb-3 font-bold leading-tight tracking-[-0.035em] text-primary`}>
            {`${story.name}’s rescue and recovery`}
          </h3>
          <p className="mb-5 line-clamp-4 text-sm leading-6 text-primary/70 sm:text-base sm:leading-7">
            {getRescueStoryExcerpt(story.story)}
          </p>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-primary/10 pt-4">
            <span className="rounded-full border border-primary/20 px-3 py-1 text-xs font-semibold text-primary/75">
              {story.type}
            </span>
            <Link href={`/rescues/${story._id}`} className="group/story inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-primary/90">
              <span>Read full story</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover/story:translate-x-0.5" />
            </Link>
          </div>
        </div>
      </Card>
    </motion.div>
  );
}

export default function RescueStories() {
  const sectionRef = useRef(null);
  const isInView = useInView(sectionRef, { once: true, margin: '-100px' });
  const [rescues, setRescues] = useState([]);
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const hasRescues = rescues.length > 0;
  const hasPosts = posts.length > 0;

  useEffect(() => {
    let cancelled = false;

    async function fetchStories() {
      const [rescueResult, postResult] = await Promise.allSettled([
        getClientJson('/api/rescues?view=public-v2'),
        getClientJson('/api/blogs'),
      ]);

      if (cancelled) return;

      if (rescueResult.status === 'fulfilled' && rescueResult.value.success) {
        setRescues(rescueResult.value.data.slice(0, 2));
      } else {
        setError('Could not load rescue stories.');
      }

      if (postResult.status === 'fulfilled' && postResult.value.success) {
        setPosts(postResult.value.data.slice(0, 2));
      } else {
        setError((current) => current || 'Could not load field updates.');
      }

      setLoading(false);
    }

    fetchStories();
    return () => { cancelled = true; };
  }, []);

  const featuredUpdate = posts.length === 1;
  const onlyFieldUpdates = !loading && !hasRescues && hasPosts;

  if (!loading && !hasRescues && !hasPosts) {
    return (
      <section id="stories" className="bg-base-200 py-6 sm:py-8" ref={sectionRef}>
        <Container>
          <div className="flex flex-col gap-5 rounded-3xl border border-primary/10 bg-base-100 p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:px-8 sm:py-6">
            <div className="flex items-start gap-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent/20 text-primary">
                <BookOpen className="h-5 w-5" />
              </span>
              <div>
                <span className="text-[0.65rem] font-black uppercase tracking-[0.14em] text-secondary">LAHIT stories</span>
                <h2 className="mt-1 text-xl font-bold tracking-[-0.03em] text-primary sm:text-2xl">
                  {error ? 'Stories are unavailable right now.' : 'More stories are on the way.'}
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-primary/65">Follow our rescue work and recovery updates on Instagram.</p>
              </div>
            </div>
            <a
              href="https://www.instagram.com/lahitanimalwelfaregroup/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-primary-content transition-colors hover:bg-[#164a36]"
            >
              Follow LAHIT <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        </Container>
      </section>
    );
  }

  return (
    <section id="stories" className="section-padding bg-base-200" ref={sectionRef}>
      <Container>
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6 }}
          className="mb-8 text-center sm:mb-10"
        >
          <span className="badge badge-secondary badge-outline badge-lg mb-4">
            {onlyFieldUpdates ? 'LAHIT blog' : 'Success Stories'}
          </span>
          <h2 className="mb-4 text-[2rem] font-bold tracking-[-0.04em] text-primary sm:text-4xl lg:text-5xl">
            {onlyFieldUpdates ? 'From the LAHIT Blog' : 'Rescue & Community Stories'}
          </h2>
          <p className="mx-auto max-w-2xl text-base leading-relaxed text-primary/70 sm:text-lg">
            {onlyFieldUpdates
              ? 'Stories and updates from our rescue, recovery, and community work.'
              : 'Stories from our rescues, recovery work, medical care, feeding drives, and the community that makes it possible.'}
          </p>
        </motion.div>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : (
          <>
            {hasRescues && (
              <div className={`mb-8 grid gap-4 sm:mb-10 sm:gap-6 ${rescues.length === 1 ? 'mx-auto max-w-5xl grid-cols-1' : 'lg:grid-cols-2'}`}>
                {rescues.map((story, index) => (
                  <RescueCard key={story._id || index} story={story} index={index} featured={rescues.length === 1} />
                ))}
              </div>
            )}

          </>
        )}

        {posts.length > 0 && (
          <div className={hasRescues ? 'mt-10 border-t border-primary/10 pt-8 sm:mt-12 sm:pt-10' : 'mt-0'}>
            {hasRescues ? (
              <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <span className="badge badge-secondary badge-outline mb-3">LAHIT blog</span>
                  <h3 className="text-2xl font-bold tracking-[-0.04em] text-primary sm:text-3xl">Latest from the LAHIT Blog</h3>
                  <p className="mt-2 max-w-xl text-sm leading-relaxed text-primary/65">Stories and updates from our rescue and community work.</p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <Button href="/rescues" variant="outline" size="sm" icon={ArrowRight}>All rescue stories</Button>
                  <Button href="/blog" variant="primary" size="sm" icon={ArrowRight}>All blog posts</Button>
                </div>
              </div>
            ) : (
              <div className="mb-5 flex justify-center sm:justify-end">
                <Button href="/blog" variant="outline" size="sm" icon={ArrowRight}>All blog posts</Button>
              </div>
            )}
            <div className={`grid gap-5 ${featuredUpdate ? 'mx-auto max-w-5xl grid-cols-1' : 'md:grid-cols-2'}`}>
              {posts.map((post) => (
                <Link
                  key={post._id}
                  href={`/blog/${post.slug}`}
                  className={`group min-w-0 overflow-hidden rounded-3xl border border-primary/10 bg-base-100 shadow-[0_12px_32px_rgba(11,51,36,0.06)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_18px_42px_rgba(11,51,36,0.1)] ${featuredUpdate ? 'grid md:grid-cols-[0.9fr_1.1fr]' : ''}`}
                >
                  <div className={`relative bg-primary/5 ${featuredUpdate ? 'aspect-[16/10] md:aspect-auto md:min-h-[300px]' : 'aspect-[16/10]'}`}>
                    {post.coverImage ? (
                      <Image src={post.coverImage} alt={post.title} fill sizes={featuredUpdate ? '(max-width: 767px) 100vw, 40vw' : '(max-width: 767px) 100vw, 50vw'} className="object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
                    ) : (
                      <div className="flex h-full items-center justify-center"><BookOpen className="h-8 w-8 text-primary/25" /></div>
                    )}
                  </div>
                  <div className="flex min-w-0 flex-col justify-center p-5 sm:p-7 lg:p-8">
                    <span className="w-fit rounded-full bg-secondary/10 px-3 py-1 text-[0.65rem] font-black uppercase tracking-[0.1em] text-secondary">{post.category || 'General'}</span>
                    <h4 className="mt-3 text-xl font-bold leading-tight tracking-[-0.03em] text-primary sm:text-2xl">{post.title}</h4>
                    <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-primary/65 sm:text-base">{post.excerpt}</p>
                    <span className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-primary">Read update <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" /></span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}
      </Container>
    </section>
  );
}
