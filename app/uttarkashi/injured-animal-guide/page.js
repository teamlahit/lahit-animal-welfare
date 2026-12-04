import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import Container from '@/components/ui/Container';
import PublicSiteGate from '@/components/PublicSiteGate';

export const metadata = {
  title: 'Found an Injured Animal in Uttarkashi? What to Do',
  description: 'A practical Uttarkashi guide: keep a safe distance, note the location and condition, and send LAHIT the details needed to review an animal rescue report.',
  alternates: { canonical: '/uttarkashi/injured-animal-guide/' },
  openGraph: {
    title: 'Found an Injured Animal in Uttarkashi? What to Do | LAHIT',
    description: 'Simple, safety-first steps for reporting an injured or stray animal in Uttarkashi, and what information helps volunteers respond.',
    url: '/uttarkashi/injured-animal-guide/',
  },
};

const steps = [
  {
    title: '1. Keep yourself and the animal safe',
    body: 'Pause somewhere safe and avoid traffic, crowds, or sudden movements around the animal. An animal that is hurt or frightened may react unpredictably. Do not try to lift, restrain, feed, or treat it if you are unsure how; keep children and other animals back.',
  },
  {
    title: '2. Note the exact location',
    body: 'Record the area, nearest recognisable landmark, and a map pin or link if you can. Say whether the animal is beside a road, inside a building, or somewhere difficult to reach. A clear location helps volunteers assess whether a response is possible.',
  },
  {
    title: '3. Describe what you can see',
    body: 'Include the animal type, approximate size or colour, visible injury or illness, and whether it can move. Mention immediate hazards such as traffic. Share observations rather than guessing at a diagnosis.',
  },
  {
    title: '4. Send a report and a callback number',
    body: 'Use LAHIT’s rescue report form and include your phone number so the team can ask for clarification. A photo can help, but only take one from a safe distance. Do not delay getting yourself to safety to collect more details.',
  },
];

export default function InjuredAnimalGuidePage() {
  return (
    <PublicSiteGate>
      <main className="public-page min-h-screen bg-base-200">
        <Navbar />
        <article>
          <header className="bg-primary pt-32 pb-16 text-white sm:pt-40 sm:pb-20">
            <Container size="md">
              <Link href="/uttarkashi/" className="text-sm font-bold text-accent underline underline-offset-4">Animal welfare in Uttarkashi</Link>
              <p className="eyebrow mt-8 text-accent">A practical local guide</p>
              <h1 className="display-title mt-5 max-w-4xl text-4xl uppercase sm:text-6xl">Found an injured animal in Uttarkashi?</h1>
              <p className="mt-6 max-w-2xl text-base leading-relaxed text-white/75 sm:text-lg">A few clear details can help a volunteer understand what is happening and where help may be needed. Start with safety, then share what you know.</p>
              <p className="mt-5 text-sm text-white/55">Information from LAHIT Animal Welfare, a volunteer-led animal welfare initiative in Uttarkashi.</p>
            </Container>
          </header>
          <Container size="md" className="py-10 sm:py-14 lg:py-20">
            <div className="grid gap-5 sm:grid-cols-2">
              {steps.map((step) => (
                <section key={step.title} className="rounded-[1.5rem] bg-white p-6 sm:p-8">
                  <h2 className="text-xl font-black tracking-tight text-primary">{step.title}</h2>
                  <p className="mt-4 leading-relaxed text-primary/70">{step.body}</p>
                </section>
              ))}
            </div>

            <section className="mt-8 rounded-[1.5rem] border border-primary/10 bg-white p-6 sm:p-8" aria-labelledby="urgent-care-title">
              <h2 id="urgent-care-title" className="text-2xl font-black tracking-tight text-primary">When it is urgent</h2>
              <p className="mt-4 leading-relaxed text-primary/70">LAHIT’s website report is reviewed by volunteers; it is not an emergency dispatch service, and a response cannot be guaranteed. If there is immediate danger to a person or animal, contact a local veterinarian or the appropriate emergency service first. Do not approach an animal in traffic or put yourself at risk.</p>
            </section>

            <section className="mt-8 rounded-[1.5rem] bg-primary p-6 text-white sm:p-8" aria-labelledby="report-title">
              <h2 id="report-title" className="text-2xl font-black tracking-tight">Ready to send a report?</h2>
              <p className="mt-3 leading-relaxed text-white/70">Share the exact location, what you observed, and a callback phone number. Add a photo only if it is safe.</p>
              <Link href="/#emergency" className="mt-6 inline-flex min-h-12 items-center rounded-full bg-accent px-6 font-bold text-primary">Open the rescue report form</Link>
            </section>

            <p className="mt-8 text-sm leading-relaxed text-primary/60">LAHIT is volunteer-led and is not currently a registered NGO or emergency dispatch service. Learn more about <Link href="/uttarkashi/" className="font-semibold underline underline-offset-4">animal rescue and welfare in Uttarkashi</Link>, or <Link href="/blog/" className="font-semibold underline underline-offset-4">read LAHIT field updates</Link>.</p>
          </Container>
        </article>
        <Footer />
      </main>
    </PublicSiteGate>
  );
}
