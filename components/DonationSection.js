'use client';

import { useRef, useState, useEffect } from 'react';
import { motion, useInView } from 'framer-motion';
import { 
  Check, 
  Copy,
  Wallet,
  Building2,
  Loader2,
  HeartHandshake,
} from 'lucide-react';
import { getClientJson } from '@/lib/client-fetch';
import Container from './ui/Container';
import Card from './ui/Card';

const donationTiers = [
  {
    id: 'daily-care',
    amount: 250,
    title: 'Daily Care',
    description: 'A suggested contribution toward food and essential supplies.',
  },
  {
    id: 'medicine-support',
    amount: 500,
    title: 'Medicine Support',
    description: 'A suggested contribution toward medicines and treatment needs.',
  },
  {
    id: 'rescue-support',
    amount: 1000,
    title: 'Rescue Support',
    description: 'A suggested contribution toward helping an animal in distress.',
  },
  {
    id: 'recovery-support',
    amount: 2500,
    title: 'Recovery Support',
    description: 'A suggested contribution toward ongoing care and recovery.',
  },
];

export default function DonationSection() {
  const sectionRef = useRef(null);
  const isInView = useInView(sectionRef, { once: true, margin: '-100px' });
  const [copiedText, setCopiedText] = useState(null);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchSettings() {
      try {
        const data = await getClientJson('/api/settings');
        if (data.success) {
          setSettings(data.data);
        }
      } catch (error) {
        console.error('Error fetching settings:', error);
      } finally {
        setLoading(false);
      }
    }
    fetchSettings();
  }, []);

  const upiId = settings?.upiId && settings.upiId !== 'lahit@upi' ? settings.upiId : '';
  const bankDetails = {
    accountName: settings?.bankAccountName || '',
    accountNumber: settings?.bankAccountNumber || '',
    ifscCode: settings?.bankIfscCode || '',
    bankName: settings?.bankName || '',
    branch: settings?.bankBranch || '',
  };
  const bankConfigured = Boolean(bankDetails.accountNumber && bankDetails.ifscCode);

  const handleCopy = (text, label) => {
    navigator.clipboard.writeText(text);
    setCopiedText(label);
    setTimeout(() => setCopiedText(null), 2000);
  };

  return (
    <section id="donate" className="section-padding bg-base-100" ref={sectionRef}>
      <Container>
        {/* Section Header */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6 }}
          className="text-center mb-10 sm:mb-16"
        >
          <span className="badge badge-secondary badge-outline badge-lg mb-4">
            Support Our Cause
          </span>
          <h2 className="mb-4 text-[2rem] font-bold tracking-[-0.04em] text-primary sm:text-4xl lg:text-5xl">
            Make a Donation
          </h2>
          <p className="text-lg text-primary/70 max-w-2xl mx-auto">
            Your contribution directly helps us rescue, treat, and care for animals in need. 
            Every donation, no matter the size, makes a difference.
          </p>
        </motion.div>

        {/* Suggested Donation Tiers */}
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : (
          <>
            <div className="mb-10 grid grid-cols-2 gap-3 sm:mb-16 sm:gap-6 lg:grid-cols-4">
              {donationTiers.map((tier, index) => (
                <motion.div
                  key={tier.id}
                  initial={{ opacity: 0, y: 40 }}
                  animate={isInView ? { opacity: 1, y: 0 } : {}}
                  transition={{ duration: 0.5, delay: index * 0.1 }}
                >
                  <Card className="h-full text-center !p-4 sm:!p-7" padding="xl">
                    <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 sm:mb-4 sm:h-14 sm:w-14 sm:rounded-2xl">
                      <HeartHandshake className="h-5 w-5 text-primary sm:h-7 sm:w-7" />
                    </div>
                    <p className="mb-1 text-xs text-primary/60">Suggested contribution</p>
                    <p className="mb-3 text-2xl font-bold text-primary sm:text-3xl">
                      ₹{tier.amount.toLocaleString('en-IN')}
                    </p>
                    <h3 className="mb-2 text-sm font-bold text-primary sm:text-base">
                      {tier.title}
                    </h3>
                    <p className="text-xs text-primary/70 sm:text-sm">
                      {tier.description}
                    </p>
                  </Card>
                </motion.div>
              ))}
            </div>

            {/* Payment Methods */}
            <motion.div
              initial={{ opacity: 0, y: 40 }}
              animate={isInView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.6, delay: 0.4 }}
              className="grid gap-5 md:grid-cols-2 md:gap-8"
            >
              {/* UPI Payment */}
              <div className="rounded-[1.5rem] bg-base-200 p-5 sm:rounded-3xl sm:p-8">
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center">
                    <Wallet className="w-6 h-6 text-primary-content" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-primary">Donate via UPI</h3>
                    <p className="text-sm text-primary/60">Quick and easy payment</p>
                  </div>
                </div>

                {upiId ? <div className="bg-base-100 rounded-2xl p-6 mb-6">
                  <p className="text-sm text-primary/60 mb-2">UPI ID</p>
                  <div className="flex items-center justify-between">
                    <code className="break-all pr-3 text-sm font-mono font-semibold text-primary sm:text-lg">
                      {upiId}
                    </code>
                    <button
                      onClick={() => handleCopy(upiId, 'upi')}
                      className="btn btn-sm btn-ghost gap-1"
                    >
                      {copiedText === 'upi' ? (
                        <>
                          <Check className="w-4 h-4" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                </div> : <div className="bg-base-100 rounded-2xl p-6 mb-6 text-sm font-semibold text-primary/60">UPI donations are being configured. Please use bank transfer for now.</div>}

              </div>

              {/* Bank Transfer */}
              <div className="rounded-[1.5rem] bg-base-200 p-5 sm:rounded-3xl sm:p-8">
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center">
                    <Building2 className="w-6 h-6 text-primary-content" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-primary">Bank Transfer</h3>
                    <p className="text-sm text-primary/60">Direct bank donation</p>
                  </div>
                </div>

                <div className="bg-base-100 rounded-2xl p-6 space-y-4">
                  {bankConfigured ? Object.entries(bankDetails).filter(([, value]) => value).map(([key, value]) => (
                    <div key={key} className="flex min-w-0 items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs text-primary/60 uppercase">
                          {key.replace(/([A-Z])/g, ' $1').trim()}
                        </p>
                        <p className="break-all text-sm font-semibold text-primary">{value}</p>
                      </div>
                      <button
                        onClick={() => handleCopy(value, key)}
                        className="btn btn-sm btn-ghost btn-circle"
                      >
                        {copiedText === key ? (
                          <Check className="w-4 h-4 text-primary" />
                        ) : (
                          <Copy className="w-4 h-4 text-primary/60" />
                        )}
                      </button>
                    </div>
                  )) : <p className="text-sm font-semibold text-primary/60">Bank transfer details are being configured. Please contact the team before donating.</p>}
                </div>
              </div>
            </motion.div>

          </>
        )}
      </Container>
    </section>
  );
}
