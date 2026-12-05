import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Dog,
  FileText,
  Heart,
  PawPrint,
  Siren,
  Users,
} from 'lucide-react';
import connectDB from '@/lib/mongodb';
import Animal from '@/models/Animal';
import Blog from '@/models/Blog';
import Rescue from '@/models/Rescue';
import RescueReport from '@/models/RescueReport';
import Stat from '@/models/Stat';
import Volunteer from '@/models/Volunteer';
import AdoptionInquiry from '@/models/AdoptionInquiry';

export const dynamic = 'force-dynamic';

async function getDashboardData() {
  await connectDB();
  const [rescues, animals, blogs, volunteers, pendingVolunteers, urgentReports, newAdoptions, stats, recentReports] = await Promise.all([
    Rescue.countDocuments(),
    Animal.countDocuments(),
    Blog.countDocuments(),
    Volunteer.countDocuments(),
    Volunteer.countDocuments({ status: 'pending' }),
    RescueReport.countDocuments({ status: { $in: ['new', 'reviewing', 'dispatched'] } }),
    AdoptionInquiry.countDocuments({ status: 'new' }),
    Stat.findOne().lean(),
    RescueReport.find().sort({ createdAt: -1 }).limit(4).lean(),
  ]);
  return { rescues, animals, blogs, volunteers, pendingVolunteers, urgentReports, newAdoptions, stats: stats || {}, recentReports };
}

const overviewCards = [
  {
    key: 'rescues',
    label: 'Rescue stories',
    description: 'Recovery stories',
    icon: Heart,
    href: '/admin/rescues',
    iconStyle: 'bg-rose-50 text-rose-700',
  },
  {
    key: 'animals',
    label: 'Animal profiles',
    description: 'Adoption listings',
    icon: Dog,
    href: '/admin/animals',
    iconStyle: 'bg-lime-100 text-lime-800',
  },
  {
    key: 'blogs',
    label: 'Blog posts',
    description: 'News and updates',
    icon: FileText,
    href: '/admin/blogs',
    iconStyle: 'bg-sky-50 text-sky-700',
  },
  {
    key: 'volunteers',
    label: 'Volunteers',
    description: 'Community members',
    icon: Users,
    href: '/admin/volunteers',
    iconStyle: 'bg-emerald-50 text-emerald-700',
  },
];

const attentionItems = [
  {
    key: 'pendingVolunteers',
    label: 'Volunteer applications',
    description: 'Waiting for review',
    href: '/admin/volunteers',
    icon: Users,
    iconStyle: 'bg-violet-100 text-violet-800',
  },
  {
    key: 'newAdoptions',
    label: 'Adoption requests',
    description: 'New applications',
    href: '/admin/adoption-inquiries',
    icon: PawPrint,
    iconStyle: 'bg-sky-100 text-sky-800',
  },
];

const rescueStatusLabels = {
  new: 'Received',
  reviewing: 'Reviewing',
  dispatched: 'Dispatched',
  resolved: 'Resolved',
  dismissed: 'Dismissed',
  duplicate: 'Duplicate',
};

function formatDate(date) {
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' }).format(new Date(date));
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString('en-IN');
}

