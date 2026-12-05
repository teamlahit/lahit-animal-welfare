'use client';

import { useRef, useEffect, useState } from 'react';
import { motion, useInView } from 'framer-motion';
import { MapPin, Navigation } from 'lucide-react';
import Container from './ui/Container';
import dynamic from 'next/dynamic';
import { getClientJson } from '@/lib/client-fetch';

function isPublicRescueLocation(location) {
  const name = String(location?.name || '').trim();
  if (!name || /^new rescue point(?:\s+\d+)?$/i.test(name)) return false;

  const [latitude, longitude] = Array.isArray(location.coordinates)
    ? location.coordinates.map(Number)
    : [];
  if (
    !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
    !Number.isFinite(longitude) || longitude < -180 || longitude > 180 ||
    (latitude === 0 && longitude === 0)
  ) return false;

  if (location.isBase === true) return true;
  const animalsHelped = Number(location.animalsHelped);
  return Number.isInteger(animalsHelped) && animalsHelped > 0;
}

const RescueLocationMap = dynamic(() => import('./RescueLocationMap'), {
  ssr: false,
  loading: () => <p role="status" className="p-6 text-center">Loading map…</p>,
});

export default function RescueMap() {
  const sectionRef = useRef(null);
  const isInView = useInView(sectionRef, { once: true, margin: '-100px' });
  const [locations, setLocations] = useState([]);
  const [showMap, setShowMap] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchSettings() {
      try {
        const data = await getClientJson('/api/settings');
        if (data.success) {
          setLocations((data.data.rescueLocations || []).filter(isPublicRescueLocation));
        }
      } catch (error) {
        console.error('Error fetching settings:', error);
      } finally {
        setLoading(false);
      }
    }
    fetchSettings();
  }, []);

  if (loading || locations.length === 0) return null;

  return (
    <section className="section-padding bg-white" ref={sectionRef}>
      <Container>
        {/* Section Header */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6 }}
          className="text-center mb-12"
        >
          <span className="inline-flex items-center gap-2 px-4 py-2 bg-[#164020]/10 text-[#164020] rounded-full text-sm font-medium mb-4">
            <Navigation className="w-4 h-4" />
            Our Reach
          </span>
          <h2 className="mb-4 text-[2rem] font-bold tracking-[-0.04em] text-primary sm:text-4xl lg:text-5xl">
            Rescue Locations
          </h2>
          <p className="text-lg text-[#401E01]/70 max-w-2xl mx-auto">
            LAHIT locations added by the team are shown here.
          </p>
        </motion.div>

        {showMap ? (
          <div className="relative h-[380px] overflow-hidden rounded-[1.5rem] shadow-xl sm:h-[500px] sm:rounded-3xl">
            <RescueLocationMap locations={locations} />
          </div>
        ) : (
          <div className="text-center">
            <button type="button" className="btn btn-primary" onClick={() => setShowMap(true)}>
              Show rescue map
            </button>
          </div>
        )}

        {/* Location Cards */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6, delay: 0.4 }}
          className="mobile-scroll-row mt-6 flex gap-3 sm:mt-8 sm:grid sm:grid-cols-2 sm:gap-4 lg:grid-cols-5"
        >
          {locations.map((location, index) => (
            <motion.div
              key={location.id || index}
              initial={{ opacity: 0, y: 20 }}
              animate={isInView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.3, delay: 0.5 + index * 0.1 }}
              className="min-w-[75vw] snap-start cursor-pointer rounded-xl bg-base-200 p-4 transition-colors hover:bg-primary/10 sm:min-w-0"
            >
              <div className="flex items-start gap-2">
                <MapPin className="w-5 h-5 text-[#164020] flex-shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-semibold text-[#401E01] text-sm mb-1">
                    {location.name}
                  </h4>
                  <p className="text-xs text-[#401E01]/60">
                    {location.isBase ? 'LAHIT base' : `${location.animalsHelped}+ animals helped`}
                  </p>
                </div>
              </div>
            </motion.div>
          ))}
        </motion.div>
      </Container>
    </section>
  );
}