export default async function AdminDashboard() {
  const data = await getDashboardData();
  const impactStats = [
    ['Animals rescued', data.stats.animalsRescued],
    ['Meals served', data.stats.mealsServed],
    ['Treatments provided', data.stats.treatments],
  ];

  return (
    <div className="space-y-7">
      <section className="admin-page-heading !mb-0">
        <div>
          <span className="admin-eyebrow">Mission overview</span>
          <h2>Dashboard</h2>
          <p>See what needs attention and how the work is progressing.</p>
        </div>
      </section>

      <section aria-labelledby="rescue-priority-heading">
        <div className="relative overflow-hidden rounded-2xl border border-red-200 bg-[#fff7f3] shadow-[0_12px_34px_rgba(153,27,27,0.08)]">
          <div className="absolute inset-y-0 left-0 w-1.5 bg-red-700" />
          <div className="flex flex-col gap-5 p-5 pl-6 sm:p-6 sm:pl-7 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-red-700 text-white shadow-sm shadow-red-900/20">
                <Siren className="h-6 w-6" />
              </span>
              <div>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="text-[0.65rem] font-black uppercase tracking-[0.16em] text-red-800">Priority queue</span>
                  <span className="rounded-full bg-red-100 px-2.5 py-1 text-[0.65rem] font-extrabold text-red-800">Rescue response</span>
                </div>
                <h3 id="rescue-priority-heading" className="text-xl font-black tracking-[-0.04em] text-red-950 sm:text-2xl">
                  {data.urgentReports > 0 ? 'Open rescue cases need review' : 'Rescue inbox is clear'}
                </h3>
                <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-red-950/65">
                  New and active reports are grouped here so urgent animal-care requests stay easy to find.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-4 border-t border-red-200/80 pt-4 md:border-l md:border-t-0 md:pl-6 md:pt-0">
              <div className="min-w-16">
                <p className="text-4xl font-black leading-none tracking-[-0.07em] text-red-800">{formatNumber(data.urgentReports)}</p>
                <p className="mt-1.5 text-[0.62rem] font-extrabold uppercase tracking-[0.12em] text-red-900/55">Open cases</p>
              </div>
              <Link href="/admin/rescue-reports" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-red-700 px-5 text-sm font-extrabold text-white shadow-sm transition-colors hover:bg-red-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-800">
                Review rescue cases <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="attention-heading">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <h3 id="attention-heading" className="text-sm font-extrabold tracking-[-0.01em] text-primary">Other reviews</h3>
            <p className="mt-1 text-xs text-primary/50">Volunteer and adoption applications waiting for review.</p>
          </div>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {attentionItems.map((item) => {
            const Icon = item.icon;
            const count = data[item.key];
            return (
              <Link
                key={item.key}
                href={item.href}
                className="group flex min-h-[7.5rem] items-center gap-4 rounded-2xl border border-primary/10 bg-[#f8f6f0] p-4 shadow-[0_8px_28px_rgba(11,51,36,0.035)] transition-all hover:-translate-y-0.5 hover:border-primary/20 hover:shadow-[0_14px_32px_rgba(11,51,36,0.08)] sm:p-5"
              >
                <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${item.iconStyle}`}>
                  <Icon className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-2xl font-black leading-none tracking-[-0.055em] text-primary">{formatNumber(count)}</span>
                  <span className="mt-2 block truncate text-sm font-bold text-primary">{item.label}</span>
                  <span className="mt-1 block text-xs text-primary/45">{item.description}</span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-primary/30 transition-transform group-hover:translate-x-1 group-hover:text-primary" />
              </Link>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="overview-heading">
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <span className="admin-eyebrow">Content overview</span>
            <h3 id="overview-heading" className="text-lg font-black tracking-[-0.035em] text-primary">Across the platform</h3>
          </div>
          <span className="hidden text-xs font-medium text-primary/40 sm:block">Select a card to manage it</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {overviewCards.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.key}
                href={card.href}
                className="admin-metric-card group flex min-h-[10.5rem] flex-col justify-between !rounded-2xl !p-5 sm:!p-6"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${card.iconStyle}`}>
                    <Icon className="h-[1.1rem] w-[1.1rem]" />
                  </span>
                  <ArrowUpRight className="h-4 w-4 text-primary/25 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" />
                </div>
                <div className="mt-6 flex items-end justify-between gap-3">
                  <div>
                    <p className="text-3xl font-black leading-none tracking-[-0.06em] text-primary">{formatNumber(data[card.key])}</p>
                    <p className="mt-2 text-sm font-bold text-primary">{card.label}</p>
                    <p className="mt-1 text-xs text-primary/45">{card.description}</p>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(18rem,0.65fr)]">
        <section className="admin-panel !rounded-2xl !p-5 sm:!p-6" aria-labelledby="recent-reports-heading">
          <div className="admin-panel-heading">
            <div>
              <span className="admin-eyebrow">Latest activity</span>
              <h3 id="recent-reports-heading">Rescue reports</h3>
            </div>
            <Link href="/admin/rescue-reports">Open inbox <ArrowUpRight className="h-4 w-4" /></Link>
          </div>

          {data.recentReports.length === 0 ? (
            <div className="admin-empty mt-5 min-h-56 rounded-2xl">
              <Siren className="h-7 w-7" />
              <p>No rescue reports yet.</p>
              <span className="text-xs">New public reports will appear here.</span>
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-primary/10">
              {data.recentReports.map((report) => (
                <li key={report._id.toString()}>
                  <Link href="/admin/rescue-reports" className="group grid gap-2 py-4 transition-colors hover:bg-primary/[0.025] sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-2">
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
                        <span className={`admin-status admin-status-${report.status}`}>{rescueStatusLabels[report.status] || report.status}</span>
                        <span className="truncate text-sm font-bold text-primary">{report.animalType} · {report.location}</span>
                      </span>
                      <span className="mt-2 block line-clamp-1 text-sm text-primary/50">{report.description || 'No description provided.'}</span>
                    </span>
                    <span className="flex items-center gap-2 text-xs font-semibold text-primary/40 sm:justify-end">
                      {formatDate(report.createdAt)}
                      <ArrowUpRight className="h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="admin-panel !rounded-2xl !p-5 sm:!p-6" aria-labelledby="impact-heading">
          <div className="admin-panel-heading">
            <div>
              <span className="admin-eyebrow">Public impact</span>
              <h3 id="impact-heading">Headline numbers</h3>
            </div>
            <BarChart3 className="h-5 w-5 text-primary/35" />
          </div>
          <p className="mt-2 text-xs leading-relaxed text-primary/45">Figures shown on the public site.</p>
          <dl className="mt-5 divide-y divide-primary/10">
            {impactStats.map(([label, value]) => (
              <div key={label} className="flex items-center justify-between gap-4 py-3.5 first:pt-0 last:pb-0">
                <dt className="text-sm text-primary/55">{label}</dt>
                <dd className="text-base font-black tracking-[-0.03em] text-primary">{formatNumber(value)}</dd>
              </div>
            ))}
          </dl>
          <Link href="/admin/stats" className="mt-6 flex min-h-11 items-center justify-between rounded-xl bg-primary/[0.045] px-4 text-sm font-bold text-primary transition-colors hover:bg-primary/10">
            Manage impact statistics <ArrowRight className="h-4 w-4" />
          </Link>
        </section>
      </div>
    </div>
  );
}
